// Krijtje, Reserveren: het scherm "Nieuwe reservering" van Smartschool,
// gedraaid. De items staan in de kolommen, de lesuren in de rijen, en de
// dagen staan onder elkaar: verder scrollen is verder in de tijd.
//
// Lezen gaat met dezelfde aanroepen als de module zelf (loadcalendar,
// createnew, showitemdayusage, loadreservationlist). Geschreven wordt er
// alleen na een klik: op Reserveer, Verplaats, Annuleer reservering, Verstuur of
// een ster. De klassen bij de lesuren komen uit je Planner, alleen gelezen.
(async () => {
  const vraag = new URLSearchParams(location.search);
  const bestand = vraag.get("file");
  if (vraag.get("module") !== "Reservation" || (bestand && bestand !== "index")) return;
  if (!(await KrijtjeAan("reserveren"))) return;
  const L = globalThis.KrijtjeReserveren;
  const thuis = document.getElementById("smscMain");
  if (!L || !thuis || document.getElementById("kr-res")) return;
  globalThis.KrijtjeNieuw?.("reserveren");

  // ---------- hulp ----------
  const el = (tag, eig = {}, ...kind) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(eig)) {
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k in e) e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...kind);
    return e;
  };
  const wacht = (ms) => new Promise((k) => setTimeout(k, ms));
  const DAGEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
  const MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
  const datum = (iso) => { const [j, m, d] = iso.split("-").map(Number); return new Date(j, m - 1, d); };
  const lang = (iso) => {
    const x = datum(iso), jaar = x.getFullYear();
    return `${DAGEN[x.getDay()]} ${x.getDate()} ${MAANDEN[x.getMonth()]}${jaar === new Date().getFullYear() ? "" : " " + jaar}`;
  };
  const nu = () => ({ iso: L.iso(new Date()), tijd: new Date().toTimeString().slice(0, 8) });
  const unix = (x) => Math.floor(x.getTime() / 1000);
  const platteTekst = (html) => new DOMParser().parseFromString(String(html || "").replace(/<br\s*\/?>/gi, "\n"), "text/html").body.textContent.trim();

  async function commando(actie, params) {
    const r = await fetch("/?module=Reservation&file=dispatcher&function=dispatcher", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
      body: new URLSearchParams({ command: L.opdracht(actie, params) }),
    });
    const tekst = await r.text();
    if (!r.ok) throw new Error(`Smartschool antwoordt niet (HTTP ${r.status}). Herlaad de pagina.`);
    const xml = new DOMParser().parseFromString(tekst, "application/xml");
    const acties = [...xml.querySelectorAll("action")].map((a) => {
      const inhoud = (a.querySelector("data") || { textContent: "" }).textContent.trim();
      let data = inhoud;
      try { data = JSON.parse(inhoud); } catch (_) { /* gewone tekst */ }
      return { naam: (a.querySelector("command") || { textContent: "" }).textContent.trim(), data };
    });
    if (!acties.length) throw new Error("Smartschool gaf een onverwacht antwoord. Herlaad de pagina.");
    return acties;
  }
  async function lees(actie, klaar, params) {
    const a = (await commando(actie, params)).find((x) => x.naam === klaar);
    if (!a || !a.data || typeof a.data !== "object") throw new Error("Smartschool gaf een onverwacht antwoord. Herlaad de pagina.");
    return a.data;
  }

  // ---------- toestand ----------
  const dagen = [];            // { d, tbody } in volgorde op het scherm
  const gekozen = new Map();   // "iso|blok" -> { iso, item, uur, blok, rest }
  const gebruik = new Map();   // "iso|ding" -> belofte van showitemdayusage
  const aantallen = new Map(); // ding -> hoeveel stuks
  let cats = [], volgende = null, bezig = null, ronde = 0, bewaart = false;
  const standaard = { reserverenDicht: [], reserverenVooraan: true };
  const opslag = await new Promise((k) => {
    try { chrome.storage.local.get(standaard, k); } catch (_) { k(standaard); }
  });
  const onthoud = (x) => { try { chrome.storage.local.set(x); } catch (_) { /* geen opslag */ } };
  const dicht = new Set(opslag.reserverenDicht);
  let favorieten = new Set(); // "ssID_itemID", uit Mijn favorieten van Smartschool
  let vooraan = opslag.reserverenVooraan;
  // Verplicht deze school een toelichting? Dat staat in een script in de pagina.
  const moetToelichting = [...document.scripts].some((s) => /FORCEDESCRIPTION\s*=\s*['"]?(true|1)\b/.test(s.src ? "" : s.textContent));
  // Wie ben je? Nodig voor je eigen Planner; het staat in een script in de pagina.
  const gebruiker = [...document.scripts].map((s) => /userIdentifier(?:\\u0022|")\s*(?:\\u003A|:)\s*(?:\\u0022|")(\d+_\d+_\d+)/i.exec(s.src ? "" : s.textContent)).filter(Boolean).map((m) => m[1])[0];
  const ding = (i) => `${i.ssID}_${i.itemID}`;
  const kort = (iso) => `${datum(iso).getDate()} ${MAANDEN[datum(iso).getMonth()]}`;
  // De uitleg bij een item ("Sleutels bij de portier"), als die iets toevoegt.
  const info = (i) => { const t = platteTekst(i.description); return t.toLowerCase() === i.name.toLowerCase() ? "" : t; };
  const uurnaam = (u) => u.detdesc || u.title;

  // ---------- het venster ----------
  const kies = el("input", { type: "date", "aria-label": "Ga naar een datum", onchange: () => kies.value && begin(datum(kies.value)) });
  const tabel = el("table"), kop = el("thead");
  const voet = el("div", { className: "kr-res-laad" });
  const rol = el("div", { className: "kr-res-rol" }, tabel, voet);
  const balk = el("div", { className: "kr-res-balk", hidden: true });
  const tip = el("div", { className: "kr-res-tip", hidden: true });
  const melding = el("div", { className: "kr-res-melding", hidden: true, role: "status" });
  const dialoog = el("dialog", { className: "kr-res-dialoog" });
  // De werkbalk links, met de iconen van Smartschool. De adressen staan hier en
  // niet in het stijlblad: daar wijst /smsc/ naar de extensie.
  const icoonUrl = (n) => `url("/smsc/svg/${n}/${n}_24x24.svg")`;
  const werkknop = (n, titel, doe) => {
    const b = el("button", { className: "kr-werk", title: titel, ariaLabel: titel, onclick: doe });
    b.style.backgroundImage = icoonUrl(n);
    return b;
  };
  const favknop = werkknop("star_green", "Favorieten vooraan", () => {
    vooraan = !vooraan;
    onthoud({ reserverenVooraan: vooraan });
    tekenAlles();
  });
  const schijf = werkknop("disk_blue_flat", "Reservering opslaan", () => bewaar());
  const legende = el("span", { className: "kr-res-leg" });
  for (const [k, t] of [["vrij", "vrij"], ["gekozen", "gekozen"], ["mijn", "van jou"], ["ander", "bezet"]]) {
    legende.append(el("i", { className: "kr-" + k }), t);
  }
  const venster = el("div", { id: "kr-res" },
    el("div", { className: "kr-res-werk" },
      schijf,
      el("hr"), werkknop("refresh", "Vernieuwen", () => begin(dagBovenaan())), favknop),
    el("div", { className: "kr-res-kader" + (gebruiker ? " kr-lessen" : "") },
      el("h1", {}, "Nieuwe reservering"),
      el("div", { className: "kr-res-kop" },
        el("button", { className: "kr-kn", onclick: () => begin(new Date()) }, "Vandaag"),
        el("label", {}, "Ga naar ", kies), legende),
      rol, balk),
    tip, melding, dialoog);
  // De schakelaar, linksboven op de pagina: in elke module van Krijtje op
  // dezelfde plek. Hij staat in beide weergaven, ook in die van Smartschool.
  const vak = el("input", { type: "checkbox", className: "kr-schakel__vak", onchange: () => toon(vak.checked) });
  vak.setAttribute("role", "switch");
  const ico = el("span", { className: "kr-schakel__ico" });
  ico.style.backgroundImage = icoonUrl("calendar");
  const schakel = el("div", { id: "kr-res-schakel", title: "Reserveren in één tabel (Krijtje)" },
    el("label", { className: "kr-schakel__label" }, vak, ico,
      el("span", { className: "kr-schakel__tekst" }, "Reserveren"),
      el("span", { className: "kr-schakel__baan" }, el("span", { className: "kr-schakel__duim" }))));
  thuis.prepend(schakel);
  thuis.append(venster);

  function plaats() {
    venster.style.top = `${Math.max(0, Math.round(schakel.getBoundingClientRect().bottom + scrollY))}px`;
  }
  function toon(aan) {
    document.documentElement.classList.toggle("kr-res-aan", aan);
    vak.checked = aan;
    try { sessionStorage.setItem("kr-res", aan ? "1" : "0"); } catch (_) { /* geen opslag */ }
    // In de gewone weergave kan er iets gereserveerd zijn: daarna altijd opnieuw ophalen.
    if (aan) { plaats(); begin(dagen.length ? dagBovenaan() : new Date()); }
  }
  addEventListener("resize", () => { plaats(); meet(); vul(); });

  function dagBovenaan() {
    const rand = rol.getBoundingClientRect().top + kop.offsetHeight + 4;
    const x = dagen.find((y) => y.tbody.getBoundingClientRect().bottom > rand) || dagen[0];
    return x ? datum(x.d.iso) : new Date();
  }

  // ---------- dagen laden ----------
  function begin(dag) {
    ronde++;
    dagen.length = 0; gebruik.clear(); gekozen.clear(); lessen.clear(); vrijOp = null;
    tabel.replaceChildren(kop);
    rol.scrollTop = 0;
    const vandaag = datum(nu().iso);
    volgende = new Date(dag.getFullYear(), dag.getMonth(), dag.getDate());
    if (volgende < vandaag) volgende = vandaag;
    kies.min = nu().iso;
    kies.value = L.iso(volgende);
    haalFavorieten();
    voet.replaceChildren("Laden...");
    bezig = null;
    tekenBalk();
    vul();
  }

  // Dagen bijladen tot er ruim een scherm onder de rand klaar staat.
  function vul() {
    if (bezig || !volgende || !document.documentElement.classList.contains("kr-res-aan")) return;
    const mijnRonde = ronde;
    const nogNodig = () => mijnRonde === ronde && rol.scrollHeight - rol.scrollTop - rol.clientHeight < 900;
    const werk = (async () => {
      try {
        while (nogNodig()) {
          const start = unix(volgende);
          const kal = await lees("loadcalendar", "loadcalendardone", { currCalTime: start, currDay: start });
          const tijden = L.lijst(kal.weekdays).map(Number).filter((t) => t >= start);
          if (mijnRonde !== ronde) return;
          if (!tijden.length) { volgende = null; voet.textContent = ""; return; }
          for (const t of tijden) {
            if (!nogNodig()) return;
            const d = L.dag(await lees("createnew", "createnewdone", { date: t, mode: "new" }));
            if (mijnRonde !== ronde) return;
            const x = datum(d.iso);
            volgende = new Date(x.getFullYear(), x.getMonth(), x.getDate() + 1);
            if (!dagen.some((y) => y.d.iso === d.iso)) voegToe(d);
            if (!indeling().length) { volgende = null; voet.textContent = "Er is niets dat je kan reserveren."; return; }
          }
        }
      } catch (fout) {
        if (mijnRonde !== ronde) return;
        voet.replaceChildren(fout.message + " ", el("button", { className: "kr-kn", onclick: () => { voet.textContent = "Laden..."; vul(); } }, "Opnieuw proberen"));
      }
    })().finally(() => { if (bezig === werk) bezig = null; });
    bezig = werk;
  }
  rol.addEventListener("scroll", () => { verbergTip(); planNamen(); if (!voet.querySelector("button")) vul(); }, { passive: true });

  function voegToe(d) {
    if (!dagen.length) { cats = L.lijst(d.data.items); defect = new Set(Object.keys(d.data.brokenblocks || {})); tekenKop(); }
    const x = { d, tbody: el("tbody") };
    dagen.push(x);
    tabel.append(x.tbody);
    tekenDag(x);
  }
  async function herlaadDag(iso) {
    const x = dagen.find((y) => y.d.iso === iso);
    if (!x) return null;
    for (const k of [...gebruik.keys()]) if (k.startsWith(iso + "|")) gebruik.delete(k);
    x.d = L.dag(await lees("createnew", "createnewdone", { date: x.d.unix, mode: "new" }));
    return x;
  }

  // ---------- tekenen ----------
  const indeling = () => L.indeling(cats, favorieten, vooraan);
  let defect = new Set(); // dingen die stuk zijn: ook hun kop is vaag
  let koppen = new Map(); // ding -> kolomkop
  const gat = (n, eig = {}) => (n ? [el("td", { className: "kr-gat", ...eig })] : []);
  function tekenKop() {
    favknop.style.backgroundImage = icoonUrl(vooraan ? "star_green" : "star_green_outline");
    favknop.setAttribute("aria-pressed", String(vooraan));
    koppen = new Map();
    const rij1 = el("tr", {}, el("th", { className: "kr-hoek", rowSpan: 2 }));
    const rij2 = el("tr"), maten = el("colgroup", {}, el("col", { className: "kr-kol-uur" }));
    indeling().forEach((c, g) => {
      const toe = dicht.has(c.sleutel);
      if (g) maten.append(el("col", { className: "kr-kol-gat" }));
      rij1.append(...gat(g, { rowSpan: 2 }), el("th", { className: "kr-cat", colSpan: toe ? 1 : c.items.length },
        el("button", { onclick: () => klap(c.sleutel), ariaExpanded: String(!toe), title: `${c.naam}\nKlik om ${toe ? "open" : "dicht"} te klappen` }, el("i", {}, toe ? "▶" : "▼"), c.naam)));
      if (toe) { rij2.append(el("th", { className: "kr-item kr-links kr-rechts" })); maten.append(el("col")); return; }
      c.items.forEach((item, n) => {
        const th = el("th", { className: "kr-item", title: [item.name, info(item)].filter(Boolean).join("\n") },
          ster(item), el("span", { className: "kr-naam" }, item.name), el("span", { className: `smsc-svg--16 smsc-svg--${L.icoon(item.icon)}--16` }));
        th.classList.toggle("kr-defect", defect.has(ding(item)));
        th.classList.toggle("kr-links", n === 0);
        th.classList.toggle("kr-rechts", n === c.items.length - 1);
        koppen.set(ding(item), th);
        rij2.append(th);
        maten.append(el("col"));
      });
    });
    kop.replaceChildren(rij1, rij2);
    tabel.querySelectorAll("colgroup").forEach((x) => x.remove());
    tabel.prepend(maten);
    const gaten = maten.querySelectorAll(".kr-kol-gat").length;
    tabel.style.minWidth = `${(gebruiker ? 140 : 98) + gaten * 10 + (maten.children.length - gaten - 1) * 39}px`;
    requestAnimationFrame(meet);
    tekenVrij();
  }
  function meet() {
    venster.style.setProperty("--kr-kop", kop.offsetHeight + "px");
    venster.style.setProperty("--kr-breed", tabel.offsetWidth + "px");
  }

  // ---------- favorieten: die van Smartschool zelf ----------
  async function haalFavorieten() {
    try {
      const f = await lees("determinefiltereditems", "runfilters", { date: unix(datum(nu().iso)), groupID: 0, filters: JSON.stringify({ favs: "favs" }) });
      const nieuw = new Set(L.lijst(f.itemKeys));
      if ([...nieuw].join() === [...favorieten].join()) return;
      favorieten = nieuw;
      if (dagen.length) tekenAlles();
    } catch (_) { /* dan zonder favorieten */ }
  }
  let sterBezig = false;
  async function zetFavoriet(item, aan) {
    if (sterBezig) return;
    sterBezig = true;
    try {
      const doc = new DOMParser().parseFromString((await lees("openfavoriteswindow", "openfavswindow", {})).html, "text/html");
      const keuze = doc.querySelector("input.favospreference[checked]");
      if (!keuze || keuze.value !== "3") throw new Error("Smartschool kiest je favorieten nu automatisch. Zet dat eerst op \"Ik bepaal zelf\" in de gewone weergave, bij Favorieten beheren.");
      const vakjes = [...doc.querySelectorAll("input.favitemcheckbox")].map((x) => {
        const id = x.getAttribute("infoattr"), ouder = x.closest("[catid]");
        return { id, aan: x.hasAttribute("checked"), groep: ouder ? ouder.getAttribute("catid") : id.replace(/^cat_/, "") };
      });
      const lijst = L.favorietenlijst(vakjes, `item_${ding(item)}`, aan);
      if (lijst === null) throw new Error("Dit item staat niet in je favorietenlijst van Smartschool.");
      const aantal = doc.querySelector("#nrtimesfavorites");
      await commando("savefavoriteswindow", { favorited: lijst, favospreference: "3", nrtimesfavorites: aantal ? aantal.getAttribute("value") || "" : "" });
      await haalFavorieten();
    } catch (f) { meld(f.message, true); }
    sterBezig = false;
  }
  function ster(item) {
    const is = favorieten.has(ding(item));
    const b = el("button", { className: "kr-ster", ariaPressed: String(is), ariaLabel: `${item.name} als favoriet`, title: is ? "Geen favoriet meer" : "Maak favoriet", onclick: () => zetFavoriet(item, !is) });
    b.style.backgroundImage = icoonUrl(is ? "star_green" : "star_green_outline");
    return b;
  }
  function klap(s) {
    if (!dicht.delete(s)) dicht.add(s);
    onthoud({ reserverenDicht: [...dicht] });
    tekenAlles();
  }
  function tekenAlles() {
    verbergTip();
    tekenKop();
    dagen.forEach(tekenDag);
    vul();
  }
  function tekenDag(x) {
    const { d, tbody } = x, groep = indeling(), tijd = nu(), vandaag = d.iso === tijd.iso;
    const breed = groep.reduce((n, c, g) => n + (g ? 1 : 0) + (dicht.has(c.sleutel) ? 1 : c.items.length), 1);
    const rijen = [el("tr", { className: "kr-dag" }, el("th", { colSpan: breed }, el("span", {}, lang(d.iso) + (vandaag ? " (vandaag)" : ""))))];
    const heleDag = new Set(); // items die de hele dag niet kunnen: één vak met de reden
    const heeftMijn = (item) => d.uren.some((u) => d.mijn.has(`${ding(item)}_${u.hourID}`));
    x.labels = [];
    d.uren.forEach((uur, r) => {
      const eerste = r === 0, laatste = r === d.uren.length - 1;
      const label = el("th", { className: "kr-uur" + (eerste ? " kr-boven" : "") + (laatste ? " kr-onder" : ""), title: `${uur.startHour.slice(0, 5)} tot ${uur.endHour.slice(0, 5)}\nKlik om te zien wat dan vrij is` },
        el("button", { className: "kr-uurknop", onclick: () => kiesVrij(x, uur) }, el("span", {}, uurnaam(uur)), el("span", { className: "kr-les" })));
      x.labels.push({ th: label, uur });
      const rij = el("tr", {}, label);
      const oud = vandaag && L.voorbij(d, uur, tijd);
      // De rode lijn van Smartschool: hier zijn we nu.
      if (vandaag && !oud && (eerste || L.voorbij(d, d.uren[r - 1], tijd)) && tijd.tijd >= d.uren[0].startHour) {
        const sec = (t) => t.split(":").reduce((n, v) => n * 60 + +v, 0);
        const deel = Math.max(0, (sec(tijd.tijd) - sec(uur.startHour)) / (sec(uur.endHour) - sec(uur.startHour)));
        const klok = el("div", { className: "kr-klok" }, el("b", {}, tijd.tijd.slice(0, 5)));
        klok.style.top = `${Math.round(deel * 100)}%`;
        label.append(klok);
        label.classList.add("kr-nu");
      }
      groep.forEach((c, g) => {
        rij.append(...gat(g));
        if (dicht.has(c.sleutel)) { rij.append(el("td", { className: "kr-toe" })); return; }
        c.items.forEach((item, n) => {
          if (heleDag.has(ding(item))) return;
          const hoeken = (td, boven, onder) => {
            if (n === 0) td.classList.add("kr-links");
            if (n === c.items.length - 1) td.classList.add("kr-rechts");
            if (boven) td.classList.add("kr-boven");
            if (onder) td.classList.add("kr-onder");
          };
          const eersteDag = L.vanaf(d, item);
          const reden = eersteDag ? `Te reserveren vanaf ${kort(eersteDag)}` : L.gesloten(d, item);
          if (reden && !heeftMijn(item)) {
            heleDag.add(ding(item));
            const td = el("td", { className: "kr-dicht", rowSpan: d.uren.length }, el("span", {}, reden));
            td.krCel = { x, item, uur: null, soort: "dicht", blok: ding(item), reden };
            hoeken(td, true, true);
            rij.append(td);
            return;
          }
          const t = L.toestand(d, item, uur, tijd);
          const td = el("td", { className: "kr-" + t.soort });
          // Een getal alleen als het iets zegt: er zijn er al een paar weg.
          if (t.rest && t.rest < +item.classcapacity) td.textContent = t.rest;
          if (t.soort === "blok") td.textContent = "School";
          if (oud) td.classList.add("kr-oud");
          if (t.soort === "vrij" && gekozen.has(`${d.iso}|${t.blok}`)) td.classList.add("kr-gekozen");
          td.krCel = { x, item, uur, ...t };
          hoeken(td, eerste, laatste);
          rij.append(td);
        });
      });
      rijen.push(rij);
    });
    tbody.replaceChildren(...rijen);
    tekenVrij();
    toonLessen(x);
    planNamen();
  }

  // ---------- je eigen lessen, uit de Planner ----------
  const lessen = new Map(); // maandag -> belofte van de lessen van die week
  function lesweek(iso) {
    const x = datum(iso);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    const van = L.iso(x);
    x.setDate(x.getDate() + 6);
    if (!lessen.has(van)) {
      lessen.set(van, fetch(`/planner/api/v1/planned-elements/user/${gebruiker}?from=${van}&to=${L.iso(x)}`, { credentials: "same-origin", headers: { Accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : [])).catch(() => []));
    }
    return lessen.get(van);
  }
  async function toonLessen(x) {
    if (!gebruiker) return;
    const alle = await lesweek(x.d.iso);
    for (const { th, uur } of x.labels) {
      const k = L.klassen(alle, x.d.iso, uur), vak = th.querySelector(".kr-les");
      vak.textContent = k.join("+");
      vak.title = k.length ? `Je geeft dan les aan ${L.opsomming(k)}` : "";
    }
  }

  // ---------- wat is er vrij op dit uur? ----------
  let vrijOp = null; // { iso, uren: Set van hourID }: meer uren = vrij op al die uren
  function kiesVrij(x, uur) {
    const id = String(uur.hourID);
    if (!vrijOp || vrijOp.iso !== x.d.iso) vrijOp = { iso: x.d.iso, uren: new Set() };
    if (!vrijOp.uren.delete(id)) vrijOp.uren.add(id);
    if (!vrijOp.uren.size) vrijOp = null;
    tekenVrij();
  }
  function tekenVrij() {
    for (const e of tabel.querySelectorAll(".kr-mat, .kr-op")) e.classList.remove("kr-mat", "kr-op");
    const x = vrijOp && dagen.find((y) => y.d.iso === vrijOp.iso);
    if (!x) return;
    for (const { th, uur } of x.labels || []) th.classList.toggle("kr-op", vrijOp.uren.has(String(uur.hourID)));
    const cellen = [...x.tbody.querySelectorAll("td")].filter((t) => t.krCel);
    const weg = new Set(cellen.map((t) => t.krCel)
      .filter((c) => (!c.uur || vrijOp.uren.has(String(c.uur.hourID))) && c.soort !== "vrij" && c.soort !== "mijn").map((c) => ding(c.item)));
    for (const t of cellen) t.classList.toggle("kr-mat", weg.has(ding(t.krCel.item)));
    for (const [s, th] of koppen) th.classList.toggle("kr-mat", weg.has(s));
  }

  // In een bezet vak staan de initialen van wie er zit. Smartschool geeft die
  // per item en per dag, dus haal ze alleen op voor de dagen die in beeld zijn.
  let namenTijd = null, namenBezig = false;
  function planNamen() {
    clearTimeout(namenTijd);
    namenTijd = setTimeout(vulNamen, 250);
  }
  function volgendVak() {
    const r = rol.getBoundingClientRect();
    for (const { tbody } of dagen) {
      const b = tbody.getBoundingClientRect();
      if (b.bottom < r.top || b.top > r.bottom) continue;
      const td = tbody.querySelector("td.kr-ander:not([data-wie])");
      if (td) return td;
    }
    return null;
  }
  async function vulNamen() {
    if (namenBezig) return;
    namenBezig = true;
    for (let td = volgendVak(); td && document.documentElement.classList.contains("kr-res-aan"); td = volgendVak()) {
      const c = td.krCel;
      let uren = {};
      try { uren = (await wie(c.x, c.item)).hoursInfo || {}; } catch (_) { /* dan zonder naam */ }
      for (const y of c.x.tbody.querySelectorAll("td.kr-ander")) {
        if (ding(y.krCel.item) !== ding(c.item)) continue;
        const wiens = L.lijst(uren[y.krCel.uur.hourID]);
        y.dataset.wie = wiens.length;
        y.textContent = wiens.length === 1 ? L.initialen(L.naam(wiens[0].by)) : "";
      }
    }
    namenBezig = false;
  }

  // ---------- kiezen: klikken of slepen ----------
  let verf = null;
  const cel = (e) => { const td = e.target && e.target.closest && e.target.closest("#kr-res td"); return td && td.krCel ? td : null; };
  function zet(td, aan) {
    const c = td.krCel, d = c.x.d, s = `${d.iso}|${c.blok}`;
    if (c.soort !== "vrij" || aan === gekozen.has(s)) return;
    if (aan) {
      const max = L.grens(d, c.item);
      if (max) {
        const vanMij = d.uren.filter((u) => d.mijn.has(`${ding(c.item)}_${u.hourID}`)).length;
        const al = [...gekozen.values()].filter((g) => g.iso === d.iso && ding(g.item) === ding(c.item)).length;
        if (vanMij + al >= max) { verf = null; meld(`${c.item.name}: hoogstens ${max} ${max === 1 ? "uur" : "uren"} per dag.`); return; }
      }
      gekozen.set(s, { iso: d.iso, unix: d.unix, item: c.item, uur: c.uur, blok: c.blok, rest: c.rest });
    } else gekozen.delete(s);
    td.classList.toggle("kr-gekozen", aan);
    tekenBalk();
  }
  rol.addEventListener("pointerdown", (e) => {
    const td = cel(e);
    if (!td || e.button || bewaart || e.pointerType !== "mouse") return;
    if (td.krCel.soort === "mijn") { e.preventDefault(); pak = td; return; }
    if (td.krCel.soort !== "vrij") return;
    e.preventDefault();
    verf = !td.classList.contains("kr-gekozen");
    zet(td, verf);
  });
  // Een groen vak vastpakken en elders loslaten = verplaatsen.
  let pak = null, doelvak = null;
  function wijsDoel(td) {
    if (doelvak) doelvak.classList.remove("kr-doel");
    doelvak = pak && td && td !== pak && td.krCel.soort === "vrij" ? td : null;
    if (doelvak) doelvak.classList.add("kr-doel");
    venster.classList.toggle("kr-sleept", !!pak && !!td && td !== pak);
  }
  addEventListener("pointerup", (e) => {
    verf = null;
    const van = pak, td = van && cel(e);
    pak = null;
    wijsDoel(null);
    if (van && td && td !== van) verplaats(van.krCel, td.krCel);
  });
  addEventListener("pointercancel", () => { verf = pak = null; wijsDoel(null); });
  rol.addEventListener("click", (e) => {
    const td = cel(e);
    if (!td || bewaart) return;
    if (td.krCel.soort === "mijn") annuleer(td.krCel);
    else if (td.krCel.soort === "ander") bezetDoor(td.krCel);
    else if (e.pointerType !== "mouse") zet(td, !td.classList.contains("kr-gekozen"));
  });

  // ---------- wie zit er? ----------
  let tipBeurt = 0, hier = null;
  function verbergTip() {
    tipBeurt++;
    tip.hidden = true;
    if (hier) hier.classList.remove("kr-hier");
    hier = null;
  }
  function wie(x, item) {
    const s = `${x.d.iso}|${ding(item)}`;
    if (!gebruik.has(s)) {
      const p = lees("showitemdayusage", "showitemdayusagedone", { date: x.d.iso, itemID: item.itemID, itemssID: item.ssID });
      p.catch(() => gebruik.delete(s));
      gebruik.set(s, p);
    }
    return gebruik.get(s);
  }
  function plaatsTip(td) {
    const r = td.getBoundingClientRect(), w = venster.getBoundingClientRect();
    tip.hidden = false;
    tip.style.left = Math.max(4, Math.min(r.left - w.left, w.width - tip.offsetWidth - 8)) + "px";
    const onder = r.bottom - w.top + 6;
    tip.style.top = (onder + tip.offsetHeight > w.height ? r.top - w.top - tip.offsetHeight - 6 : onder) + "px";
  }
  rol.addEventListener("pointerover", async (e) => {
    const td = cel(e);
    verbergTip();
    if (pak && !(e.buttons & 1)) pak = null; // buiten het venster losgelaten
    wijsDoel(td);
    if (!td || e.pointerType === "touch") return;
    if (verf !== null && (e.buttons & 1)) zet(td, verf);
    const c = td.krCel, beurt = tipBeurt;
    hier = koppen.get(ding(c.item));
    if (hier) hier.classList.add("kr-hier");
    tip.replaceChildren(el("b", {}, c.item.name), lang(c.x.d.iso) + (c.uur ? `, ${uurnaam(c.uur)}` : ""));
    if (c.reden) tip.append(el("div", {}, c.reden));
    const uitleg = info(c.item);
    if (uitleg) tip.append(el("div", { className: "kr-noot" }, uitleg));
    if (c.rest && +c.item.classcapacity > 1) tip.append(el("div", {}, `Nog ${c.rest} van ${c.item.classcapacity} vrij`));
    plaatsTip(td);
    if (pak || (c.soort !== "ander" && c.soort !== "mijn")) return;
    await wacht(200);
    if (beurt !== tipBeurt) return;
    try {
      const u = await wie(c.x, c.item);
      if (beurt !== tipBeurt) return;
      for (const g of L.lijst((u.hoursInfo || {})[c.uur.hourID])) {
        tip.append(el("div", {}, L.naam(g.by) + (g.capacity ? ` (${g.capacity})` : "")));
        const noot = platteTekst((u.groupNotesInfo || {})[g.groupID]);
        if (noot) tip.append(el("div", { className: "kr-noot" }, noot));
      }
      plaatsTip(td);
    } catch (_) { /* dan zonder naam */ }
  });
  rol.addEventListener("pointerleave", verbergTip);

  // ---------- de balk onderaan: reserveren ----------
  let meldtijd = null;
  function meld(tekst, blijf) {
    melding.textContent = tekst;
    melding.hidden = false;
    clearTimeout(meldtijd);
    meldtijd = setTimeout(() => { melding.hidden = true; }, blijf ? 12000 : 4000);
  }
  const toelichting = el("input", { type: "text", placeholder: moetToelichting ? "Toelichting (verplicht)" : "Toelichting (mag leeg)", "aria-label": "Toelichting", onkeydown: (e) => { if (e.key === "Enter") bewaar(); } });
  const weken = el("select", { "aria-label": "Herhalen" }, ...["niet herhalen", "ook volgende week", ...Array.from({ length: 11 }, (_, n) => `ook de volgende ${n + 2} weken`)]
    .map((t, n) => el("option", { value: String(n) }, t)));
  const bewaarknop = el("button", { className: "kr-kn kr-hoofd", onclick: () => bewaar() });
  const wisknop = el("button", { className: "kr-kn", onclick: () => { gekozen.clear(); dagen.forEach(tekenDag); tekenBalk(); } }, "Wis keuze");
  const aantalUren = (n) => `${n} ${n === 1 ? "uur" : "uren"}`;

  // Per dag en per item een regel: "Studio 1 dinsdag 2 maart, 5e uur en 6e uur"
  function groepen() {
    const uit = new Map();
    for (const g of gekozen.values()) {
      const s = `${g.iso}|${ding(g.item)}`;
      if (!uit.has(s)) uit.set(s, { iso: g.iso, item: g.item, g: [] });
      uit.get(s).g.push(g);
    }
    for (const x of uit.values()) x.g.sort((a, b) => a.uur.startHour.localeCompare(b.uur.startHour));
    return [...uit.values()].sort((a, b) => a.iso.localeCompare(b.iso));
  }
  function tekenBalk() {
    balk.hidden = schijf.disabled = !gekozen.size;
    if (!gekozen.size) { toelichting.value = ""; weken.value = "0"; aantallen.clear(); return; }
    const gr = groepen();
    const regels = el("div", { className: "kr-res-keuze" }, ...gr.map((x) =>
      el("span", {}, el("b", {}, x.item.name), ` ${lang(x.iso)}, ${L.opsomming(x.g.map((y) => uurnaam(y.uur)))}`)),
      // Waar ligt de sleutel? Dat hoort bij het moment dat je kiest.
      ...[...new Map(gr.map((x) => [ding(x.item), x.item])).values()].filter(info).map((i) =>
        el("span", { className: "kr-info" }, `${i.name}: ${info(i).replace(/\s*\n+\s*/g, " · ")}`)));
    // Van sommige dingen zijn er meer: vraag dan hoeveel.
    const velden = [];
    for (const [s, item] of new Map(gr.filter((x) => x.g.some((y) => y.rest)).map((x) => [ding(x.item), x.item]))) {
      const max = Math.min(...[...gekozen.values()].filter((g) => ding(g.item) === s).map((g) => g.rest || 1));
      aantallen.set(s, Math.min(aantallen.get(s) || 1, max));
      if (max > 1) velden.push(el("label", {}, `Aantal ${item.name} `, el("input", { type: "number", min: 1, max, value: aantallen.get(s),
        onchange: (e) => { const v = Math.max(1, Math.min(max, parseInt(e.target.value, 10) || 1)); e.target.value = v; aantallen.set(s, v); } })));
    }
    bewaarknop.textContent = `Reserveer ${aantalUren(gekozen.size)}`;
    balk.replaceChildren(regels, ...velden, toelichting, weken, bewaarknop, wisknop);
  }

  // Wat Smartschool antwoordt als het weigert, of "" als het lukte.
  function weigering(acties) {
    for (const a of acties) {
      const d = a.data || {};
      if (a.naam !== "savenewdone" && a.naam !== "silent") return platteTekst(d.html || d.msg || d.txt || d.title || (typeof d === "string" ? d : "")) || "Smartschool weigerde de reservering";
    }
    return "";
  }
  const leesDag = async (unixtijd) => L.dag(await lees("createnew", "createnewdone", { date: unixtijd, mode: "new" }));

  // Een venster met een vraag; geeft true als je op de knop drukt.
  function vraagt(titel, inhoud, knop, anders) {
    return new Promise((klaar) => {
      let ja = false;
      dialoog.replaceChildren(el("h2", {}, titel), ...inhoud, el("div", { className: "kr-rij" },
        el("button", { className: "kr-kn kr-hoofd", onclick: () => { ja = true; dialoog.close(); } }, knop),
        el("button", { className: "kr-kn", onclick: () => dialoog.close() }, anders)));
      dialoog.addEventListener("close", () => klaar(ja), { once: true });
      if (!dialoog.open) dialoog.showModal();
    });
  }

  // Dezelfde uren, n weken verder: wat kan er, en wat niet (en waarom)?
  async function weekVerder(taak, n) {
    const x = datum(taak.iso);
    const d = await leesDag(unix(new Date(x.getFullYear(), x.getMonth(), x.getDate() + 7 * n)));
    const uit = { iso: d.iso, unix: d.unix, deel: [], mis: [] };
    for (const g of taak.deel) {
      const uur = L.zelfdeUur(d, g.uur);
      const t = uur ? L.toestand(d, g.item, uur, nu()) : { soort: "weg" };
      const max = L.grens(d, g.item);
      const al = max ? d.uren.filter((u) => d.mijn.has(`${ding(g.item)}_${u.hourID}`)).length + uit.deel.filter((y) => ding(y.item) === ding(g.item)).length : 0;
      const eersteDag = L.vanaf(d, g.item);
      const waarom = t.soort === "mijn" ? "al van jou" : t.soort === "ander" ? "bezet" : t.soort === "weg" ? "dat lesuur bestaat dan niet"
        : eersteDag ? `pas te reserveren vanaf ${kort(eersteDag)}` : t.soort !== "vrij" ? t.reden || "kan niet"
          : t.rest && t.rest < (aantallen.get(ding(g.item)) || 1) ? `nog maar ${t.rest} vrij` : max && al >= max ? `hoogstens ${aantalUren(max)} per dag` : "";
      if (waarom) uit.mis.push(`${g.item.name}, ${uurnaam(g.uur)}: ${waarom}`);
      else uit.deel.push({ ...g, uur, blok: t.blok, rest: t.rest });
    }
    return uit;
  }

  // Alle weken nakijken, tonen, en pas bewaren wat je aangevinkt laat.
  async function herhaald(taken, aantal) {
    dialoog.replaceChildren(el("p", {}, "Nakijken wat er vrij is..."));
    dialoog.showModal();
    const extra = [];
    for (let n = 1; n <= aantal; n++) for (const t of taken) extra.push(await weekVerder(t, n));
    extra.sort((a, b) => a.iso.localeCompare(b.iso));
    const rijen = extra.map((x) => {
      x.vak = el("input", { type: "checkbox", checked: x.deel.length > 0 && !L.vakantie(x.iso), disabled: !x.deel.length });
      return el("label", { className: "kr-week" }, x.vak, el("span", {}, el("b", {}, lang(x.iso) + (L.vakantie(x.iso) ? ` (${L.vakantie(x.iso)})` : "")),
        ...x.mis.map((m) => el("small", {}, m)),
        ...(x.mis.length && x.deel.length ? [el("small", {}, `Wel vrij: ${L.opsomming(x.deel.map((g) => uurnaam(g.uur)))}`)] : [])));
    });
    const ja = await vraagt("Wekelijks herhalen", [
      el("p", {}, "Naast wat je gekozen hebt ook op deze dagen. Vakanties staan al uit; vink zelf aan of uit wat je wil."),
      el("div", { className: "kr-weken" }, ...rijen)], "Reserveer alles", "Terug");
    return ja ? [...taken, ...extra.filter((x) => x.vak.checked && x.deel.length)] : null;
  }

  async function bewaar() {
    if (bewaart || !gekozen.size) return;
    const tekst = toelichting.value.trim();
    if (moetToelichting && !tekst) { meld("Je school vraagt een toelichting."); toelichting.focus(); return; }
    bewaart = true; bewaarknop.disabled = wisknop.disabled = true;
    const perDag = new Map();
    for (const g of gekozen.values()) perDag.set(g.iso, [...(perDag.get(g.iso) || []), g]);
    let taken = [...perDag].map(([iso, deel]) => ({ iso, unix: deel[0].unix, deel })).sort((a, b) => a.iso.localeCompare(b.iso));
    const fouten = [];
    let gelukt = 0;
    const klaar = () => { bewaart = false; bewaarknop.disabled = wisknop.disabled = false; tekenBalk(); };
    if (+weken.value) {
      try { taken = await herhaald(taken, +weken.value); } catch (f) { taken = null; dialoog.close(); meld(f.message, true); }
      if (!taken) { klaar(); return; }
    }
    // Een reservering hoort bij één dag: per dag één keer bewaren.
    for (const { iso, unix: wanneer, deel } of taken) {
      const fout = (t) => fouten.push(`${lang(iso)}: ${t}`);
      const voor = fouten.length;
      try {
        const capa = {};
        for (const g of deel) if (g.rest) capa[ding(g.item)] = aantallen.get(ding(g.item)) || 1;
        const nee = weigering(await commando("savenew", { date: wanneer, groupID: 0, mode: "new", selectedblocks: deel.map((g) => g.blok).join("|"), comments: tekst, resecapa: JSON.stringify(capa) }));
        if (nee) fout(nee);
      } catch (f) { fout(f.message); }
      // Wat er echt staat, zegt alleen Smartschool: de dag opnieuw ophalen.
      try {
        const x = await herlaadDag(iso);
        const d = x ? x.d : await leesDag(wanneer);
        const mis = deel.filter((g) => !d.mijn.has(g.blok));
        gelukt += deel.length - mis.length;
        if (mis.length && fouten.length === voor) fout("niet alles is gereserveerd");
        // Wat gelukt is of intussen bezet is, kan je niet meer kiezen.
        for (const g of deel) if (L.toestand(d, g.item, g.uur, nu()).soort !== "vrij") gekozen.delete(`${iso}|${g.blok}`);
        if (x && dagen.includes(x)) tekenDag(x);
      } catch (f) { fout("kon niet nakijken of de reservering bewaard is, herlaad de pagina"); }
    }
    klaar();
    meld([gelukt ? `${aantalUren(gelukt)} gereserveerd.` : "", ...fouten].filter(Boolean).join("\n"), fouten.length);
  }

  // ---------- een eigen reservering verplaatsen ----------
  async function eigenGroep(c) {
    const u = await wie(c.x, c.item);
    // infousageown is het merk van Smartschool voor een reservering van jezelf.
    const g = L.lijst((u.hoursInfo || {})[c.uur.hourID]).find((y) => /infousageown/.test(y.class));
    if (!g || !g.groupID) throw new Error("Smartschool zegt niet welke reservering dit is.");
    return { groupID: g.groupID, noot: platteTekst((u.groupNotesInfo || {})[g.groupID]) };
  }
  async function verplaats(c, doel) {
    verbergTip();
    if (!doel.uur || (doel.soort !== "vrij" && doel.soort !== "mijn")) { meld("Daar kan je reservering niet naartoe: dat vak is niet vrij."); return; }
    if (bewaart) return;
    bewaart = true;
    dialoog.replaceChildren(el("p", {}, "Nakijken of het daar vrij is..."));
    if (!dialoog.open) dialoog.showModal();
    const iso = c.x.d.iso, naarIso = doel.x.d.iso, zelfdeDag = iso === naarIso;
    try {
      const { groupID } = await eigenGroep(c);
      const oud = L.dag(await lees("createnew", "createnewdone", { date: iso, groupID, starthour: "", endhour: "", mode: "edit" }));
      const alles = new Set(L.lijst(oud.data.exiItemsOwn));
      const plaatsen = L.reeks(c.x.d, c.item, c.uur, alles);
      if (!plaatsen.length) throw new Error("Smartschool zegt niet welke reservering dit is.");
      const d = await leesDag(doel.x.d.unix);
      const plek = (uren, uur) => uren.findIndex((u) => String(u.hourID) === String(uur.hourID));
      const stap = plek(d.uren, doel.uur) - plek(c.x.d.uren, c.uur);
      const uren = plaatsen.map((n) => d.uren[n + stap]);
      if (uren.some((u) => !u)) throw new Error("Zo past je reservering niet binnen die dag.");
      const van = plaatsen.map((n) => `${ding(c.item)}_${c.x.d.uren[n].hourID}`);
      const naar = uren.map((u) => `${ding(doel.item)}_${u.hourID}`);
      // Aantallen gelden alleen voor items waarvan er meer zijn.
      const capa = { ...(Array.isArray(oud.data.thisReserCapaItems) ? {} : oud.data.thisReserCapaItems) };
      const stuks = +capa[ding(c.item)] || 1;
      const nieuweCapa = {};
      for (const u of uren) {
        const blok = `${ding(doel.item)}_${u.hourID}`;
        if (zelfdeDag && van.includes(blok)) { if (capa[ding(doel.item)]) nieuweCapa[ding(doel.item)] = stuks; continue; }
        const t = L.toestand(d, doel.item, u, nu());
        if (t.soort !== "vrij" || (t.rest && t.rest < stuks)) throw new Error(`${doel.item.name} is dan niet vrij: ${lang(naarIso)}, ${uurnaam(u)}.`);
        if (t.rest) nieuweCapa[ding(doel.item)] = stuks;
      }
      const max = L.grens(d, doel.item);
      const al = d.uren.map((u) => `${ding(doel.item)}_${u.hourID}`).filter((b) => d.mijn.has(b) && !(zelfdeDag && van.includes(b))).length;
      if (max && al + naar.length > max) throw new Error(`${doel.item.name}: hoogstens ${aantalUren(max)} per dag.`);

      const rest = [...alles].filter((b) => !van.includes(b));
      const restCapa = { ...capa };
      if (!rest.some((b) => b.startsWith(ding(c.item) + "_"))) delete restCapa[ding(c.item)];
      const regel = (item, dag, u) => el("p", {}, el("b", {}, item.name), ` ${lang(dag)}, ${L.opsomming(u.map(uurnaam))}`);
      if (!(await vraagt("Reservering verplaatsen?", [el("p", {}, "Van"), regel(c.item, iso, plaatsen.map((n) => c.x.d.uren[n])), el("p", {}, "Naar"), regel(doel.item, naarIso, uren)], "Verplaats", "Laat staan"))) return;

      const toelicht = oud.data.comments || "";
      const bewerk = (blokken, hoeveel) => commando("savenew", { date: oud.iso, groupID, mode: "edit", selectedblocks: blokken.join("|"), comments: toelicht, resecapa: JSON.stringify(hoeveel) });
      const ververs = async (dag) => { const x = await herlaadDag(dag); if (x) tekenDag(x); return x ? x.d : leesDag(unix(datum(dag))); };
      const weg = (dag) => van.filter((b) => !(zelfdeDag && naar.includes(b))).every((b) => !dag.mijn.has(b));
      if (zelfdeDag) {
        const nee = weigering(await bewerk([...rest, ...naar], { ...restCapa, ...nieuweCapa }));
        const dag = await ververs(iso);
        if (nee || !weg(dag) || !naar.every((b) => dag.mijn.has(b))) throw new Error(nee || "Smartschool heeft de reservering niet verplaatst.");
      } else {
        // Eerst de nieuwe vastleggen en nakijken, dan pas de oude loslaten.
        const nee = weigering(await commando("savenew", { date: d.unix, groupID: 0, mode: "new", selectedblocks: naar.join("|"), comments: toelicht, resecapa: JSON.stringify(nieuweCapa) }));
        const nieuw = await ververs(naarIso);
        if (nee || !naar.every((b) => nieuw.mijn.has(b))) throw new Error(nee || "Smartschool heeft de reservering niet verplaatst. Je oude staat er nog.");
        let los = false;
        try {
          await (rest.length ? bewerk(rest, restCapa) : commando("deletereservation", { date: iso, groupID }));
          los = weg(await ververs(iso));
        } catch (_) { /* hieronder gemeld */ }
        if (!los) throw new Error("De nieuwe reservering staat er, maar de oude ook nog. Klik erop om ze te annuleren.");
      }
      meld("Reservering verplaatst.");
    } catch (f) { dialoog.close(); meld(f.message, true); } finally { bewaart = false; tekenBalk(); }
  }

  // ---------- een bezet vak: wie, en een bericht ----------
  // Berichten gaan langs de nieuwere dispatcher van de module, die JSON spreekt.
  async function verstuur(params) {
    const r = await fetch("/?module=Reservation&file=jsondispatcher&function=dispatcher", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
      body: new URLSearchParams({ command: JSON.stringify([{ command: "reservation", action: "sendSendUserMsg", params }]) }),
    });
    let antwoord = null;
    try { antwoord = (await r.json()).server[0].response; } catch (_) { /* geen JSON */ }
    if (!r.ok || !antwoord || antwoord.status !== "ok") throw new Error((antwoord && platteTekst(antwoord.message)) || "Smartschool bevestigt niet dat je bericht verstuurd is. Kijk eerst in je verzonden berichten.");
  }
  async function bezetDoor(c) {
    verbergTip();
    dialoog.replaceChildren(el("p", {}, "Laden..."));
    if (!dialoog.open) dialoog.showModal();
    const sluit = () => el("button", { className: "kr-kn", onclick: () => dialoog.close() }, "Sluit");
    const plek = `${c.item.name}, ${lang(c.x.d.iso)}, ${uurnaam(c.uur)}`;
    try {
      const u = await wie(c.x, c.item);
      const wiens = L.lijst((u.hoursInfo || {})[c.uur.hourID]);
      const schrijf = (naam, aan) => {
        const titel = el("input", { type: "text", value: `Reservering ${plek}`, "aria-label": "Onderwerp" });
        const tekst = el("textarea", { rows: 8, "aria-label": "Bericht", value: `Dag ${L.voornaam(naam)}\n\nJij hebt ${c.item.name} gereserveerd op ${lang(c.x.d.iso)}, ${uurnaam(c.uur)}. Zou ik dat van je kunnen overnemen, of kunnen we ruilen?\n\nAlvast bedankt!` });
        const stuur = el("button", { className: "kr-kn kr-hoofd", onclick: async () => {
          if (!tekst.value.trim()) { tekst.focus(); return; }
          stuur.disabled = true;
          try {
            await verstuur({ msgtitle: titel.value.trim() || "Reservering", msgtxt: tekst.value.trim(), ...aan });
            dialoog.close();
            meld(`Bericht verstuurd naar ${naam}.`);
          } catch (f) { stuur.disabled = false; meld(f.message, true); }
        } }, "Verstuur");
        dialoog.replaceChildren(el("h2", {}, `Bericht aan ${naam}`), titel, tekst, el("div", { className: "kr-rij" }, stuur, sluit()));
        tekst.focus();
      };
      dialoog.replaceChildren(el("h2", {}, "Bezet"), el("p", {}, plek),
        ...(wiens.length ? wiens : [{ by: "Smartschool zegt niet door wie." }]).map((g) => {
          const naam = L.naam(g.by), aan = L.ontvanger(g.delaction), noot = platteTekst((u.groupNotesInfo || {})[g.groupID]);
          return el("div", { className: "kr-wie" }, el("div", {}, el("b", {}, naam), ...(noot ? [el("div", { className: "kr-noot" }, noot)] : [])),
            ...(aan ? [el("button", { className: "kr-kn", onclick: () => schrijf(naam, aan) }, "Stuur een bericht")] : []));
        }), el("div", { className: "kr-rij" }, sluit()));
    } catch (f) { dialoog.replaceChildren(el("p", {}, f.message), el("div", { className: "kr-rij" }, sluit())); }
  }

  // ---------- een eigen reservering annuleren ----------
  dialoog.addEventListener("click", (e) => { if (e.target === dialoog) dialoog.close(); });
  async function annuleer(c) {
    verbergTip();
    const iso = c.x.d.iso;
    dialoog.replaceChildren(el("p", {}, "Laden..."));
    if (!dialoog.open) dialoog.showModal();
    const sluit = el("button", { className: "kr-kn", onclick: () => dialoog.close() }, "Sluit");
    try {
      const g = await eigenGroep(c);
      const lijst = await lees("loadreservationlist", "loadreservationlistdone", { startday: c.x.d.unix, getTotal: "true", continuedList: "false", needed: 25 });
      const inhoud = L.lijst((lijst.listdata || {})[g.groupID]);
      if (!inhoud.length) throw new Error("Deze reservering staat niet in je lijst.");
      const naamUur = (id) => { const y = c.x.d.uren.find((z) => String(z.hourID) === String(id)); return y ? uurnaam(y) : "?"; };
      const noot = g.noot;
      const totaal = inhoud.reduce((n, y) => n + L.lijst(y.hours).length, 0);
      const weg = el("button", { className: "kr-kn kr-rood", onclick: async () => {
        weg.disabled = sluit.disabled = true;
        try {
          const mis = (await commando("deletereservation", { date: iso, groupID: g.groupID })).find((a) => /failed|norights/.test(a.naam));
          const x = await herlaadDag(iso);
          if (x) tekenDag(x);
          const nogDaar = !!x && x.d.mijn.has(c.blok);
          meld(nogDaar ? platteTekst(mis && mis.data && mis.data.msg) || "Smartschool heeft de reservering niet verwijderd." : "Reservering geannuleerd.", nogDaar);
        } catch (f) { meld(f.message, true); }
        dialoog.close();
      } }, "Annuleer reservering");
      dialoog.replaceChildren(
        el("h2", {}, "Jouw reservering"),
        el("p", {}, lang(iso)),
        el("ul", {}, ...inhoud.map((y) => el("li", {}, el("b", {}, y.name), " " + L.opsomming(L.lijst(y.hours).map(naamUur))))),
        ...(noot ? [el("p", { className: "kr-noot" }, noot)] : []),
        ...(totaal > 1 ? [el("p", {}, `Deze ${totaal} uren horen samen en worden samen geannuleerd.`)] : []),
        el("div", { className: "kr-rij" }, weg, sluit));
    } catch (f) { dialoog.replaceChildren(el("p", {}, f.message), el("div", { className: "kr-rij" }, sluit)); }
  }

  let start = "1";
  try { start = sessionStorage.getItem("kr-res") || "1"; } catch (_) { /* geen opslag */ }
  toon(start === "1");
  // De rode lijn en wat voorbij is schuiven mee met de klok.
  setInterval(() => {
    const x = dagen.find((y) => y.d.iso === nu().iso);
    if (x && verf === null && !pak && !document.hidden) tekenDag(x);
  }, 60000);
})();
