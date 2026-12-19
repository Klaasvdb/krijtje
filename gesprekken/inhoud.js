// Krijtje, Gesprekken: een gespreksweergave in het postvak zelf.
//
// Geen eigen venster erover, maar in de pagina: de mappenkolom van Smartschool
// blijft staan en blijft werken, en waar normaal de berichtenlijst en het
// leesvenster staan, staat in gespreksmodus onze weergave. Die bouwt op de
// klassen van Smartschool zelf (`modern-message`, `msgHeader`, `smsc-title--1`),
// zodat ze er uitziet en meebeweegt zoals de rest.
//
// Dezelfde XML-dispatcher als de pagina zelf (/?module=Messages&file=dispatcher,
// subsysteem `postboxes`), met jouw sessie. Er gaat niets naar buiten. Wat de
// extensie hier schrijft, is alleen de leesstand: gelezen bij openen en met
// "Alles gelezen", ongelezen met de knop onder een bericht.
(async () => {
  "use strict";
  if (window.top !== window) return;
  if (!(await KrijtjeAan("gesprekken"))) return;
  // Het vak "Te beantwoorden" bovenaan de lijst, en zijn filter: apart uit te
  // zetten in het menu van Krijtje.
  const metTeBeantwoorden = await KrijtjeAan("teBeantwoorden");
  const q = new URLSearchParams(location.search);
  if (q.get("module") !== "Messages") return;
  if (q.get("file") && q.get("file") !== "index") return; // niet in het opstelvenster
  const mappenEl = document.getElementById("folders");
  const mappenTd = document.getElementById("folders_parent_td");
  if (!mappenEl || !mappenTd || document.getElementById("sd-schakel")) return;
  globalThis.KrijtjeNieuw?.("gesprekken");

  const { maakDraden, datumGroep, rolVan, bevatVraag, ingepland, eersteIngepland, lijstDatum, laatsteVerstuurd,
    voegSamen, sleutelVan, naarGeheugen, uitGeheugen } = globalThis.DradenLogica;

  // ---------- de dispatcher ----------

  function cdata(v) {
    return "<![CDATA[" + String(v).replace(/]]>/g, "]]]]><![CDATA[>") + "]]>";
  }

  // Voorrang voor wat je zelf doet. Smartschool behandelt de aanroepen van
  // een sessie een voor een (PHP houdt de sessie vast zolang een aanroep
  // loopt), dus een lijst die op de achtergrond binnenkomt, liet een bericht
  // dat je opent achteraan aanschuiven. Nu wacht de achtergrond zolang er iets
  // van jou onderweg is, en nog even daarna: openen is meestal drie aanroepen
  // kort na elkaar (bericht, bijlagen, op gelezen zetten).
  let voorgrond = 0;
  let wachtenden = [];
  let vrijgave = null;
  function achtergrondWacht() {
    if (!voorgrond && !vrijgave) return Promise.resolve();
    return new Promise((r) => wachtenden.push(r)).then(achtergrondWacht);
  }
  function voorgrondKlaar() {
    if (--voorgrond) return;
    clearTimeout(vrijgave);
    vrijgave = setTimeout(() => {
      vrijgave = null;
      if (voorgrond) return;
      const w = wachtenden; wachtenden = [];
      w.forEach((f) => f());
    }, 400);
  }

  async function commando(actie, params, subsysteem = "postboxes", achtergrond = false) {
    if (achtergrond) await achtergrondWacht(); else voorgrond++;
    try { return await commandoNu(actie, params, subsysteem); } finally { if (!achtergrond) voorgrondKlaar(); }
  }

  async function commandoNu(actie, params, subsysteem) {
    const p = Object.entries(params).map(([k, v]) => `<param name="${k}">${cdata(v)}</param>`).join("");
    const body = new URLSearchParams({
      command: `<request><command><subsystem>${subsysteem}</subsystem><action>${actie}</action><params>${p}</params></command></request>`,
    });
    const r = await fetch("/?module=Messages&file=dispatcher", {
      method: "POST", body, credentials: "same-origin",
      headers: { "X-Requested-With": "XMLHttpRequest" },
    });
    if (!r.ok) throw new Error("Smartschool antwoordde met HTTP " + r.status);
    const xml = new DOMParser().parseFromString(await r.text(), "text/xml");
    if (xml.getElementsByTagName("parsererror").length) throw new Error("onleesbaar antwoord (sessie verlopen?)");
    return xml;
  }

  function veld(el, naam) {
    const k = el.getElementsByTagName(naam)[0];
    return k ? k.textContent : "";
  }

  // Elke map heeft dezelfde lijstaanroep; alleen slimme mappen en vlaggen
  // hebben een eigen actie (uit `loadMessageList` in de bundel van de module).
  const LIJSTACTIE = { smartfolder: "smartfolder list", smartbox: "smartbox list" };

  // Vijftig per aanroep, geen paging. De sortering bepaalt wélke vijftig, dus
  // alle sorteringen langs gaan brengt je dieper.
  const SORTERINGEN = ["date", "from", "status", "attachment", "label"].flatMap((f) => [[f, "desc"], [f, "asc"]]);

  async function koppen(map, veldNaam, richting, achtergrond) {
    const xml = await commando(LIJSTACTIE[map.type] || "message list", {
      boxType: map.type, boxID: map.id, sortField: veldNaam, sortKey: richting,
      poll: "false", poll_ids: "", layout: "new",
    }, "postboxes", achtergrond);
    return [...xml.getElementsByTagName("message")].map((m) => {
      const box = veld(m, "realBox") || map.type;
      return {
        id: Number(veld(m, "id")),
        box,                                // voor `show message`
        map: mapSleutel(map),               // waar hij gevonden werd
        // In Verzonden: de ontvangers. In ontwerp zegt Smartschool "jij";
        // daar vullen we de ontvangers later in (conceptOntvangers).
        // In Gepland net zo: daar staat in `from` één naam, en of dat jij
        // bent of de ontvanger, zegt de lijst niet. De ontvangers lezen we uit
        // het bericht zelf. Zijn `date` is wanneer het vertrekt (2026-12-15).
        van: box === "draft" || box === "scheduled" ? "" : veld(m, "from"),
        foto: veld(m, "fromImage"),
        onderwerp: veld(m, "subject"),
        datum: veld(m, "date"),
        // Omgekeerd, en dat is geen tikfout: `unread` = 1 betekent gelezen.
        ongelezen: box === "inbox" && !["1", "true"].includes(veld(m, "unread")),
        bijlage: !["", "0"].includes(veld(m, "attachment")),
        beantwoord: veld(m, "hasreply") === "1",
        doorgestuurd: veld(m, "hasForward") === "1",
        vlag: veld(m, "label"),
        antwoordbaar: veld(m, "allowreply") === "1" && veld(m, "allowreplyenabled") !== "0",
      };
    }).filter((b) => b.id);
  }

  const inhoudCache = new Map();
  // Met limitList geeft Smartschool alleen de eerste ontvanger(s) en het aantal
  // anderen, zoals in zijn eigen leesvenster ("toon meer (12)"). Met alles
  // vragen we de volledige lijst.
  async function bericht(b, achtergrond = false, alles = false) {
    const sleutel = b.box + b.id + (alles ? "*" : "");
    if (!inhoudCache.has(sleutel)) {
      inhoudCache.set(sleutel, (async () => {
        const xml = await commando("show message", { msgID: b.id, boxType: b.box, limitList: alles ? "false" : "true" }, "postboxes", achtergrond);
        const m = xml.getElementsByTagName("message")[0];
        if (!m) throw new Error("bericht niet gevonden");
        // In Verzonden draagt een ontvanger een + of - vooraan: gelezen of niet.
        const ontv = (tag) => [...(m.getElementsByTagName(tag)[0]?.getElementsByTagName("to") || [])]
          .map((t) => ({ naam: t.textContent.replace(/^[+-]/, ""), ongelezen: t.textContent.startsWith("-") }));
        return { van: veld(m, "from"), aan: ontv("receivers"), cc: ontv("ccreceivers"), bcc: ontv("bccreceivers"), html: veld(m, "body"),
          // Bij een lange lijst geeft Smartschool alleen de eerste namen en het aantal anderen.
          extraAan: alles ? 0 : Number(veld(m, "totalNrOtherToReciviers")) || 0,
          extraCc: alles ? 0 : Number(veld(m, "totalnrOtherCcReceivers")) || 0,
          extraBcc: alles ? 0 : Number(veld(m, "totalnrOtherBccReceivers")) || 0 };
      })().catch((e) => { inhoudCache.delete(sleutel); throw e; }));
    }
    return inhoudCache.get(sleutel);
  }

  const bijlagenCache = new Map();
  function bijlagen(b) {
    const sleutel = b.box + b.id;
    if (!bijlagenCache.has(sleutel)) {
      bijlagenCache.set(sleutel, commando("attachment list", { msgID: b.id }).then((xml) =>
        [...xml.getElementsByTagName("attachment")].map((a) => ({
          id: veld(a, "fileID"), naam: veld(a, "name"), soort: veld(a, "mime"),
          grootte: veld(a, "size"), icoon: veld(a, "icon"), online: veld(a, "wopiAllowed") === "1",
        })).filter((a) => a.id),
      ).catch((e) => { bijlagenCache.delete(sleutel); throw e; }));
    }
    return bijlagenCache.get(sleutel);
  }

  // ---------- gelezen en ongelezen ----------
  //
  // De enige twee dingen die de extensie schrijft, en dezelfde als de pagina
  // zelf: openen zet op gelezen ("mark message read", met dezelfde parameters
  // als `loadMessage`), de knop zet terug ("mark message unread", zoals
  // `markSelectionUnread`, met clAction "status"). De teller naast de map
  // werken we bij zoals de pagina dat doet: in de DOM, met de hand.

  function teller(b, verschil) {
    const t = document.getElementById(b.map + "_unread");
    if (!t) return;
    const n = Math.max(0, (parseInt(t.textContent, 10) || 0) + verschil);
    t.textContent = n ? String(n) : "";
  }

  async function markeerGelezen(b, alles) {
    if (!b.ongelezen || b.bezigGelezen) return;
    b.bezigGelezen = true;
    try {
      await commando("mark message read", { msgID: b.id, boxType: b.box, limitList: "true" });
      b.ongelezen = false;
      // Wat je net las, blijft onder de filter Ongelezen staan tot je ververst
      // of de pagina verlaat. "Alles gelezen" is wel bedoeld om op te ruimen.
      if (!alles) staat.netGelezen.add(b.box + b.id);
      teller(b, -1);
      vernieuw();
    } catch (e) {
      statusEl.textContent = "Kon niet op gelezen zetten: " + e.message;
    } finally {
      b.bezigGelezen = false;
    }
  }

  async function markeerOngelezen(b) {
    const [type, id] = b.map.split("_");
    try {
      await commando("mark message unread", { boxType: type, boxID: id, msgID: b.id, clAction: "status" });
      b.ongelezen = true;
      staat.netGelezen.delete(b.box + b.id);
      teller(b, +1);
      // Zoals Outlook: het bericht blijft open in beeld, en wordt pas weer
      // gelezen als je een ander gesprek kiest en dit opnieuw opent.
      staat.bewustOngelezen.add(b.box + b.id);
      vernieuw();
      tekenGesprek();
    } catch (e) {
      statusEl.textContent = "Kon niet op ongelezen zetten: " + e.message;
    }
  }

  // ---------- mappen ----------

  const mapSleutel = (m) => m.type + "_" + m.id;

  function mapVan(el) {
    const k = el.closest("[boxtype][boxid]");
    if (!k || !mappenEl.contains(k)) return null;
    return { type: k.getAttribute("boxtype"), id: k.getAttribute("boxid"), naam: k.getAttribute("boxname") || "" };
  }

  // Smartschool zet de gekozen map op `postbox_selected` of `postboxsub_selected`.
  function gekozenMap() {
    const el = mappenEl.querySelector(".postbox_selected[boxtype], .postboxsub_selected[boxtype]");
    return (el && mapVan(el)) || { type: "inbox", id: "0", naam: "Postvak in" };
  }

  // Wat er bij een map in beeld komt: elk gesprek met minstens een bericht uit
  // die map. Om dat gesprek heel te tonen, laden we de rest erbij: Postvak in,
  // het archief en elke eigen map (een gesprek dat je half archiveerde of
  // verplaatste, blijft zo heel), Verzonden, en In ontwerp: een antwoord dat
  // je nog aan het schrijven bent, hoort bij het gesprek. En de ingeplande
  // berichten (Uitgesteld versturen): een antwoord dat morgen vertrekt, is al
  // een antwoord, ook al zet Smartschool het pas dan op beantwoord.
  const VERZONDEN = { type: "outbox", id: "0", naam: "Verzonden" };
  const CONCEPTEN = { type: "draft", id: "0", naam: "In ontwerp" };
  // De map heet "Gepland" (boxType scheduled, id 0; gezien 2026-12-15). Het
  // nummer nemen we uit de mappenkolom, zoals bij de eigen mappen.
  const ingeplandeMap = () =>
    alleMappen().find((m) => m.type === "scheduled") || { type: "scheduled", id: "0", naam: "Gepland" };
  function contextVan(map) {
    if (["draft", "scheduled", "trash"].includes(map.type)) return [];
    const k = mapSleutel(map);
    return [...handmatig(), VERZONDEN, CONCEPTEN, ingeplandeMap()].filter((m) => mapSleutel(m) !== k);
  }

  // ---------- toestand ----------

  const staat = {
    aan: false,
    map: null,
    // mapSleutel -> {berichten: Map, vers, diep, rij, bezig, stap, stappen}:
    // vers = de nieuwste vijftig zijn gelezen sinds openen of verversen;
    // diep = ook de oudere (de andere sorteringen); rij = de aanroepen voor
    // deze map, een na een.
    perMap: new Map(),
    draden: [],
    gekozen: null,
    open: new Set(),   // berichten die je openklapte (of die ongelezen waren)
    dicht: new Set(),  // berichten die je dichtklapte
    zoek: "",
    bewustOngelezen: new Set(),
    netGelezen: new Set(),
    concept: null,     // {sleutel, tekst}: het antwoord dat je aan het typen bent
    sorteer: "nieuw",
    filter: "alle",
  };
  try {
    staat.sorteer = localStorage.getItem("sd-sorteer") || "nieuw";
    staat.filter = localStorage.getItem("sd-filter") || "alle";
  } catch (_) { /* leeg */ }
  const BIJLAGEN = "__bijlagen"; // staat.gekozen voor het bijlagenoverzicht

  // Een map die je in dit tabblad al las, begint met wat toen binnen was
  // (zie geheugen hieronder); ververst wordt ze daarna toch.
  function mapStaat(map) {
    const k = mapSleutel(map);
    if (!staat.perMap.has(k)) {
      const g = geheugen().mappen[k];
      delete geheugen().mappen[k];
      const berichten = new Map((g ? g.berichten : []).map((b) => [sleutelVan(b), b]));
      staat.perMap.set(k, { berichten, vers: false, diep: !!(g && g.diep), rij: null, bezig: 0, stap: 0, stappen: 0 });
    }
    return staat.perMap.get(k);
  }

  // ---------- onthouden in dit tabblad ----------
  //
  // De koppen (geen inhoud) in sessionStorage, zodat Berichten in hetzelfde
  // tabblad meteen klaarstaat. Weg als je het tabblad sluit; een ander die
  // zich in dit tabblad aanmeldt, krijgt het niet (en het wordt gewist).
  const GEHEUGEN = "sd-geheugen";
  let geheugenStaat = null;
  function geheugen() {
    if (geheugenStaat) return geheugenStaat;
    let tekst = null;
    try { tekst = sessionStorage.getItem(GEHEUGEN); } catch (_) { /* geen opslag */ }
    const g = uitGeheugen(tekst, eigenNaam(), Date.now());
    if (tekst && !g) { try { sessionStorage.removeItem(GEHEUGEN); } catch (_) { /* leeg */ } }
    geheugenStaat = g || { mappen: {}, rollen: [] };
    for (const [k, r] of geheugenStaat.rollen) if (!rollen.has(k)) rollen.set(k, r);
    return geheugenStaat;
  }
  let bewaarKlok = null;
  function onthoud() {
    clearTimeout(bewaarKlok);
    bewaarKlok = setTimeout(() => {
      if (!eigenNaam()) return;
      const mappen = [...staat.perMap].map(([k, st]) => [k, { diep: st.diep, berichten: [...st.berichten.values()] }]);
      try { sessionStorage.setItem(GEHEUGEN, naarGeheugen({ wie: eigenNaam(), nu: Date.now(), mappen, rollen })); } catch (_) {
        // Te groot voor sessionStorage: dan liever niets dan een half geheugen.
        try { sessionStorage.removeItem(GEHEUGEN); } catch (_) { /* leeg */ }
      }
    }, 1500);
  }
  function vergeet() {
    clearTimeout(bewaarKlok);
    geheugenStaat = { mappen: {}, rollen: [] };
    try { sessionStorage.removeItem(GEHEUGEN); } catch (_) { /* leeg */ }
  }

  function herbereken() {
    if (!staat.map) return;
    const alle = new Map();
    // Een bericht kan in twee mappen opduiken (een slimme map en de map waar
    // het echt staat). Eén keer tonen, en de versie van de map die je bekijkt
    // wint: die bepaalt of het gesprek hier hoort.
    for (const m of [...contextVan(staat.map), staat.map]) {
      for (const b of mapStaat(m).berichten.values()) alle.set(b.box + b.id, b);
    }
    const hier = mapSleutel(staat.map);
    staat.draden = maakDraden([...alle.values()]).filter((d) => d.berichten.some((b) => b.map === hier));
  }

  // ---------- opbouw ----------

  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };

  // De schakelaar, linksboven in de mappenkolom: daar kijk je eerst.
  const schakel = el("div", "sd-schakel");
  schakel.id = "sd-schakel";
  schakel.innerHTML = `
    <label class="sd-schakel__label">
      <input type="checkbox" class="sd-schakel__vak" role="switch">
      <span class="sd-schakel__ico" aria-hidden="true"></span>
      <span class="sd-schakel__tekst">Gesprekken</span>
      <span class="sd-schakel__baan" aria-hidden="true"><span class="sd-schakel__duim"></span></span>
    </label>`;
  mappenEl.prepend(schakel);
  const beheerKnop = el("button", "sd-mappenbeheer", "Mappen beheren");
  beheerKnop.type = "button";
  mappenEl.append(beheerKnop);
  const vak = schakel.querySelector("input");

  // Onze kolommen, als extra cel in de rij van Smartschool.
  const td = el("td");
  td.id = "sd-td";
  td.innerHTML = `
    <div id="sd-paneel">
      <div class="sd-lijstkol">
        <div class="msgcell__head">
          <h1 class="msgcell__head__title smsc-title--1 sd-maptitel"></h1>
          <button type="button" class="sd-icoonknop sd-ververs" title="Opnieuw ophalen"></button>
        </div>
        <input class="sd-zoek" type="search" placeholder="Zoek op onderwerp of naam" aria-label="Zoek in de gesprekken">
        <div class="sd-werkbalk">
          <select class="sd-keuze sd-sorteer" aria-label="Sorteren" title="Sorteren">
            <option value="nieuw">Nieuwste eerst</option>
            <option value="oud">Oudste eerst</option>
            <option value="ongelezen">Ongelezen eerst</option>
            <option value="naam">Naam (A-Z)</option>
            <option value="onderwerp">Onderwerp (A-Z)</option>
            <option value="grootte">Langste gesprek eerst</option>
          </select>
          <select class="sd-keuze sd-filter" aria-label="Tonen" title="Tonen">
            <option value="alle">Alle</option>
            <option value="ongelezen">Ongelezen</option>
            <option value="bijlage">Met bijlage</option>
            <option value="vlag">Met vlag</option>
            <option value="onbeantwoord">Niet beantwoord</option>
            <option value="voorstel">Te beantwoorden (aan jou of CC)</option>
          </select>
        </div>
        <div class="sd-werkbalk">
          <button type="button" class="sd-actie sd-allesgelezen" title="Zet elk ongelezen bericht in deze lijst op gelezen">Alles gelezen</button>
          <button type="button" class="sd-actie sd-bijlagenknop" title="Alle bijlagen in deze lijst">Bijlagen</button>
        </div>
        <div class="sd-status" aria-live="polite"></div>
        <div class="sd-laadbalk" hidden><div></div></div>
        <div class="list new sd-lijst" role="listbox" aria-label="Gesprekken"></div>
      </div>
      <div class="sd-greep" role="separator" aria-orientation="vertical" aria-label="Breedte van de lijst" tabindex="0" title="Sleep om de lijst breder of smaller te maken"></div>
      <div class="sd-leeskol" role="main" aria-label="Gesprek">
        <div class="detail sd-detail"><div class="msgDetail--empty"></div></div>
      </div>
    </div>`;
  mappenTd.parentElement.append(td);

  const $ = (s) => td.querySelector(s);
  const icoon = (e, pad) => { e.style.backgroundImage = `url("${location.origin}/smsc/svg/${pad}")`; };
  icoon(schakel.querySelector(".sd-schakel__ico"), "mail_reply_all/mail_reply_all_24x24.svg");
  icoon($(".sd-ververs"), "refresh/refresh_24x24.svg");
  const paneel = $("#sd-paneel");
  const lijstEl = $(".sd-lijst");
  const leesEl = $(".sd-detail");
  const statusEl = $(".sd-status");
  const laadbalk = $(".sd-laadbalk");

  // De hoogte rekent Smartschool zelf uit in `window.onresize`, voor zijn eigen
  // kolommen. Wij doen hetzelfde voor de onze: tot onderaan het venster.
  function pasHoogte() {
    if (!staat.aan) return;
    const r = paneel.getBoundingClientRect();
    paneel.style.height = Math.max(343, window.innerHeight - r.top - 12) + "px";
    // Een tabelcel groeit mee met wat erin staat; zonder vaste breedte schuift
    // het leesvenster rechts uit beeld.
    paneel.style.width = Math.max(600, document.documentElement.clientWidth - r.left - 8) + "px";
  }
  window.addEventListener("resize", () => { pasHoogte(); zetBreedte(lijstBreedte); });

  // ---------- de lijst breder of smaller slepen ----------
  //
  // Zoals de greep tussen lijst en leesvenster in Smartschool zelf, maar
  // onthouden per browser. Ook met de pijltjes, als de greep de focus heeft.
  const lijstKol = $(".sd-lijstkol");
  const greep = $(".sd-greep");
  const MIN_LIJST = 260, MIN_LEES = 360;
  let lijstBreedte = 380;
  try { lijstBreedte = Number(localStorage.getItem("sd-lijstbreedte")) || 380; } catch (_) { /* leeg */ }

  // `lijstBreedte` is wat je koos; wat er getoond wordt, past zich aan een
  // smaller venster aan zonder die keuze te vergeten.
  function zetBreedte(px, slepen) {
    lijstBreedte = Math.round(Math.max(MIN_LIJST, px));
    const max = paneel.clientWidth ? Math.max(MIN_LIJST, paneel.clientWidth - MIN_LEES) : Infinity;
    const getoond = Math.min(max, lijstBreedte);
    if (slepen) lijstBreedte = getoond; // tijdens slepen telt wat je ziet
    lijstKol.style.flexBasis = getoond + "px";
    greep.setAttribute("aria-valuenow", String(getoond));
  }
  function bewaarBreedte() {
    try { localStorage.setItem("sd-lijstbreedte", String(lijstBreedte)); } catch (_) { /* leeg */ }
  }
  zetBreedte(lijstBreedte);

  greep.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    greep.setPointerCapture(e.pointerId);
    const start = e.clientX, van = lijstKol.getBoundingClientRect().width;
    document.documentElement.classList.add("sd-slepen");
    const beweeg = (ev) => zetBreedte(van + ev.clientX - start, true);
    const los = () => {
      greep.removeEventListener("pointermove", beweeg);
      greep.removeEventListener("pointerup", los);
      greep.removeEventListener("pointercancel", los);
      document.documentElement.classList.remove("sd-slepen");
      bewaarBreedte();
    };
    greep.addEventListener("pointermove", beweeg);
    greep.addEventListener("pointerup", los);
    greep.addEventListener("pointercancel", los);
  });
  greep.addEventListener("keydown", (e) => {
    const stap = e.shiftKey ? 80 : 20;
    const nu = lijstKol.getBoundingClientRect().width;
    if (e.key === "ArrowLeft") zetBreedte(nu - stap, true);
    else if (e.key === "ArrowRight") zetBreedte(nu + stap, true);
    else return;
    e.preventDefault();
    bewaarBreedte();
  });
  // Dubbelklik zet terug op de standaardbreedte van Smartschool.
  greep.addEventListener("dblclick", () => { zetBreedte(380); bewaarBreedte(); });

  // ---------- weergave ----------

  const MAANDEN = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  function kortDatum(s) {
    const [d, t] = (s || "").split(" ");
    if (!d) return "";
    const [j, m, dag] = d.split("-").map(Number);
    const nu = new Date();
    if (nu.getFullYear() === j && nu.getMonth() + 1 === m && nu.getDate() === dag) return t || "";
    return `${dag} ${MAANDEN[m - 1]}` + (j !== nu.getFullYear() ? ` ${j}` : "");
  }

  // Een ouder heet "Mia Claes, moeder van Lars Claes - 5LWI": die komma scheidt
  // geen twee mensen. Een stuk dat met een kleine letter begint, hoort bij het
  // vorige.
  function namen(veldTekst) {
    const uit = [];
    for (const ruw of (veldTekst || "").split(",")) {
      const s = ruw.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
      if (!s || s === "..." || s === "…") continue;
      if (uit.length && /^[a-zà-ÿ]/.test(s)) uit[uit.length - 1] += ", " + s;
      else uit.push(s);
    }
    return uit;
  }

  function wieVanDraad(d) {
    const gezien = [];
    let ik = false;
    for (const b of d.berichten) {
      if (b.box === "outbox" || b.box === "draft" || b.box === "scheduled") { ik = true; continue; }
      for (const n of namen(b.van)) if (!gezien.includes(n)) gezien.push(n);
    }
    if (!gezien.length) {
      const aan = namen(d.laatste.van);
      return "Aan: " + aan.slice(0, 2).join(", ") + (aan.length > 2 ? ` +${aan.length - 2}` : "");
    }
    if (gezien.length === 1 && !ik) return gezien[0];
    const kort = gezien.map((n) => n.split(" ")[0]);
    let s = kort.slice(0, 3).join(", ") + (kort.length > 3 ? ` +${kort.length - 3}` : "");
    if (ik) s = "ik, " + s;
    return s;
  }

  function fotoVan(d) {
    const van = [...d.berichten].reverse().find((b) => b.box === "inbox" && b.foto);
    return (van || d.laatste).foto || "";
  }

  // Wat er in de lijst staat: zoeken, dan filteren, dan sorteren. De draden
  // zelf komen nieuwste eerst uit maakDraden.
  const FILTERS = {
    alle: () => true,
    ongelezen: (d) => d.berichten.some((b) => b.ongelezen || staat.netGelezen.has(b.box + b.id)),
    bijlage: (d) => d.bijlage,
    vlag: (d) => d.berichten.some((b) => VLAG[b.vlag]),
    // Het laatste bericht kwam binnen en is niet beantwoord: de bal ligt bij jou.
    // Een ingepland antwoord telt al als antwoord.
    onbeantwoord: (d) => d.laatste.box === "inbox" && !d.laatste.beantwoord && d.laatste.antwoordbaar && !ingepland(d),
    voorstel: (d) => !!voorstelVan(d),
  };
  const tijd = lijstDatum; // een ingepland antwoord telt pas mee als het weg is
  const SORTEER = {
    nieuw: null,
    oud: (a, b) => tijd(a).localeCompare(tijd(b)),
    ongelezen: (a, b) => (FILTERS.ongelezen(b) - FILTERS.ongelezen(a)) || tijd(b).localeCompare(tijd(a)),
    naam: (a, b) => wieVanDraad(a).localeCompare(wieVanDraad(b), "nl", { sensitivity: "base" }),
    onderwerp: (a, b) => a.onderwerp.localeCompare(b.onderwerp, "nl", { sensitivity: "base" }),
    grootte: (a, b) => (b.berichten.length - a.berichten.length) || tijd(b).localeCompare(tijd(a)),
  };
  function zichtbareDraden() {
    const z = staat.zoek.trim().toLowerCase();
    // Het gesprek dat je open hebt, blijft staan tot je een ander kiest, ook
    // als het niet meer aan de filter voldoet: anders verdwijnt een ongelezen
    // gesprek onder je cursor zodra je het opent.
    const f = FILTERS[staat.filter] || FILTERS.alle;
    let lijst = staat.draden.filter((d) => f(d) || d.id === staat.gekozen);
    if (z) {
      lijst = lijst.filter((d) =>
        d.onderwerp.toLowerCase().includes(z) || d.berichten.some((b) => b.van.toLowerCase().includes(z)));
    }
    const s = SORTEER[staat.sorteer];
    return s ? [...lijst].sort(s) : lijst;
  }

  const VLAG = { "1": "green", "2": "yellow", "3": "red", "4": "blue" };

  // ---------- voorstellen om te beantwoorden ----------
  //
  // Een gesprek waarvan het laatste bericht binnenkwam, niet beantwoord is en
  // waarop je kan antwoorden, en waarin jij bij naam staat: als
  // hoofdgeadresseerde of in CC. Een bericht aan een hele groep of lijst
  // (jij niet bij naam) is geen voorstel. Of je erin staat, staat niet in de
  // lijst van Smartschool; daarvoor lezen we het bericht, in de achtergrond,
  // alleen voor de recentste kandidaten.

  const VOORSTEL_DAGEN = 21;
  const VOORSTEL_MAX = 40;
  const rollen = new Map(); // box+id -> {rol, anderen, vraag}
  let mijnNaam = null;
  function eigenNaam() {
    if (mijnNaam !== null) return mijnNaam;
    const h = document.documentElement.innerHTML;
    const re = /startingWithFirstName(?:\\u0022|")(?:\\u003A|:)(?:\\u0022|")((?:[^"\\]|\\u(?!0022)[0-9a-fA-F]{4})+)(?:\\u0022|")/g;
    let m;
    mijnNaam = "";
    while ((m = re.exec(h))) {
      const n = m[1].replace(/\\u([0-9a-fA-F]{4})/g, (_, x) => String.fromCharCode(parseInt(x, 16))).trim();
      if (n) { mijnNaam = n; break; }
    }
    return mijnNaam;
  }
  const geenAntwoord = new Set(JSON.parse(localStorage.getItem("sd-geen-antwoord") || "[]"));
  function bewaarGeenAntwoord() {
    try { localStorage.setItem("sd-geen-antwoord", JSON.stringify([...geenAntwoord].slice(-500))); } catch (_) { /* vol */ }
  }
  function recent(datum, dagen) {
    const t = Date.parse(String(datum || "").replace(" ", "T"));
    return t && Date.now() - t < dagen * 864e5;
  }
  // Een antwoord dat je inplande, is al een antwoord: niet meer voorstellen.
  function kandidaat(d) {
    const l = d.laatste;
    return l.box === "inbox" && !l.beantwoord && l.antwoordbaar && recent(l.datum, VOORSTEL_DAGEN) &&
      !geenAntwoord.has(l.box + l.id) && !ingepland(d);
  }
  // Een antwoord dat je begon en nog niet verstuurde: ook te beantwoorden,
  // maar dan om af te maken. Het laatste bericht is je concept, het bericht
  // ervoor kwam binnen. Geen rol nodig: wie begon te antwoorden, weet dat het
  // voor hem is.
  function afmaken(d) {
    const l = d.laatste;
    if (l.box !== "draft" || d.berichten.length < 2 || !recent(l.datum, VOORSTEL_DAGEN) || geenAntwoord.has(l.box + l.id)) return null;
    return laatsteVerstuurd(d.berichten).box === "inbox" ? { rol: "afmaken", vraag: false } : null;
  }
  function voorstelVan(d) {
    const a = afmaken(d);
    if (a) return a;
    if (!kandidaat(d)) return null;
    const r = rollen.get(d.laatste.box + d.laatste.id);
    return r && (r.rol === "aan" || r.rol === "cc") ? r : null;
  }
  // De datum van een bericht in Gepland is wanneer het vertrekt.
  // In de lijst staat dat erbij; in het gesprek staat het al in de kop.
  function ingeplandChip(b, metDatum) {
    const c = el("span", "sd-rol sd-rol--ingepland", "Ingepland" + (metDatum && b && b.datum ? " · " + kortDatum(b.datum) : ""));
    c.title = "Je antwoord is ingepland" + (b && b.datum ? " en vertrekt " + b.datum : " en vertrekt later") +
      ". Het staat in Gepland; schrap je het daar, dan staat het gesprek weer bij Te beantwoorden.";
    return c;
  }
  function rolChip(v) {
    if (v.rol === "afmaken") {
      const c = el("span", "sd-rol sd-rol--afmaken", "Concept");
      c.title = "Je begon een antwoord en verstuurde het nog niet.";
      return c;
    }
    const c = el("span", "sd-rol sd-rol--" + v.rol, v.rol === "aan" ? (v.anderen ? "Aan jou" : "Alleen aan jou") : "CC");
    c.title = (v.rol === "aan" ? "Je staat als hoofdgeadresseerde in dit bericht" : "Je staat in CC") +
      (v.anderen ? `, met ${v.anderen} ${v.anderen === 1 ? "andere" : "anderen"}` : "") + (v.vraag ? ". Er staat een vraag in." : ".");
    return c;
  }
  let planBezig = false;
  async function planVoorstellen() {
    if (planBezig || !eigenNaam()) return;
    const te = staat.draden.filter(kandidaat).map((d) => d.laatste)
      .filter((b) => !rollen.has(b.box + b.id)).slice(0, VOORSTEL_MAX);
    if (!te.length) return;
    planBezig = true;
    let nieuw = 0;
    document.documentElement.dataset.sdVoorstelTe = te.length;
    try {
      for (const b of te) {
        if (!staat.aan) break;
        try {
          const info = await bericht(b, true, true);
          const tekst = new DOMParser().parseFromString(info.html || "", "text/html").body.textContent || "";
          rollen.set(b.box + b.id, { ...rolVan(eigenNaam(), info.aan.map((x) => x.naam), info.cc.map((x) => x.naam), info.extraAan, info.extraCc), vraag: bevatVraag(tekst) });
          // Om de vijf tussendoor tekenen: wie al klaar is, hoeft niet op de rest te wachten.
          if (++nieuw % 5 === 0 && staat.draden.some(voorstelVan)) tekenLijst();
        } catch (_) { rollen.set(b.box + b.id, { rol: "onbekend" }); }
      }
    } finally { planBezig = false; }
    if (nieuw) tekenLijst();
  }
  function tekenVoorstellen() {
    // Wat je al begon, eerst: dat is het snelst af.
    const eerst = (d) => (voorstelVan(d).rol === "afmaken" ? 1 : 0);
    const lijst = staat.draden.filter(voorstelVan)
      .sort((a, b) => (eerst(b) - eerst(a)) || (voorstelVan(b).vraag - voorstelVan(a).vraag) || (voorstelVan(a).rol === "aan" ? -1 : 1) - (voorstelVan(b).rol === "aan" ? -1 : 1) || tijd(b).localeCompare(tijd(a)));
    if (!lijst.length) return;
    const dicht = localStorage.getItem("sd-voorstel-dicht") === "1";
    const vak = el("div", "sd-voorstellen" + (dicht ? " sd-voorstellen--dicht" : ""));
    const kop = el("button", "sd-voorstellen__kop", `Te beantwoorden (${lijst.length})`);
    kop.type = "button";
    kop.title = "Berichten aan jou of in CC, nog niet beantwoord, en antwoorden die je nog moet afmaken, van de laatste drie weken";
    kop.addEventListener("click", () => { localStorage.setItem("sd-voorstel-dicht", dicht ? "0" : "1"); tekenLijst(); });
    vak.append(kop);
    if (!dicht) {
      for (const d of lijst.slice(0, 5)) {
        const v = voorstelVan(d);
        const rij = el("div", "sd-voorstel" + (v.rol === "afmaken" ? " sd-voorstel--afmaken" : "") + (d.id === staat.gekozen ? " sd-voorstel--gekozen" : ""));
        const tekst = el("button", "sd-voorstel__tekst");
        tekst.type = "button";
        tekst.append(el("span", "sd-voorstel__wie", wieVanDraad(d)), el("span", "sd-voorstel__ond", d.onderwerp));
        tekst.addEventListener("click", () => kies(d.id));
        const chip = rolChip(v);
        if (v.vraag) chip.textContent += " · vraag";
        const ant = el("button", "sd-voorstel__knop", v.rol === "afmaken" ? "Bericht afmaken" : "Beantwoorden");
        ant.type = "button";
        if (v.rol === "afmaken") ant.addEventListener("click", () => { kies(d.id); conceptBewerken(d.laatste); });
        else ant.addEventListener("click", () => { kies(d.id); klikAntwoord(); });
        const weg = el("button", "sd-voorstel__weg", "×");
        weg.type = "button";
        weg.title = "Hoeft geen antwoord";
        weg.setAttribute("aria-label", "Hoeft geen antwoord");
        weg.addEventListener("click", () => { geenAntwoord.add(d.laatste.box + d.laatste.id); bewaarGeenAntwoord(); tekenLijst(); });
        rij.append(tekst, chip, ant, weg);
        vak.append(rij);
      }
      if (lijst.length > 5) {
        const meer = el("button", "sd-voorstellen__meer", `Alle ${lijst.length} tonen`);
        meer.type = "button";
        meer.addEventListener("click", () => { const f = td.querySelector(".sd-filter"); f.value = "voorstel"; f.dispatchEvent(new Event("change")); });
        vak.append(meer);
      }
    }
    lijstEl.append(vak);
  }

  // Het bericht wordt eerst gelezen; wacht tot zijn knop Beantwoorden er staat.
  function klikAntwoord(poging = 0) {
    const k = [...leesEl.querySelectorAll(".sd-acties .sd-actie")].find((x) => x.textContent.trim() === "Beantwoorden");
    if (k) { k.click(); return; }
    if (poging < 30) setTimeout(() => klikAntwoord(poging + 1), 100);
  }


  function tekenLijst() {
    const draden = zichtbareDraden();
    lijstEl.replaceChildren();
    planVoorstellen();
    if (metTeBeantwoorden && staat.filter === "alle" && !staat.zoek.trim()) tekenVoorstellen();
    // Datumkoppen zoals Outlook, alleen als de lijst op datum staat.
    const opDatum = !staat.sorteer || staat.sorteer === "nieuw" || staat.sorteer === "oud";
    let groep = null;
    for (const d of draden) {
      if (opDatum) {
        const g = datumGroep(lijstDatum(d));
        if (g.sleutel !== groep) {
          groep = g.sleutel;
          lijstEl.append(el("div", "sd-groepkop", g.naam));
        }
      }
      const rij = el("div", "modern-message sd-draad" + (d.ongelezen ? " modern-message--new" : "") +
        (d.id === staat.gekozen ? " modern-message--selected" : ""));
      rij.setAttribute("role", "option");
      rij.setAttribute("aria-selected", String(d.id === staat.gekozen));
      rij.tabIndex = 0;
      rij.dataset.id = d.id;
      rij.draggable = true;

      const foto = el("div", "modern-message__image");
      const src = fotoVan(d);
      if (src) { const img = el("img"); img.src = src; img.alt = ""; foto.append(img); }

      const naam = el("div", "modern-message__name", wieVanDraad(d));
      if (d.berichten.length > 1) naam.append(el("span", "sd-aantal", " " + d.berichten.length));

      const iconen = el("div", "modern-message__icons");
      const vlag = d.berichten.map((b) => VLAG[b.vlag]).find(Boolean);
      if (vlag) iconen.append(el("span", "modern-message__icon modern-message__icon--" + vlag));
      if (d.bijlage) iconen.append(el("span", "modern-message__icon modern-message__icon--attachment"));
      const l = d.laatste;
      if (l.beantwoord || l.doorgestuurd) {
        iconen.append(el("span", "modern-message__icon modern-message__icon--" +
          (l.beantwoord && l.doorgestuurd ? "forwarded-and-replied" : l.beantwoord ? "replied" : "forwarded")));
      }

      const r1 = el("div", "modern-message__content__row");
      r1.append(naam, el("div", "modern-message__date", kortDatum(lijstDatum(d))));
      const r2 = el("div", "modern-message__content__row");
      const v = voorstelVan(d);
      if (v) iconen.prepend(rolChip(v));
      else if (l.box === "draft") iconen.prepend(el("span", "sd-rol sd-rol--concept", "Concept"));
      else if (ingepland(d)) iconen.prepend(ingeplandChip(eersteIngepland(d), true));
      r2.append(el("div", "modern-message__subject", d.onderwerp), iconen);
      const inhoud = el("div", "modern-message__content");
      inhoud.append(r1, r2);

      rij.append(el("div", "modern-message__read-status"), foto, inhoud);
      lijstEl.append(rij);
    }
    if (!draden.length) {
      const leeg = el("div", "msglist__empty");
      const gefilterd = staat.zoek || staat.filter !== "alle";
      leeg.append(el("div", "msglist__empty__label", gefilterd ? "Niets gevonden." : (mapStaat(staat.map).bezig ? "Bezig met laden..." : "Geen gesprekken in deze map.")));
      lijstEl.append(leeg);
    }
  }

  // Met Opstellen in het venster aan (berichten/opsteller.js) in de pagina,
  // anders in het venster van Smartschool.
  // `plek`: een plaatshouder in het gesprek; dan staat het opstelvenster daar,
  // onder de knoppen van het bericht, en niet als paneel over de pagina.
  function opstelVenster(url, plek) {
    if (inVenster()) { globalThis.KrijtjeOpsteller.open(url, { plek }); return; }
    window.open(url, "", "width=800,height=775,left=125,top=40,toolbar=no,menubar=no,status=no,location=no,resizable=yes,scrollbars=yes");
  }

  const inVenster = () => !!globalThis.KrijtjeOpsteller && document.documentElement.dataset.krijtjeOpsteller === "aan";

  function opstellen(b, soort) {
    opstelVenster(`/?module=Messages&file=composeMessage&boxType=${b.box}&composeType=${soort}&msgID=${b.id}`, plekVoor(b));
  }

  // De plaatshouder voor het opstelvenster in de kaart van dit bericht, onder
  // zijn knoppen. Is het bericht niet in beeld, dan geen (en dan het paneel).
  function plekVoor(b) {
    const kt = getekend && getekend.kaarten.get(b.box + b.id);
    if (!kt || !kt.lijf || !kt.lijf.isConnected) return null;
    if (!kt.open) zetOpen(kt, true);
    let p = kt.lijf.querySelector(".sd-opsteller-plek");
    if (!p) {
      p = el("div", "sd-opsteller-plek");
      const acties = kt.lijf.querySelector(".sd-acties");
      if (acties) acties.after(p); else kt.lijf.prepend(p);
    }
    return p;
  }

  // Wat er nu in het leesvenster staat, per bericht zijn kaart. Openklappen,
  // dichtklappen en een bericht dat op de achtergrond binnenkomt, werken die
  // kaarten bij in plaats van alles opnieuw op te bouwen: een kader dat
  // opnieuw gemaakt wordt, begint klein en groeit, en dan verspringt alles
  // eronder. Een kaart die blijft, houdt haar kader en haar hoogte.
  let getekend = null;

  function tekenGesprek() {
    // De werkbalk van Smartschool werkt op het open gesprek, niet op zijn
    // eigen (verborgen) selectie: dan niet grijs tonen.
    document.documentElement.classList.toggle("sd-gekozen", staat.draden.some((x) => x.id === staat.gekozen));
    if (staat.gekozen === BIJLAGEN) { getekend = null; tekenBijlagenOverzicht(); return; }
    const d = staat.draden.find((x) => x.id === staat.gekozen);
    if (!d) { getekend = null; leesEl.replaceChildren(el("div", "msgDetail--empty")); return; }

    // Bijwerken mag zolang het hetzelfde gesprek is: een bericht dat er al stond.
    const behoud = getekend && d.berichten.some((b) => getekend.kaarten.has(b.box + b.id));
    if (!behoud) {
      leesEl.replaceChildren();
      getekend = { kaarten: new Map(), kopEl: el("div"), bijlagenEl: el("div"), berichtenEl: el("div", "sd-berichten"), bijlagenSleutel: null };
      leesEl.append(getekend.kopEl, getekend.bijlagenEl, getekend.berichtenEl);
    }
    const g = getekend;

    const titelrij = el("div", "sd-titelrij");
    titelrij.append(el("h2", "msgSubject smsc-title--1 sd-titel", d.onderwerp));
    const kopDelen = [titelrij];
    const meerdere = new Set(d.berichten.filter((b) => b.box === "inbox").map((b) => b.van)).size > 1;
    // Eerlijk zeggen hoe de draad tot stand kwam: hij is gereconstrueerd.
    if (meerdere) kopDelen.push(el("p", "sd-noot", "Samengesteld op onderwerp en deelnemers; Smartschool zelf houdt geen gesprekken bij."));
    // De keuzelijst niet vervangen terwijl je ze openhebt.
    if (!g.kopEl.contains(document.activeElement)) g.kopEl.replaceChildren(...kopDelen);

    // Bijlagen bovenaan: alleen opnieuw als er een bericht met bijlagen bijkwam,
    // en het nieuwe blok pas in de plaats van het oude als het gevuld is.
    const bijlagenSleutel = d.berichten.filter((b) => b.bijlage).map((b) => b.box + b.id).join(",");
    if (bijlagenSleutel !== g.bijlagenSleutel) {
      g.bijlagenSleutel = bijlagenSleutel;
      if (!bijlagenSleutel) g.bijlagenEl.replaceChildren();
      else {
        const { vak, klaar } = bijlagenVanGesprek(d);
        if (!g.bijlagenEl.firstChild) g.bijlagenEl.append(vak);
        else klaar.then(() => { if (g === getekend && g.bijlagenSleutel === bijlagenSleutel) g.bijlagenEl.replaceChildren(vak); });
      }
    }

    // Zoals Outlook: het nieuwste bericht bovenaan, wie verder scrolt gaat
    // terug in de tijd. Alles staat open; wat je zelf dichtklapt, blijft dicht.
    const nu = new Set();
    let volgende = g.berichtenEl.firstChild;
    for (const b of [...d.berichten].reverse()) {
      const sleutel = b.box + b.id;
      nu.add(sleutel);
      let kt = g.kaarten.get(sleutel);
      if (!kt) {
        kt = maakKaart(b);
        g.kaarten.set(sleutel, kt);
        g.berichtenEl.insertBefore(kt.kaart, volgende);
      } else if (kt.kaart === volgende) {
        volgende = volgende.nextSibling;
      } else {
        g.berichtenEl.insertBefore(kt.kaart, volgende);
      }
      kt.b = b;
      // De ontvangers van een concept of een ingepland bericht komen later binnen.
      if (kt.aanlijn) kt.aanlijn.textContent = "Aan: " + namen(b.van).join(", ");
      zetOpen(kt, !staat.dicht.has(sleutel));
    }
    for (const [k, kt] of g.kaarten) if (!nu.has(k)) { kt.kaart.remove(); g.kaarten.delete(k); }
  }

  function maakKaart(b) {
    const sleutel = b.box + b.id;
    const kaart = el("div", "sd-bericht sd-dicht");
    kaart.dataset.sleutel = sleutel;
    const kop = el("div", "msgHeader sd-bkop");
    kop.tabIndex = 0;
    kop.setAttribute("role", "button");
    const rij = el("div", "msgHeaderImg");
    if (b.foto) {
      const img = el("img", "square_photo_32 rounded_profile_photo");
      img.src = b.foto; img.alt = "";
      rij.append(img);
    }
    const eigen = b.box !== "inbox";
    rij.append(el("div", "msgHeaderVal msgHeaderVal--sender", eigen ? "Ik" : namen(b.van).join(", ")));
    if (b.box === "draft") rij.append(el("span", "sd-rol sd-rol--concept", "Concept"));
    if (b.box === "scheduled") rij.append(ingeplandChip(b));
    rij.append(el("div", "msgHeaderVal sd-bdatum", b.datum));
    kop.append(rij);
    const aanlijn = eigen ? el("div", "msgHeaderVal sd-aanlijn", "Aan: " + namen(b.van).join(", ")) : null;
    if (aanlijn) kop.append(aanlijn);
    const kt = { kaart, kop, aanlijn, lijf: null, b, open: false };
    const wissel = () => {
      const open = !kt.open;
      if (open) { staat.open.add(sleutel); staat.dicht.delete(sleutel); } else { staat.open.delete(sleutel); staat.dicht.add(sleutel); }
      zetOpen(kt, open);
    };
    kop.addEventListener("click", wissel);
    kop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); wissel(); } });
    kaart.append(kop);
    return kt;
  }

  function zetOpen(kt, open) {
    const b = kt.b;
    kt.open = open;
    kt.kaart.classList.toggle("sd-dicht", !open);
    kt.kaart.classList.toggle("sd-nieuw", !!b.ongelezen);
    kt.kop.setAttribute("aria-expanded", String(open));
    if (kt.lijf) { kt.lijf.hidden = !open; }
    else if (open) {
      const lijf = el("div", "msgContent");
      // "Bezig met laden" pas na een ogenblik: komt het bericht snel, dan
      // verschuift er maar een keer iets in plaats van twee keer.
      const laadtekst = el("div", "msgHeaderVal sd-laadtekst", "Bezig met laden...");
      laadtekst.hidden = true;
      setTimeout(() => { laadtekst.hidden = false; }, 300);
      lijf.append(laadtekst);
      kt.lijf = lijf;
      kt.kaart.append(lijf);
      bericht(b).then((inh) => vulBericht(kt.kop, lijf, b, inh),
        (e) => lijf.replaceChildren(el("div", "msgHeaderVal", "Kon het bericht niet ophalen: " + e.message)));
    }
    // Pas als het bericht echt in beeld staat, zoals in Smartschool.
    if (open && b.ongelezen && !staat.bewustOngelezen.has(b.box + b.id)) {
      bericht(b).then(() => markeerGelezen(b)).then(() => kt.kaart.classList.toggle("sd-nieuw", !!kt.b.ongelezen), () => {});
    }
  }

  // Alle bijlagen van een gesprek bovenaan, met bij elk van wie en wanneer.
  // Een klik op die regel klapt dat bericht open en springt ernaartoe.
  function bijlagenVanGesprek(d) {
    const vak = el("div", "attachmentList sd-bijlagen sd-gesprekbijlagen");
    const titel = el("h3", "smsc-title--3 attachmentList__title titleWithLine grey", "Bijlagen in dit gesprek");
    vak.append(titel);
    const met = d.berichten.filter((b) => b.bijlage);
    const klaar = Promise.all(met.map((b) => bijlagen(b).then((l) => [b, l], () => [b, []]))).then((paren) => {
      let n = 0;
      for (const [b, lijst] of paren) {
        if (!lijst.length) continue;
        n += lijst.length;
        const herkomst = el("button", "sd-gesprekbijlagen__van",
          (b.box === "inbox" ? namen(b.van).join(", ") : "Ik") + " · " + kortDatum(b.datum));
        herkomst.type = "button";
        herkomst.title = "Naar dit bericht";
        herkomst.addEventListener("click", () => {
          const k = b.box + b.id;
          staat.open.add(k);
          staat.dicht.delete(k);
          const kt = getekend?.kaarten.get(k);
          if (kt) zetOpen(kt, true);
          leesEl.querySelector(`[data-sleutel="${CSS.escape(k)}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
        });
        const rijen = el("div");
        tekenBijlagen(rijen, lijst);
        rijen.querySelector("h3")?.remove();
        vak.append(herkomst, rijen);
      }
      titel.textContent = n === 1 ? "Bijlage in dit gesprek" : `Bijlagen in dit gesprek (${n})`;
      if (!n) vak.remove();
    });
    return { vak, klaar };
  }

  // Het lettertype van de pagina, zodat het bericht in het kader er net zo
  // uitziet als in Smartschool zelf.
  const fontLink = document.querySelector('link[href*="open-sans"]');
  const basis = getComputedStyle(document.body);

  // Het geciteerde vorige bericht onder een antwoord. Smartschool zet het na
  // een <p class="msg_partial"> ("Op ... schreef ...:"), in blauwe geneste
  // div's (color #033399). Mail van buiten gebruikt blockquote of de klassen
  // van Gmail en Outlook. Alles vanaf daar gaat in een <details>: dicht, en
  // open te klappen zonder script, want in het kader mag geen script lopen.
  // Staat er voor het citaat niets, dan is het geen antwoord maar het bericht
  // zelf (bv. doorgestuurd), en laten we het staan.
  const CITAAT = 'p.msg_partial, div[style*="033399"], blockquote, .gmail_quote, #divRplyFwdMsg, #appendonsend, .moz-cite-prefix';
  function verbergCitaat(html) {
    const doc = new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, "text/html");
    const start = doc.body.querySelector(CITAAT);
    if (!start) return html;
    const ervoor = doc.createRange();
    ervoor.setStart(doc.body, 0);
    ervoor.setEndBefore(start);
    const tekst = ervoor.toString().replace(/\s+/g, "");
    const beeld = ervoor.cloneContents().querySelector("img");
    if (!tekst && !beeld) return html;
    const details = doc.createElement("details");
    details.className = "sd-citaat";
    const samen = doc.createElement("summary");
    samen.title = "Eerder bericht tonen";
    samen.textContent = "•••";
    details.append(samen);
    // Het citaat en alles wat erna komt op hetzelfde niveau.
    const ouder = start.parentNode;
    let n = start;
    while (n) { const volgende = n.nextSibling; details.append(n); n = volgende; }
    ouder.append(details);
    // Lege regels die er net voor stonden, mogen weg.
    let vorige = details.previousSibling;
    while (vorige && (vorige.nodeName === "BR" || (vorige.nodeType === 3 && !vorige.textContent.trim()))) {
      const weg = vorige; vorige = vorige.previousSibling; weg.remove();
    }
    return doc.body.innerHTML;
  }

  function vulBericht(kop, lijf, b, inh) {
    const ontvangers = (label, veldNaam, extra) => {
      const lijst = inh[veldNaam] || [];
      if (!lijst.length && !extra) return;
      const r = el("div", "msgHeaderVal sd-ontv");
      const vul = (l, n) => {
        r.replaceChildren(el("span", "msgHeaderVal__label", label + ":"));
        l.forEach((o, i) => r.append(el("span", o.ongelezen ? "userNotRead" : "", o.naam + (i < l.length - 1 || n ? ", " : ""))));
        if (!n) return;
        const meer = el("button", "sd-meerontv", `en ${n} ${n === 1 ? "andere" : "anderen"}`);
        meer.type = "button";
        meer.title = "Alle ontvangers tonen";
        meer.addEventListener("click", async () => {
          meer.disabled = true;
          meer.textContent = "laden...";
          try { vul((await bericht(b, false, true))[veldNaam], 0); } catch (e) { meer.textContent = "mislukt: " + e.message; }
        });
        r.append(meer);
      };
      vul(lijst, extra);
      rijen.push(r);
    };
    // De ontvangers komen pas samen met de inhoud in beeld: een verschuiving, geen twee.
    const rijen = [];
    ontvangers("Ontvangers", "aan", inh.extraAan);
    ontvangers("Kopie", "cc", inh.extraCc);
    ontvangers("Bcc", "bcc", inh.extraBcc);

    // De inhoud is html van wie het schreef. In een iframe zonder
    // allow-scripts: niets ervan kan uitvoeren. allow-same-origin is er alleen
    // om de hoogte te meten, en is veilig zolang scripts uit staan.
    const ifr = document.createElement("iframe");
    ifr.className = "sd-body";
    ifr.title = "Inhoud van het bericht";
    ifr.setAttribute("sandbox", "allow-same-origin allow-popups allow-popups-to-escape-sandbox");
    ifr.srcdoc = `<!doctype html><meta charset="utf-8"><base target="_blank">` +
      (fontLink ? `<link rel="stylesheet" href="${fontLink.href}">` : "") +
      `<style>
        body{display:flow-root} html,body{margin:0;padding:0;font-family:${basis.fontFamily};font-size:${basis.fontSize};line-height:1.5;color:#262626;overflow-wrap:anywhere}
        img{max-width:100%;height:auto} table{max-width:100%} a{color:#278dd7}
        blockquote{margin:.6em 0;padding-left:.8em;border-left:3px solid #ccc;color:#868686}
        .sd-citaat{margin-top:.6em}
        .sd-citaat>summary{display:inline-block;list-style:none;padding:0 .5em;border:1px solid #ccc;border-radius:4px;
          background:#f1f1f1;color:#868686;font-size:11px;line-height:1.3;letter-spacing:1px;cursor:pointer}
        .sd-citaat>summary::-webkit-details-marker{display:none}
        .sd-citaat>summary:hover{background:#e3e3e3;color:#262626}
        .sd-citaat[open]>summary{margin-bottom:.4em}
      </style>${verbergCitaat(inh.html)}`;
    const pas = () => {
      // Een dichtgeklapt bericht meet nul; dan de oude hoogte laten staan.
      if (!ifr.offsetParent) return;
      // Op de inhoud meten en niet op het document: dat is minstens zo hoog
      // als het kader zelf, en dan krimpt het nooit meer (een citaat dichtklappen).
      try { ifr.style.height = Math.ceil(ifr.contentDocument.body.getBoundingClientRect().height) + 4 + "px"; } catch (_) { /* leeg */ }
    };
    // Alles onder de kop blijft onzichtbaar (maar wel op volle breedte, om te
    // meten) tot het kader zijn echte hoogte heeft. Anders staat het eerst
    // veertig pixels hoog met de knoppen er vlak onder, en springt het dan open.
    const val = el("div", "msgContentVal");
    val.append(ifr);
    const inhoud = el("div", "sd-wacht");
    const toon = () => {
      if (!inhoud.classList.contains("sd-wacht")) return;
      pas();
      kop.append(...rijen);
      inhoud.classList.remove("sd-wacht");
      lijf.querySelector(".sd-laadtekst")?.remove();
    };
    ifr.addEventListener("load", () => {
      pas();
      try { new ResizeObserver(pas).observe(ifr.contentDocument.body); } catch (_) { /* leeg */ }
      toon();
    });
    setTimeout(toon, 1500);
    inhoud.append(val);
    lijf.append(inhoud);

    if (b.bijlage) {
      const vak = el("div", "attachmentList sd-bijlagen");
      vak.append(el("div", "msgHeaderVal", "Bijlagen ophalen..."));
      inhoud.append(vak);
      bijlagen(b).then((lijst) => tekenBijlagen(vak, lijst),
        (e) => vak.replaceChildren(el("div", "msgHeaderVal", "Kon de bijlagen niet ophalen: " + e.message)));
    }

    // De knoppen staan bovenaan het bericht, onder de kop: zoals in een
    // mailprogramma, en je hoeft niet eerst door een lang bericht te scrollen.
    // Een concept in het gesprek: verder schrijven, in het venster.
    if (b.box === "draft") {
      const acties = el("div", "sd-acties");
      const k = el("button", "sd-actie", "Verder schrijven");
      k.type = "button";
      k.addEventListener("click", () => conceptBewerken(b));
      acties.append(k);
      inhoud.prepend(acties);
      return;
    }
    if (b.box !== "inbox") return;
    const acties = el("div", "sd-acties");
    // De klassen replymsg enz. dragen hun icoon alleen binnen `.menu-item` van
    // Smartschool; daarom zetten we de svg zelf, met dezelfde paden.
    const knop = (tekst, svg, doe) => {
      const k = el("button", "sd-actie", tekst);
      k.type = "button";
      const ico = el("span", "sd-actie__ico");
      icoon(ico, `${svg}/${svg}_16x16.svg`);
      k.prepend(ico);
      k.addEventListener("click", doe);
      acties.append(k);
    };
    if (b.antwoordbaar) {
      // Met Opstellen in het venster aan: het volledige opstelvenster, met
      // opmaak, bijlagen en ontvangers. Anders een tekstvak onder het bericht.
      knop("Beantwoorden", "mail_reply_ic_action", () => {
        if (inVenster()) { opstellen(b, 1); return; }
        staat.concept = { sleutel: b.box + b.id, tekst: staat.concept?.sleutel === b.box + b.id ? staat.concept.tekst : "" };
        tekenAntwoord(lijf, b, true);
      });
      knop("Beantwoord allen", "mail_reply_all_ic_action", () => opstellen(b, 2));
      knop("Doorsturen", "mail_forward_ic_action", () => opstellen(b, 3));
    }
    knop("Markeer als ongelezen", "mail_outline_ic_action", () => markeerOngelezen(b));
    inhoud.prepend(acties);
    // Stond je hier een antwoord te typen voor het gesprek opnieuw getekend
    // werd (er kwam iets binnen), dan staat het er weer.
    if (staat.concept && staat.concept.sleutel === b.box + b.id) tekenAntwoord(lijf, b, staat.concept.focus);
  }

  // ---------- antwoorden in het venster ----------
  //
  // Zoals het antwoordvenster van Smartschool, zonder het venster: de pagina
  // ?module=Messages&file=composeMessage&composeType=1&msgID=.. ophalen, haar
  // verborgen velden overnemen (origMsgID, composeAction 2, encryptedSender,
  // randomDir...) en het formulier posten met onderwerp en tekst. De
  // ontvanger staat er niet bij: Smartschool haalt die zelf uit origMsgID.
  // We controleren wel dat het venster echt een antwoord op dit bericht is;
  // anders gaat er niets weg.

  function alsHtml(tekst) {
    const veilig = tekst.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return veilig.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
      .map((x) => "<p>" + x.replace(/\n/g, "<br>") + "</p>").join("");
  }

  async function verstuurAntwoord(b, tekst) {
    const url = `/?module=Messages&file=composeMessage&boxType=${encodeURIComponent(b.box)}&composeType=1&msgID=${b.id}`;
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) throw new Error("antwoordvenster gaf HTTP " + r.status);
    const doc = new DOMParser().parseFromString(await r.text(), "text/html");
    const verborgen = {};
    for (const i of doc.querySelectorAll("input[type=hidden][name]")) verborgen[i.name] = i.value || "";
    if (String(verborgen.origMsgID || "") !== String(b.id)) throw new Error("het antwoordvenster hoort niet bij dit bericht; er is niets verstuurd");
    if (String(verborgen.composeAction || "") !== "2") throw new Error("het venster is geen antwoord; er is niets verstuurd");
    let onderwerp = (b.onderwerp || "").trim();
    if (!/^re:/i.test(onderwerp)) onderwerp = "Re: " + onderwerp;
    const velden = {
      module: "Messages", file: "composeMessage", boxType: b.box, composeType: "1", msgID: String(b.id),
      encryptedSender: verborgen.encryptedSender || "", send: "send",
      origMsgID: verborgen.origMsgID, composeAction: verborgen.composeAction,
      randomDir: verborgen.randomDir || "", uniqueUsc: verborgen.uniqueUsc || "",
      showTab: verborgen.showTab || "tab1Container", delFile: verborgen.delFile || "0",
      msgFormSelectedTab: verborgen.msgFormSelectedTab || "", sendDate: verborgen.sendDate || "",
      searchField3: "", searchField1: "", searchField4: "", searchField5: "",
      subject: onderwerp, copyToLVS: "dontCopyToLVS", message: alsHtml(tekst), bcc: "0",
    };
    const fd = new FormData();
    for (const [k, v] of Object.entries(velden)) fd.append(k, v);
    const p = await fetch(url, { method: "POST", body: fd, credentials: "same-origin" });
    if (!p.ok) throw new Error("versturen gaf HTTP " + p.status);
  }

  function tekenAntwoord(lijf, b, focus) {
    lijf.querySelector(".sd-antwoord")?.remove();
    const vak = el("div", "sd-antwoord");
    const kop = el("div", "sd-antwoord__kop", "Antwoord aan " + (namen(b.van)[0] || "afzender"));
    const veld = el("textarea", "sd-antwoord__tekst");
    veld.rows = 6;
    veld.placeholder = "Typ je antwoord. Ctrl+Enter verstuurt.";
    veld.value = staat.concept?.tekst || "";
    veld.addEventListener("input", () => { staat.concept = { sleutel: b.box + b.id, tekst: veld.value, focus: true }; });
    veld.addEventListener("blur", () => { if (staat.concept) staat.concept.focus = false; });
    const fout = el("div", "sd-antwoord__fout");
    fout.setAttribute("role", "alert");
    const knoppen = el("div", "sd-antwoord__knoppen");
    const stuur = el("button", "sa-knop sa-knop--hoofd", "Versturen");
    stuur.type = "button";
    const annuleer = el("button", "sa-knop", "Annuleren");
    annuleer.type = "button";
    const groot = el("button", "sd-antwoord__groot", "Groot venster");
    groot.type = "button";
    groot.title = "Met opmaak, bijlagen of extra ontvangers";
    knoppen.append(groot, annuleer, stuur);
    vak.append(kop, veld, fout, knoppen);
    lijf.append(vak);

    annuleer.addEventListener("click", () => {
      if (veld.value.trim() && !confirm("Je antwoord weggooien?")) return;
      staat.concept = null;
      vak.remove();
    });
    groot.addEventListener("click", () => opstellen(b, 1));
    const verstuur = async () => {
      const tekst = veld.value.trim();
      if (!tekst) { fout.textContent = "Er staat nog niets in je antwoord."; return; }
      fout.textContent = "";
      stuur.disabled = annuleer.disabled = veld.disabled = true;
      stuur.textContent = "Bezig...";
      try {
        await verstuurAntwoord(b, tekst);
        staat.concept = null;
        b.beantwoord = true;
        vak.replaceChildren(el("div", "sd-antwoord__ok", "Verstuurd."));
        // Je antwoord staat nu in Verzonden; haal die op zodat het in het gesprek komt.
        // Alleen de nieuwste vijftig van Verzonden: daar staat het bovenaan.
        setTimeout(() => { mapStaat(VERZONDEN).vers = false; laadNieuwste(VERZONDEN).then(() => { vernieuw(); tekenGesprek(); }); }, 800);
      } catch (e) {
        fout.textContent = "Niet verstuurd: " + e.message;
        stuur.disabled = annuleer.disabled = veld.disabled = false;
        stuur.textContent = "Versturen";
      }
    };
    stuur.addEventListener("click", verstuur);
    veld.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); verstuur(); } });
    if (focus) { veld.focus(); veld.setSelectionRange(veld.value.length, veld.value.length); }
  }

  // Zelfde opbouw als het sjabloon van Smartschool (attachmentList.mst), dus
  // dezelfde iconen per bestandssoort en dezelfde downloadknop. De naam opent
  // het bestand in de browser als Smartschool dat toelaat (wopi), en anders
  // downloadt hij het; zelfde url's als `openWopi` en `download` in de bundel.
  function tekenBijlagen(vak, lijst) {
    vak.replaceChildren();
    if (!lijst.length) return;
    vak.append(el("h3", "smsc-title--3 attachmentList__title titleWithLine grey", lijst.length === 1 ? "Bijlage" : `Bijlagen (${lijst.length})`));
    const rijen = el("div", "attachmentList__list");
    for (const a of lijst) {
      const dl = `/?module=Messages&file=download&fileID=${encodeURIComponent(a.id)}&target=0`;
      const open = a.online ? `/?module=Messages&file=wopi&fileID=${encodeURIComponent(a.id)}&target=0` : dl;
      const rij = el("div", "attachment");
      const titel = el("a", "attachment__title sd-bijlage__titel");
      titel.href = open;
      if (a.online) { titel.target = "_blank"; titel.rel = "noopener"; }
      titel.title = a.naam + (a.soort ? ` (${a.soort})` : "");
      if (a.icoon) titel.append(el("span", `attachment__title__icon smsc-svg smsc-svg--${a.icoon} smsc-svg--${a.icoon}--24`));
      titel.append(el("span", "attachment__title__label", a.naam));
      const knop = el("a", "attachment__action download");
      knop.href = dl;
      knop.title = "Downloaden";
      knop.setAttribute("aria-label", "Downloaden: " + a.naam);
      rij.append(titel, el("div", "attachment__size", a.grootte));
      if (globalThis.SdAfdruk) rij.append(globalThis.SdAfdruk.knop({ naam: a.naam, url: dl }, "sd-bijlage__print"));
      rij.append(knop);
      rijen.append(rij);
    }
    vak.append(rijen);
  }

  function kies(id) {
    staat.gekozen = id;
    const d = staat.draden.find((x) => x.id === id);
    staat.open = new Set();
    staat.dicht = new Set();
    staat.bewustOngelezen = new Set();
    // Zoals elke mailclient: het laatste bericht open (zie tekenGesprek), en
    // wat ongelezen is.
    if (d) d.berichten.forEach((b) => { if (b.ongelezen) staat.open.add(b.box + b.id); });
    getekend = null;
    tekenLijst();
    tekenGesprek();
    leesEl.parentElement.scrollTop = 0;
    // Een concept open je om verder te schrijven, niet om te lezen.
    const laatste = d && d.berichten[d.berichten.length - 1];
    // In een gewone map lees je eerst het gesprek; daar staat bij het concept
    // de knop Verder schrijven.
    if (laatste && laatste.box === "draft" && staat.map && staat.map.type === "draft" &&
      document.documentElement.dataset.krijtjeOpsteller === "aan") conceptBewerken(laatste);
  }

  // Na het verdiepen verandert de id van een draad (er kwamen berichten bij).
  // Zoek de draad terug via een bericht dat erin zat.
  function herkies() {
    if (!staat.gekozen || staat.gekozen === BIJLAGEN) return;
    // Op elk bericht dat erin zat, niet alleen het eerste: een draad kan bij
    // het verdiepen een ouder bericht vooraan krijgen of met een andere
    // samensmelten.
    const oud = staat.gekozen.split("-");
    const d = staat.draden.find((x) => x.id.split("-").some((k) => oud.includes(k)));
    // Tijdens het laden kan een map even leeg zijn (verversen begint met
    // leegmaken): dan het gesprek vasthouden; na het laden kijken we opnieuw.
    if (!d && staat.laden > 0) return;
    if (!d) { staat.gekozen = null; tekenGesprek(); return; }
    if (d.id !== staat.gekozen) { staat.gekozen = d.id; tekenGesprek(); }
  }

  // ---------- alles gelezen ----------
  //
  // Elk ongelezen bericht in de lijst zoals je hem nu ziet (zoeken en filter
  // tellen mee), een voor een, met hetzelfde commando als bij openen.
  async function allesGelezen() {
    const te = zichtbareDraden().flatMap((d) => d.berichten).filter((b) => b.ongelezen);
    if (!te.length) { statusEl.textContent = "Er staat niets ongelezen in deze lijst."; return; }
    if (te.length > 1 && !confirm(`${te.length} berichten op gelezen zetten?`)) return;
    const knop = $(".sd-allesgelezen");
    knop.disabled = true;
    let n = 0;
    for (const b of te) {
      statusEl.textContent = `Op gelezen zetten: ${++n} van ${te.length}...`;
      await markeerGelezen(b, true);
    }
    knop.disabled = false;
    zetStatus();
  }

  // ---------- bijlagenoverzicht ----------
  //
  // Alle bijlagen van de berichten in de lijst zoals je hem nu ziet. Smartschool
  // geeft per bericht alleen een vlag; de bijlagen zelf vragen een aanroep per
  // bericht, dus een voor een en onthouden.
  let overzichtTeller = 0;
  async function tekenBijlagenOverzicht() {
    const ronde = ++overzichtTeller;
    leesEl.replaceChildren();
    leesEl.append(el("h2", "msgSubject smsc-title--1 sd-titel", "Bijlagen"));
    const met = zichtbareDraden().flatMap((d) => d.berichten.filter((b) => b.bijlage).map((b) => [d, b]))
      .sort((x, y) => (y[1].datum || "").localeCompare(x[1].datum || ""));
    const noot = el("p", "sd-noot");
    leesEl.append(noot);
    if (!met.length) { noot.textContent = "Geen berichten met bijlagen in deze lijst."; return; }
    const lijst = el("div", "attachmentList sd-bijlagen sd-overzicht");
    leesEl.append(lijst);
    let aantal = 0;
    for (let i = 0; i < met.length; i++) {
      if (ronde !== overzichtTeller || staat.gekozen !== BIJLAGEN) return; // weggeklikt
      noot.textContent = `${aantal} bijlagen, nog ${met.length - i} berichten na te kijken...`;
      const [d, b] = met[i];
      let bl;
      try { bl = await bijlagen(b); } catch (e) { continue; }
      if (ronde !== overzichtTeller || staat.gekozen !== BIJLAGEN) return;
      if (!bl.length) continue;
      aantal += bl.length;
      const groep = el("div", "sd-overzicht__groep");
      const kop = el("button", "sd-overzicht__kop");
      kop.type = "button";
      kop.title = "Open het gesprek";
      kop.append(
        el("span", "sd-overzicht__wie", b.box === "inbox" ? namen(b.van).join(", ") : "Ik"),
        el("span", "sd-overzicht__onderwerp", b.onderwerp),
        el("span", "sd-overzicht__datum", kortDatum(b.datum)),
      );
      kop.addEventListener("click", () => {
        kies(d.id);
        staat.open = new Set([b.box + b.id]);
        staat.dicht = new Set(d.berichten.map((x) => x.box + x.id).filter((k) => k !== b.box + b.id));
        tekenGesprek();
      });
      const vak = el("div");
      tekenBijlagen(vak, bl);
      vak.querySelector("h3")?.remove();
      groep.append(kop, vak);
      lijst.append(groep);
    }
    noot.textContent = aantal === 1 ? "1 bijlage" : `${aantal} bijlagen in ${met.length} berichten`;
  }

  function toonBijlagen() {
    staat.gekozen = BIJLAGEN;
    tekenLijst();
    tekenGesprek();
    leesEl.parentElement.scrollTop = 0;
  }

  // ---------- mappen: verplaatsen en beheren ----------
  //
  // Dezelfde commando's als de mappenkolom en de werkbalk van Smartschool:
  //   quickmove messages   boxType, boxID, msgID, toBoxType, toBoxID
  //   save postbox         name, boxType, boxID, clAction, addOrEdit (add: boxID = de bovenliggende map)
  //   delete postbox       boxType, boxID
  // en voor slimme mappen het subsysteem `smartfolder`: addtreefolder (name,
  // boxType, boxID 0, clAction add), savesmartfoldername (name, folderID),
  // deletesmartfolder (folderID). De regels van een slimme map stelt
  // Smartschool in op een eigen pagina (manageSmartFolder); die openen we.

  // De mappen zoals ze in de kolom staan, met hun diepte.
  function alleMappen() {
    return [...mappenEl.querySelectorAll("[oriclass][boxtype][boxid]")].map((e) => ({
      type: e.getAttribute("boxtype"), id: e.getAttribute("boxid"), naam: e.getAttribute("boxname") || "",
      sub: (e.getAttribute("oriclass") || "").includes("sub"),
    }));
  }
  // Handmatige mappen: Postvak in en alles eronder. Alleen daar kan een
  // ontvangen bericht naartoe.
  const handmatig = () => alleMappen().filter((m) => m.type === "inbox");
  const slim = () => alleMappen().filter((m) => m.type === "smartfolder");

  async function verplaats(berichten, doel) {
    const te = berichten.filter((b) => b.box === "inbox" && b.map.startsWith("inbox_") && b.map !== mapSleutel(doel));
    if (!te.length) { statusEl.textContent = "Niets te verplaatsen: verzonden berichten blijven in Verzonden."; return; }
    let n = 0;
    for (const b of te) {
      statusEl.textContent = `Verplaatsen naar ${doel.naam}: ${++n} van ${te.length}...`;
      const [, id] = b.map.split("_");
      await commando("quickmove messages", { boxType: "inbox", boxID: id, msgID: b.id, toBoxType: "inbox", toBoxID: doel.id });
      // De tellers van Smartschool volgen een ongelezen bericht.
      if (b.ongelezen) { teller(b, -1); teller({ map: mapSleutel(doel) }, +1); }
      haalWeg([b]);
    }
    // Uit de bron zijn ze al weg; de doelmap ververst, en wordt op de
    // achtergrond opnieuw doorlopen voor een ouder bericht dat erbij kwam.
    statusEl.textContent = `${te.length} ${te.length === 1 ? "bericht" : "berichten"} verplaatst naar ${doel.naam}.`;
    staat.gekozen = null;
    ververs({ ouder: [doel] });
  }

  // Een gesprek naar een map slepen.
  lijstEl.addEventListener("dragstart", (e) => {
    const rij = e.target.closest(".sd-draad");
    if (!rij) return;
    e.dataTransfer.setData("text/x-sd-draad", rij.dataset.id);
    e.dataTransfer.effectAllowed = "move";
    document.documentElement.classList.add("sd-sleept");
  });
  lijstEl.addEventListener("dragend", () => {
    document.documentElement.classList.remove("sd-sleept");
    mappenEl.querySelectorAll(".sd-doel").forEach((x) => x.classList.remove("sd-doel"));
  });
  const doelVan = (t) => {
    const k = t.closest && t.closest("[oriclass][boxtype]");
    return k && k.getAttribute("boxtype") === "inbox" ? k : null;
  };
  mappenEl.addEventListener("dragover", (e) => {
    if (!staat.aan || !e.dataTransfer.types.includes("text/x-sd-draad")) return;
    const k = doelVan(e.target);
    mappenEl.querySelectorAll(".sd-doel").forEach((x) => { if (x !== k) x.classList.remove("sd-doel"); });
    if (!k) return;
    e.preventDefault();
    k.classList.add("sd-doel");
  });
  mappenEl.addEventListener("drop", (e) => {
    const k = doelVan(e.target);
    const id = e.dataTransfer.getData("text/x-sd-draad");
    if (!k || !id) return;
    e.preventDefault();
    k.classList.remove("sd-doel");
    const d = staat.draden.find((x) => x.id === id);
    if (d) verplaats(d.berichten, mapVan(k));
  });

  // Het beheervenster. Na een wijziging herladen we de pagina: de mappenkolom
  // is van Smartschool, en die bouwt zich alleen zelf opnieuw op.
  function mappenBeheer() {
    const achter = el("div", "sa-achter");
    const venster = el("div", "sa-venster sd-mappenvenster");
    venster.setAttribute("role", "dialog");
    venster.setAttribute("aria-modal", "true");
    venster.setAttribute("aria-label", "Mappen beheren");
    achter.append(venster);
    document.body.append(achter);
    const sluit = () => achter.remove();
    achter.addEventListener("mousedown", (e) => { if (e.target === achter) sluit(); });
    venster.addEventListener("keydown", (e) => { if (e.key === "Escape") sluit(); });

    const fout = el("div", "sa-fout");
    fout.setAttribute("role", "alert");
    const klaar = () => { sessionStorage.setItem("sd-mappen-open", "1"); location.reload(); };
    const doe = async (fn) => {
      fout.textContent = "";
      venster.querySelectorAll("button, input").forEach((x) => { x.disabled = true; });
      try { await fn(); klaar(); } catch (e) {
        fout.textContent = "Mislukt: " + e.message;
        venster.querySelectorAll("button, input").forEach((x) => { x.disabled = false; });
      }
    };
    const knop = (tekst, fn, cls) => { const b = el("button", "sa-knop" + (cls ? " " + cls : ""), tekst); b.type = "button"; b.addEventListener("click", fn); return b; };

    const kop = el("div", "sa-kop");
    kop.append(el("h2", "sa-titel", "Mappen beheren"));
    const x = knop("×", sluit, "sa-sluit");
    x.className = "sa-sluit";
    x.setAttribute("aria-label", "Sluiten");
    kop.append(x);
    const lijf = el("div", "sa-lijf");
    venster.append(kop, lijf);

    // Hernoemen gebeurt in de rij zelf.
    function rij(m, acties) {
      const r = el("div", "sd-mbrij" + (m.sub ? " sd-mbrij--sub" : ""));
      const naam = el("span", "sd-mbrij__naam", m.naam);
      r.append(naam, ...acties.map(([t, fn]) => knop(t, () => fn(r, naam), "sd-mbknop")));
      return r;
    }
    function hernoemIn(r, naam, opslaan) {
      const inp = el("input", "sd-mbinvoer");
      inp.value = naam.textContent;
      naam.replaceWith(inp);
      r.querySelectorAll(".sd-mbknop").forEach((b) => b.remove());
      const ok = knop("Bewaren", () => {
        const v = inp.value.trim();
        if (v.length < 2) { fout.textContent = "Een naam heeft minstens twee tekens."; return; }
        doe(() => opslaan(v));
      }, "sd-mbknop sa-knop--hoofd");
      r.append(ok, knop("Annuleren", () => { sluit(); mappenBeheer(); }, "sd-mbknop"));
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") ok.click(); });
      inp.focus();
      inp.select();
    }
    function nieuw(label, metOuder, maak) {
      const r = el("div", "sd-mbnieuw");
      const inp = el("input", "sd-mbinvoer");
      inp.placeholder = label;
      r.append(inp);
      let ouder = null;
      if (metOuder) {
        ouder = el("select", "sd-keuze");
        ouder.setAttribute("aria-label", "Onder welke map");
        for (const m of handmatig()) { const o = el("option", "", (m.sub ? "  " : "") + "onder " + m.naam); o.value = m.id; ouder.append(o); }
        r.append(ouder);
      }
      r.append(knop("Toevoegen", () => {
        const v = inp.value.trim();
        if (v.length < 2) { fout.textContent = "Een naam heeft minstens twee tekens."; return; }
        doe(() => maak(v, ouder && ouder.value));
      }, "sa-knop--hoofd"));
      return r;
    }

    // Handmatig
    lijf.append(el("h3", "sd-mbtitel", "Handmatige mappen"),
      el("p", "sa-uitleg", "Hier zet jij berichten in. Sleep een gesprek uit de lijst op een map, of kies de map bovenaan een gesprek."));
    for (const m of handmatig().filter((m) => m.id !== "0")) {
      lijf.append(rij(m, [
        ["Hernoem", (r, naam) => hernoemIn(r, naam, (v) => commando("save postbox", { name: v, boxType: "inbox", boxID: m.id, clAction: "edit", addOrEdit: "edit" }))],
        ["Verwijder", async () => {
          // Alleen een lege map: wat Smartschool met de berichten erin doet,
          // zegt de bundel niet, en dat zoeken we niet uit op echte post.
          fout.textContent = "";
          const inhoud = await koppen(m, "date", "desc").catch(() => null);
          if (inhoud === null) { fout.textContent = "Kon niet nagaan of de map leeg is."; return; }
          if (inhoud.length) { fout.textContent = `"${m.naam}" bevat nog berichten. Verplaats ze eerst; alleen een lege map kan hier weg.`; return; }
          if (!confirm(`De lege map "${m.naam}" verwijderen?`)) return;
          doe(() => commando("delete postbox", { boxType: "inbox", boxID: m.id }));
        }],
      ]));
    }
    lijf.append(nieuw("Naam van een nieuwe map", true,
      (v, ouder) => commando("save postbox", { name: v, boxType: "inbox", boxID: ouder || "0", clAction: "add", addOrEdit: "add" })));

    // Slim
    lijf.append(el("h3", "sd-mbtitel", "Slimme mappen"),
      el("p", "sa-uitleg", "Een slimme map verzamelt zelf berichten volgens regels (afzender, onderwerp, datum...). De berichten blijven waar ze staan; verwijderen haalt alleen de map weg."));
    for (const m of slim()) {
      lijf.append(rij(m, [
        ["Regels", () => window.open(`/?module=Messages&file=manageSmartFolder&function=manageRules&folderID=${encodeURIComponent(m.id)}`, "_blank")],
        ["Hernoem", (r, naam) => hernoemIn(r, naam, (v) => commando("savesmartfoldername", { name: v, folderID: m.id }, "smartfolder"))],
        ["Verwijder", () => {
          if (!confirm(`De slimme map "${m.naam}" verwijderen? De berichten zelf blijven staan.`)) return;
          doe(() => commando("deletesmartfolder", { folderID: m.id }, "smartfolder"));
        }],
      ]));
    }
    lijf.append(nieuw("Naam van een nieuwe slimme map", false,
      (v) => commando("addtreefolder", { name: v, boxType: "smartfolder", boxID: "0", clAction: "add" }, "smartfolder")));
    lijf.append(el("p", "sa-uitleg", "Na het toevoegen: kies Regels bij de nieuwe map om in te stellen wat erin komt."));
    lijf.append(fout);
  }

  // Bovenaan een gesprek: naar welke map.
  // ---------- snelmenu ----------
  //
  // Rechtermuisknop op een gesprek in de lijst of op een bericht in het
  // gesprek: openen, gelezen of ongelezen, en verplaatsen naar een map. Op
  // een gesprek gaat het om alle ontvangen berichten ervan, op een bericht
  // om dat ene. Verzonden berichten blijven in Verzonden.
  let menuEl = null;
  function sluitMenu() { menuEl?.remove(); menuEl = null; }
  function snelmenu(x, y, items) {
    sluitMenu();
    menuEl = el("div", "sd-menu");
    menuEl.setAttribute("role", "menu");
    for (const it of items) {
      if (it === "-") { menuEl.append(el("div", "sd-menu__lijn")); continue; }
      if (it.kop) { menuEl.append(el("div", "sd-menu__kop", it.kop)); continue; }
      const k = el("button", "sd-menu__item" + (it.diep ? " sd-menu__item--diep" : "") + (it.gevaar ? " sd-menu__item--gevaar" : "") + (it.kleur ? " sd-menu__item--kleur sd-kleur-" + it.kleur : ""), it.tekst);
      k.type = "button";
      k.setAttribute("role", "menuitem");
      if (it.uit) k.disabled = true;
      k.addEventListener("click", () => { sluitMenu(); it.doe(); });
      menuEl.append(k);
    }
    document.body.append(menuEl);
    // Binnen het scherm houden, ook bij inzoomen.
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + "px";
    menuEl.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + "px";
    menuEl.querySelector("button:not(:disabled)")?.focus();
  }
  document.addEventListener("mousedown", (e) => { if (menuEl && !menuEl.contains(e.target)) sluitMenu(); }, true);
  document.addEventListener("keydown", (e) => {
    if (!menuEl) return;
    if (e.key === "Escape") { sluitMenu(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const ks = [...menuEl.querySelectorAll("button:not(:disabled)")];
      const i = ks.indexOf(document.activeElement);
      ks[(i + (e.key === "ArrowDown" ? 1 : ks.length - 1)) % ks.length]?.focus();
    }
  });
  window.addEventListener("scroll", sluitMenu, true);
  window.addEventListener("resize", sluitMenu);

  // ---------- de acties van Smartschool ----------
  //
  // Alles wat de werkbalk en het rechtsklikmenu van Smartschool kunnen, kan
  // hier ook. Dezelfde aanroepen als main-built.js van Messages:
  //   archiveren   POST /Messages/Xhr/archivemessages, msgIDs[]
  //   verwijderen  postboxes "delete messages" (boxType, boxID, msgID), naar de prullenmand
  //   markering    postboxes "save msglabel" (boxType, msgLabel, msgID, clAction)
  //   afdrukken    het leesvenster met &print=1
  //   concept      composeMessage met composeType=5
  // Opslaan in Mijn documenten en Toevoegen aan het LVS openen een venster van
  // Smartschool zelf; dat loopt via brug.js, dat in de pagina draait.

  const VENSTER = "width=800,height=775,left=125,top=40,toolbar=no,menubar=no,status=no,location=no,resizable=yes,scrollbars=yes";
  const KLEUREN = [["3", "Rood"], ["2", "Geel"], ["1", "Groen"], ["4", "Blauw"]];

  function brug(actie, ids) {
    document.dispatchEvent(new CustomEvent("krijtje:brug", { detail: JSON.stringify({ actie, ids: ids.map(String) }) }));
  }
  document.addEventListener("krijtje:brug-fout", (e) => { statusEl.textContent = "Smartschool weigerde: " + e.detail; });

  function afdrukken(b) {
    window.open(`/?module=Messages&file=readMessage&boxType=${encodeURIComponent(b.box)}&msgID=${b.id}&print=1`, "", VENSTER);
  }
  function conceptBewerken(b) {
    opstelVenster(`/?module=Messages&file=composeMessage&boxType=draft&composeType=5&msgID=${b.id}`, plekVoor(b));
  }
  // Na archiveren of verwijderen: weg uit hun map, en verversen. `ouder`:
  // mappen waar ze naartoe gingen, voor een ouder bericht dat niet bij de
  // nieuwste vijftig staat.
  function opnieuwLezen(weg, ouder = []) {
    haalWeg(weg);
    staat.gekozen = null;
    ververs({ ouder });
  }
  // Waar archiveren naartoe gaat: de map Archief, als die zo heet; anders
  // weten we het niet en lopen we de eigen mappen opnieuw door.
  const archiefMappen = () => {
    const a = handmatig().filter((m) => /archie[fv]/i.test(m.naam));
    return a.length ? a : handmatig();
  };

  async function archiveer(berichten) {
    const te = berichten.filter((b) => b.box === "inbox");
    if (!te.length) { statusEl.textContent = "Alleen ontvangen berichten gaan naar het archief."; return; }
    const body = new URLSearchParams();
    te.forEach((b) => body.append("msgIDs[]", String(b.id)));
    statusEl.textContent = "Archiveren...";
    try {
      const r = await fetch("/Messages/Xhr/archivemessages", {
        method: "POST", body, credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" },
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json().catch(() => ({}));
      const n = Array.isArray(j.success) ? j.success.length : te.length;
      te.filter((b) => b.ongelezen).forEach((b) => teller(b, -1));
      statusEl.textContent = `${n} ${n === 1 ? "bericht" : "berichten"} gearchiveerd.`;
      // `success` is een lijst ids; is ze iets anders, dan rekenen we op alle.
      const ids = Array.isArray(j.success) && j.success.every((x) => typeof x !== "object") ? j.success.map(String) : null;
      const gelukt = ids ? te.filter((b) => ids.includes(String(b.id))) : te;
      opnieuwLezen(gelukt, archiefMappen());
    } catch (e) { statusEl.textContent = "Archiveren mislukt: " + e.message; }
  }

  async function verwijder(berichten) {
    if (!berichten.length) return;
    const wat = berichten.length === 1 ? `het bericht "${berichten[0].onderwerp || ""}"` : `${berichten.length} berichten`;
    // Een ingepland antwoord hoort bij het gesprek en gaat dus mee weg. Dat
    // betekent dat het nooit vertrekt, en dat zeggen we erbij.
    const plan = berichten.filter((b) => b.box === "scheduled").length;
    const let_op = !plan ? "" : "\n\nLet op: " + (berichten.length === 1 ? "dit bericht is ingepland en wordt dan niet verstuurd."
      : plan === 1 ? "daar zit een ingepland bericht bij, en dat wordt dan niet verstuurd."
        : `daar zitten ${plan} ingeplande berichten bij, en die worden dan niet verstuurd.`);
    if (!confirm(`Wil je ${wat} verwijderen? Het gaat naar de prullenmand.` + let_op)) return;
    let n = 0;
    for (const b of berichten) {
      statusEl.textContent = `Verwijderen: ${++n} van ${berichten.length}...`;
      const [type, id] = b.map.split("_");
      await commando("delete messages", { boxType: type, boxID: id || "0", msgID: b.id });
      if (b.ongelezen) teller(b, -1);
    }
    statusEl.textContent = `${berichten.length} ${berichten.length === 1 ? "bericht" : "berichten"} verwijderd.`;
    opnieuwLezen(berichten);
  }

  async function markeer(berichten, kleur) {
    for (const b of berichten) {
      const [type] = b.map.split("_");
      await commando("save msglabel", { boxType: type, msgLabel: kleur, msgID: b.id, clAction: "label" });
      b.vlag = kleur;
    }
    tekenLijst();
  }

  // Het bericht waarop de werkbalk werkt: het laatste dat je in het open
  // gesprek aanklikte of openklapte, anders het nieuwste van het gesprek.
  // laatsteVerstuurd staat in logica.js: ook een ingepland bericht telt niet.

  function huidigBericht() {
    const d = staat.draden.find((x) => x.id === staat.gekozen);
    if (!d) return null;
    return d.berichten.find((b) => b.box + b.id === staat.huidig) || laatsteVerstuurd(d.berichten);
  }
  leesEl.addEventListener("click", (e) => {
    const kaart = e.target.closest(".sd-bericht");
    const kt = kaart && getekend?.kaarten.get(kaart.dataset.sleutel);
    if (kt) staat.huidig = kt.b.box + kt.b.id;
  }, true);

  // De werkbalk van Smartschool blijft staan. Wat geen bericht nodig heeft
  // (nieuw bericht, instellingen) doet gewoon wat het deed; wat wel een
  // bericht nodig heeft, werkt op het bericht dat je open hebt.
  document.addEventListener("click", (e) => {
    if (!staat.aan) return;
    const knop = e.target.closest("#toolbarButtons > div");
    if (!knop) return;
    const soort = knop.className.split(/\s+/)[0];
    if (["new", "admin"].includes(soort)) return;
    if (soort === "search") {
      // Zoeken van Smartschool toont zijn treffers in zijn eigen lijst.
      vak.checked = false;
      vak.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (soort === "get") { td.querySelector(".sd-ververs")?.click(); return; }
    const b = huidigBericht();
    if (!b) { statusEl.textContent = "Open eerst een gesprek."; return; }
    const r = knop.getBoundingClientRect();
    switch (soort) {
      case "reply": if (b.box === "inbox" && b.antwoordbaar) opstellen(b, 1); else statusEl.textContent = "Op dit bericht kan je niet antwoorden."; break;
      case "replyall": if (b.box === "inbox" && b.antwoordbaar) opstellen(b, 2); else statusEl.textContent = "Op dit bericht kan je niet antwoorden."; break;
      // Een ingepland bericht is nog niet weg: niets om door te sturen of toe te voegen.
      case "forward": if (b.box === "scheduled") statusEl.textContent = "Een ingepland bericht kan je nog niet doorsturen."; else opstellen(b, 3); break;
      case "print": afdrukken(b); break;
      case "archive": archiveer([b]); break;
      case "lvs": if (b.box === "scheduled") statusEl.textContent = "Een ingepland bericht kan nog niet naar het LVS."; else brug("lvs", [b.id]); break;
      case "drop": verwijder([b]); break;
      case "move": snelmenu(r.right + 4, r.top, menuItems([b], null).filter((it) => it === "-" || it.kop || it.verplaats)); break;
      default: break;
    }
  }, true);

  function menuItems(berichten, open) {
    const items = [];
    if (open) items.push({ tekst: "Openen", doe: open }, "-");
    const een = berichten.length === 1 ? berichten[0] : null;
    const laatste = laatsteVerstuurd(berichten);
    const ontv = berichten.filter((b) => b.box === "inbox");
    if (een && een.box === "draft") items.push({ tekst: "Bewerk dit concept", doe: () => conceptBewerken(een) });
    if (laatste) {
      const sfx = een ? "" : " (laatste bericht)";
      if (laatste.box === "inbox" && laatste.antwoordbaar) {
        items.push({ tekst: "Beantwoorden" + sfx, doe: () => opstellen(laatste, 1) });
        items.push({ tekst: "Beantwoorden aan allen" + sfx, doe: () => opstellen(laatste, 2) });
      }
      if (laatste.box !== "draft" && laatste.box !== "scheduled") items.push({ tekst: "Doorsturen" + sfx, doe: () => opstellen(laatste, 3) });
      items.push("-", { tekst: "Afdrukken" + sfx, doe: () => afdrukken(laatste) });
    }
    if (ontv.length) items.push({ tekst: "Archiveren", doe: () => archiveer(ontv) });
    items.push({ tekst: "Opslaan in Mijn documenten", doe: () => brug("mydoc", berichten.map((b) => b.id)) });
    if (laatste && laatste.box !== "draft" && laatste.box !== "scheduled") items.push({ tekst: "Toevoegen aan het LVS" + (een ? "" : " (laatste bericht)"), doe: () => brug("lvs", [laatste.id]) });
    items.push("-");
    const ongelezen = berichten.filter((b) => b.ongelezen);
    items.push({ kop: "Markering" });
    for (const [k, naam] of KLEUREN) items.push({ tekst: naam, diep: true, kleur: k, doe: () => markeer(berichten, k) });
    if (berichten.some((b) => b.vlag && b.vlag !== "0")) items.push({ tekst: "Verwijder markering", diep: true, doe: () => markeer(berichten, "0") });
    items.push("-");
    const ontvangen = berichten.filter((b) => b.box === "inbox");
    if (ongelezen.length) items.push({ tekst: "Markeer als gelezen", doe: async () => { for (const b of ongelezen) await markeerGelezen(b, true); tekenGesprek(); } });
    else if (ontvangen.length) items.push({ tekst: "Markeer als ongelezen", doe: () => markeerOngelezen(ontvangen[ontvangen.length - 1]) });
    const verplaatsbaar = ontvangen.filter((b) => b.map.startsWith("inbox_"));
    items.push("-", { kop: verplaatsbaar.length ? "Verplaatsen naar" : "Verplaatsen kan alleen met ontvangen berichten" });
    if (verplaatsbaar.length) {
      for (const m of handmatig()) {
        const al = verplaatsbaar.every((b) => b.map === mapSleutel(m));
        items.push({ tekst: m.naam, diep: !!m.sub, uit: al, verplaats: true, doe: () => verplaats(verplaatsbaar, m) });
      }
    }
    items.push("-", { tekst: berichten.length === 1 ? "Verwijderen" : `Verwijderen (${berichten.length} berichten)`, gevaar: true, doe: () => verwijder(berichten) });
    return items;
  }

  lijstEl.addEventListener("contextmenu", (e) => {
    const rij = e.target.closest(".sd-draad");
    if (!rij) return;
    const d = staat.draden.find((x) => x.id === rij.dataset.id);
    if (!d) return;
    e.preventDefault();
    snelmenu(e.clientX, e.clientY, menuItems(d.berichten, () => kies(d.id)));
  });
  leesEl.addEventListener("contextmenu", (e) => {
    const kaart = e.target.closest(".sd-bericht");
    // In de tekst van een bericht (het kader) blijft het gewone menu van de browser.
    if (!kaart || !e.target.closest(".sd-bkop")) return;
    const kt = getekend?.kaarten.get(kaart.dataset.sleutel);
    if (!kt) return;
    e.preventDefault();
    snelmenu(e.clientX, e.clientY, menuItems([kt.b], kt.open ? null : () => { staat.open.add(kaart.dataset.sleutel); staat.dicht.delete(kaart.dataset.sleutel); zetOpen(kt, true); }));
  });

  // ---------- laden ----------

  // De laadbalk: hoeveel van de map en de mappen eromheen (archief, eigen
  // mappen, Verzonden) binnen is. Openen kan intussen gewoon.
  function zetStatus() {
    const mappen = [staat.map, ...contextVan(staat.map)].map(mapStaat);
    // Tussen twee mappen is er even geen enkele bezig; de keten loopt dan nog.
    const bezig = staat.laden > 0 || mappen.some((st) => st.bezig);
    const n = staat.draden.length;
    let tekst = n === 1 ? "1 gesprek" : `${n} gesprekken`;
    if (bezig) {
      // Per map de helft voor de nieuwste vijftig, de helft voor de oudere.
      const deel = mappen.reduce((som, st) => som + (st.vers ? 0.5 : 0) +
        (st.diep ? 0.5 : st.stappen ? 0.5 * st.stap / st.stappen : 0), 0) / mappen.length;
      const pct = Math.min(99, Math.round(deel * 100));
      tekst += mappen.every((st) => st.vers) ? ` · oudere berichten laden, ${pct}%` : ` · nieuwste berichten laden, ${pct}%`;
      laadbalk.hidden = false;
      laadbalk.firstChild.style.width = pct + "%";
      laadbalk.title = "Het archief, je mappen en Verzonden komen nog binnen. Wat je aanklikt, gaat voor.";
    } else {
      laadbalk.hidden = true;
    }
    statusEl.textContent = tekst;
  }

  function vernieuw() {
    herbereken();
    herkies();
    tekenLijst();
    zetStatus();
    onthoud();
  }

  // Een concept hoort bij zijn gesprek via zijn ontvangers, zoals een bericht
  // in Verzonden. De lijst van In ontwerp noemt alleen jezelf; de ontvangers
  // staan in het concept zelf. Op de achtergrond, met dezelfde aanroep als bij
  // openen, dus daarna in de cache. Een ingepland bericht net zo.
  async function conceptOntvangers(st) {
    for (const b of st.berichten.values()) {
      if ((b.box !== "draft" && b.box !== "scheduled") || b.ontvangersGelezen) continue;
      b.ontvangersGelezen = true;
      try {
        const inh = await bericht(b, true);
        b.van = [...inh.aan, ...inh.cc].map((o) => o.naam).join(", ");
      } catch (_) { /* dan blijft het een los concept */ }
    }
    vernieuw();
  }

  // ---------- laden ----------
  //
  // Smartschool geeft vijftig berichten per aanroep, zonder paging, en doet
  // de aanroepen van een sessie een voor een. Daarom:
  //   1. eerst breed: van elke map de nieuwste vijftig, op datum. Dan staan
  //      alle recente gesprekken heel in beeld, ook met hun antwoorden uit
  //      Verzonden en je eigen mappen;
  //   2. dan diep: de andere sorteringen, map na map, voor oudere berichten.
  //      Op de achtergrond; wat je aanklikt, gaat voor.
  // Verversen (na versturen, met de knop) vraagt alleen de nieuwste vijftig
  // opnieuw en voegt ze samen met wat er al is (voegSamen in logica.js).

  const PAGINA = 50;

  // De aanroepen voor een map, een na een: verversen en dieper lezen lopen
  // nooit tegelijk voor dezelfde map. Een fout houdt de rij niet op.
  function inRij(st, werk) {
    st.bezig++;
    st.rij = (st.rij || Promise.resolve()).then(werk)
      .catch((e) => { statusEl.textContent = "Fout: " + e.message; })
      .finally(() => { st.bezig--; vernieuw(); });
    return st.rij;
  }

  function laadNieuwste(map) {
    const st = mapStaat(map);
    return inRij(st, async () => {
      if (st.vers) return;
      // De map die je bekijkt, wacht je op; de andere zijn achtergrond.
      const getoond = staat.map && mapSleutel(staat.map) === mapSleutel(map);
      const pagina = await koppen(map, "date", "desc", !getoond);
      // De ontvangers die Krijtje bij een concept of gepland bericht invulde,
      // blijven staan; na verversen worden ze opnieuw gelezen (herlees).
      for (const b of pagina) {
        const o = st.berichten.get(sleutelVan(b));
        if (o && o.ontvangersGelezen) { b.van = b.van || o.van; b.ontvangersGelezen = !st.herlees; }
      }
      const r = voegSamen([...st.berichten.values()], pagina, PAGINA);
      st.berichten = new Map(r.berichten.map((b) => [sleutelVan(b), b]));
      st.herlees = false;
      // Minder dan vijftig: de hele map is binnen, dieper lezen geeft niets.
      if (pagina.length < PAGINA) st.diep = true;
      else if (r.gat) st.diep = false;
      st.vers = true;
    });
  }

  // De andere sorteringen brengen oudere berichten. Alleen erbij, niets eruit:
  // wat weg is, haalt laadNieuwste of een eigen actie (archiveren, ...) weg.
  function laadOuder(map) {
    const st = mapStaat(map);
    return inRij(st, async () => {
      if (!st.diep) {
        const rest = SORTERINGEN.slice(1);
        st.stap = 0; st.stappen = rest.length;
        for (const [f, r] of rest) {
          for (const b of await koppen(map, f, r, true)) {
            const k = sleutelVan(b);
            const o = st.berichten.get(k);
            st.berichten.set(k, o && o.ontvangersGelezen ? { ...b, van: o.van || b.van, ontvangersGelezen: true } : b);
          }
          st.stap++;
          vernieuw();
        }
        st.diep = true;
      }
      if (map.type === "draft" || map.type === "scheduled") await conceptOntvangers(st);
    });
  }

  async function laadAlles(map) {
    staat.laden = (staat.laden || 0) + 1;
    zetStatus();
    try {
      const alle = [map, ...contextVan(map)];
      for (const m of alle) await laadNieuwste(m);
      for (const m of alle) await laadOuder(m);
    } finally {
      staat.laden--;
      if (!staat.laden) herkies();
      zetStatus();
    }
  }

  // Verversen: van elke map opnieuw de nieuwste vijftig. `ouder`: mappen
  // waar een ouder bericht naartoe kan zijn gegaan (verplaatsen, archiveren);
  // die worden op de achtergrond ook opnieuw diep doorlopen.
  function ververs({ ouder = [] } = {}) {
    for (const st of staat.perMap.values()) st.vers = false;
    for (const m of ouder) mapStaat(m).diep = false;
    // Een concept of gepland bericht kan intussen andere ontvangers hebben.
    for (const k of [...inhoudCache.keys()]) if (/^(draft|scheduled)/.test(k)) inhoudCache.delete(k);
    for (const m of [CONCEPTEN, ingeplandeMap()]) mapStaat(m).herlees = true;
    laadAlles(staat.map);
  }

  // Alles opnieuw, zoals in een nieuw tabblad (Shift+klik op Vernieuwen).
  function allesOpnieuw() {
    vergeet();
    staat.perMap.clear();
    inhoudCache.clear();
    staat.gekozen = null;
    toonMap(staat.map);
  }

  // Berichten die Krijtje zelf wegzette (verplaatst, gearchiveerd,
  // verwijderd), meteen uit hun map halen: niet wachten op het verversen.
  function haalWeg(berichten) {
    for (const b of berichten) staat.perMap.get(b.map)?.berichten.delete(sleutelVan(b));
  }

  function toonMap(map) {
    if (!map) return;
    const anders = !staat.map || mapSleutel(staat.map) !== mapSleutel(map);
    staat.map = map;
    $(".sd-maptitel").textContent = map.naam;
    if (anders) { staat.gekozen = null; staat.zoek = ""; $(".sd-zoek").value = ""; tekenGesprek(); }
    vernieuw();
    laadAlles(map);
  }

  // ---------- bediening ----------

  function zetAan(aan) {
    staat.aan = aan;
    vak.checked = aan;
    document.documentElement.classList.toggle("sd-aan", aan);
    try { localStorage.setItem("sd-aan", aan ? "1" : "0"); } catch (_) { /* leeg */ }
    if (aan) {
      pasHoogte();
      zetBreedte(lijstBreedte);
      toonMap(gekozenMap());
    } else {
      // Smartschool rekent zijn kolommen opnieuw uit bij een resize.
      window.dispatchEvent(new Event("resize"));
    }
  }

  vak.addEventListener("change", () => zetAan(vak.checked));
  // Het paneel van Opstellen ging dicht: er kan een concept bij of af zijn, of
  // een bericht in Verzonden.
  document.addEventListener("krijtje:opsteller-dicht", () => {
    if (!staat.aan) return;
    ververs();
  });
  // Vernieuwen haalt het nieuwste op; met Shift alles opnieuw, zoals in een
  // nieuw tabblad.
  $(".sd-ververs").title = "Opnieuw ophalen (Shift+klik: alles opnieuw inlezen)";
  $(".sd-ververs").addEventListener("click", (e) => {
    staat.netGelezen.clear();
    if (e.shiftKey) allesOpnieuw(); else ververs();
  });
  $(".sd-zoek").addEventListener("input", (e) => { staat.zoek = e.target.value; tekenLijst(); herteken(); });
  // Het bijlagenoverzicht volgt de lijst: wie filtert, ziet de bijlagen mee veranderen.
  function herteken() { if (staat.gekozen === BIJLAGEN) tekenGesprek(); }
  if (!metTeBeantwoorden) $(".sd-filter option[value=voorstel]")?.remove();
  for (const [cls, sleutel] of [[".sd-sorteer", "sorteer"], [".sd-filter", "filter"]]) {
    const s = $(cls);
    s.value = staat[sleutel];
    if (s.value !== staat[sleutel]) { s.selectedIndex = 0; staat[sleutel] = s.value; }
    s.addEventListener("change", () => {
      staat[sleutel] = s.value;
      try { localStorage.setItem("sd-" + sleutel, s.value); } catch (_) { /* leeg */ }
      tekenLijst();
      herteken();
    });
  }
  $(".sd-allesgelezen").addEventListener("click", allesGelezen);
  beheerKnop.addEventListener("click", mappenBeheer);
  if (sessionStorage.getItem("sd-mappen-open")) { sessionStorage.removeItem("sd-mappen-open"); setTimeout(mappenBeheer, 400); }
  $(".sd-bijlagenknop").addEventListener("click", toonBijlagen);

  // Een map aanklikken laat Smartschool gewoon zijn werk doen (de map wordt
  // vet, de tellers kloppen, en zijn eigen lijst staat klaar als je de
  // schakelaar weer uitzet). Wij luisteren mee en tonen dezelfde map als
  // gesprekken.
  mappenEl.addEventListener("mousedown", (e) => {
    if (!staat.aan || schakel.contains(e.target)) return;
    const m = mapVan(e.target);
    if (m) toonMap(m);
  }, true);
  mappenEl.addEventListener("keydown", (e) => {
    if (!staat.aan || e.key !== "Enter") return;
    const m = mapVan(e.target);
    if (m) toonMap(m);
  }, true);

  lijstEl.addEventListener("click", (e) => {
    const rij = e.target.closest(".sd-draad");
    if (rij) kies(rij.dataset.id);
  });
  lijstEl.addEventListener("keydown", (e) => {
    const rij = e.target.closest(".sd-draad");
    if (!rij) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); kies(rij.dataset.id); }
    if (e.key === "ArrowDown" && rij.nextElementSibling) { e.preventDefault(); rij.nextElementSibling.focus(); }
    if (e.key === "ArrowUp" && rij.previousElementSibling) { e.preventDefault(); rij.previousElementSibling.focus(); }
  });

  let stand = "0";
  try { stand = localStorage.getItem("sd-aan") || "0"; } catch (_) { /* leeg */ }
  // Smartschool kiest bij het laden zelf een map; wacht tot dat gebeurd is.
  if (stand === "1") setTimeout(() => zetAan(true), 300);
})();
