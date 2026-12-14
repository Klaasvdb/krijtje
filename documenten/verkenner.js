// Krijtje, Verkenner: de module Documenten van een vak als bestandsverkenner.
//
// Op de beheerpagina van een map (/Documents/Admin/Index/...) komt bovenaan een
// schakelaar. Aan: een mappenboom links, de inhoud rechts, slepen om te
// verplaatsen en te uploaden, een snelmenu op de rechtermuisknop. Uit: de
// gewone pagina van Smartschool, onaangeroerd.
//
// Alles gaat over dezelfde adressen als de pagina zelf, met jouw sessie:
//   lezen       GET  Admin/Index (inhoud), Map/Index (boom en mapformulier),
//                    Upload/Index (uploadformulier met randomDir)
//   nieuwe map  POST Map/Save (het formulier van Smartschool, ingevuld)
//   hernoemen   POST het bewerkformulier van dat item, met alleen de naam anders
//   verplaatsen POST Copymove/move, met de bestemming uit Courses/Structure/gettree
//   volgorde    POST Admin/saveOrders (row[])
//   zichtbaar   POST Admin/Visible (body letterlijk `null`, schakelt om)
//   verwijderen POST Admin/Delete (body `null`), altijd na bevestiging
//   uploaden    het bestand naar /Upload/Upload/Index in de randomDir van het
//               formulier, dan het formulier naar Upload/Save
// Er gaat niets naar buiten, en er wordt pas iets geschreven na een klik, een
// toets of een sleepbeweging van jou.
(async () => {
  "use strict";
  if (window.top !== window) return;
  if (!(await KrijtjeAan("documenten"))) return;
  const L = globalThis.DocLogica;
  const hier = L && L.plaats(location.pathname);
  if (!hier) return;
  const hoofd = document.getElementById("smscMain");
  if (!hoofd || !document.getElementById("list") || document.getElementById("dv-schakel")) return;
  globalThis.KrijtjeNieuw?.("documenten");

  const C = hier.course;
  const SS = hier.ss;
  const paginaMap = hier.map;
  const url = {
    admin: (p) => `/Documents/Admin/Index/courseID/${C}/parentID/${p}/ssID/${SS}`,
    mapForm: (p) => `/Documents/Map/Index/courseID/${C}/parentID/${p}/ssID/${SS}`,
    mapBewerk: (d) => `/Documents/Map/Index/courseID/${C}/docID/${d}/ssID/${SS}`,
    uploadForm: (p) => `/Documents/Upload/Index/courseID/${C}/parentID/${p}/ssID/${SS}`,
    zicht: (d) => `/Documents/Admin/Visible/courseID/${C}/docID/${d}/ssID/${SS}`,
    weg: (d, p) => `/Documents/Admin/Delete/courseID/${C}/docID/${d}/parentID/${p}/ssID/${SS}`,
    volgorde: (p) => `/Documents/Admin/saveOrders/courseID/${C}/parentID/${p}/ssID/${SS}`,
    download: (d) => `/Documents/Download/Index/htm/0/courseID/${C}/docID/${d}/ssID/${SS}`,
  };

  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };
  const knop = (cls, tekst, titel) => {
    const b = el("button", cls, tekst);
    b.type = "button";
    if (titel) b.title = titel;
    return b;
  };
  const mimeIcoon = (mime) => {
    const m = /^[a-z0-9_]+$/.test(mime || "") ? mime : "unknown";
    return `url("${location.origin}/smsc/img/mime_${m}/mime_${m}_32x32.png")`;
  };
  const svg = (pad) => `url("${location.origin}/smsc/svg/${pad}")`;

  // ---------- netwerk ----------

  const KOPPEN = { "X-Requested-With": "XMLHttpRequest" };
  const FORM = "application/x-www-form-urlencoded; charset=UTF-8";

  async function haal(u) {
    const r = await fetch(u, { credentials: "same-origin" });
    if (r.status === 401) throw new Error("je sessie is verlopen; meld je opnieuw aan");
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  }

  async function post(u, body) {
    // Na elke schrijfactie is de gewone weergave verouderd (zie zetAan).
    staat.veranderd = true;
    const r = await fetch(u, {
      method: "POST", credentials: "same-origin", body,
      headers: { ...KOPPEN, "Content-Type": FORM },
    });
    if (r.status === 401) throw new Error("je sessie is verlopen; meld je opnieuw aan");
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.text();
  }

  async function leesMap(p) {
    const html = await haal(url.admin(p));
    if (!L.isMappagina(html)) throw new Error("Smartschool gaf geen mappagina terug (geen toegang, of sessie verlopen?)");
    return L.rijen(html);
  }

  async function leesBoom() {
    const b = L.boomUitKeuzelijst(await haal(url.mapForm("0")));
    if (!b) throw new Error("kon de mappenboom niet lezen");
    return b;
  }

  // Een formulier van Smartschool lezen zoals de browser het zou versturen:
  // aangevinkte vakjes en keuzerondjes, de gekozen optie, de tekstvakken.
  async function formulier(u) {
    const doc = new DOMParser().parseFromString(await haal(u), "text/html");
    const f = doc.querySelector('form[name="form"][method="post" i]') || doc.querySelector('form[method="post" i]');
    if (!f) throw new Error("het formulier van Smartschool ontbreekt (sessie verlopen?)");
    const velden = new URLSearchParams();
    for (const e of f.elements) {
      if (!e.name || e.disabled) continue;
      const soort = (e.type || "").toLowerCase();
      if (["button", "submit", "reset", "image", "file"].includes(soort)) continue;
      if ((soort === "checkbox" || soort === "radio") && !e.checked) continue;
      if (e.tagName === "SELECT") {
        const gekozen = [...e.options].filter((o) => o.selected);
        if (!gekozen.length && e.options.length && !e.multiple) gekozen.push(e.options[0]);
        for (const o of gekozen) velden.append(e.name, o.value);
        continue;
      }
      velden.append(e.name, e.value);
    }
    return { actie: f.getAttribute("action"), velden };
  }

  // ---------- schrijven ----------

  async function maakMap(ouder, naam) {
    const f = await formulier(url.mapForm(ouder));
    f.velden.set("parentID", ouder);
    f.velden.set("name", naam);
    const voor = new Set((await leesMap(ouder)).map((r) => r.id));
    await post(f.actie, f.velden);
    // Het antwoord is een omleiding naar de beheerpagina; het nieuwe id lezen we na.
    const nieuw = (await leesMap(ouder)).find((r) => r.map && !voor.has(r.id) && r.naam === naam) ||
      (await leesMap(ouder)).find((r) => r.map && !voor.has(r.id));
    if (!nieuw) throw new Error(`de map "${naam}" staat er na het opslaan niet`);
    return nieuw.id;
  }

  async function hernoem(item, naam) {
    if (!item.bewerk || /\/Documents\/File\//.test(item.bewerk)) {
      // Een html-document bewaart zijn hele inhoud in hetzelfde formulier; dat
      // sturen we niet blind opnieuw door.
      throw new Error("een webpagina hernoem je via het potlood in de gewone weergave");
    }
    const f = await formulier(item.bewerk);
    if (!f.velden.has("name")) throw new Error("het bewerkformulier heeft geen naamveld");
    f.velden.set("name", naam);
    f.velden.set("parentID", item.ouder);
    await post(f.actie, f.velden);
  }

  async function schakelZicht(item) {
    const t = await post(url.zicht(item.id), "null");
    if (t.trim() === "NA") throw new Error("geen rechten");
    const a = L.zichtAntwoord(t);
    if (!a) throw new Error("onverwacht antwoord");
    item.zichtbaar = a.zichtbaar;
    return a.zichtbaar;
  }

  async function verwijder(item) {
    const t = await post(url.weg(item.id, item.ouder), "null");
    if (t.trim() === "NA") throw new Error("geen rechten");
    if (!L.verwijderd(t, item.id)) throw new Error("Smartschool weigerde het");
  }

  // De bestemmingskiezer van "Kopiëren of verplaatsen". Een knoop daaruit is
  // wat Copymove als bestemming wil; bij een map staat de eigen docID in
  // `parentid`. Alleen zichtbare vakken staan erin.
  const kiezerCache = new Map();
  async function kiezer(knoop) {
    const sleutel = knoop ? String(knoop.id) : "";
    if (kiezerCache.has(sleutel)) return kiezerCache.get(sleutel);
    const item = knoop ? { id: knoop.id, courseid: knoop.courseid, parentid: knoop.parentid, isItem: knoop.isItem } : undefined;
    const r = await fetch("/Courses/Structure/gettree", {
      method: "POST", credentials: "same-origin",
      headers: { ...KOPPEN, "Content-Type": FORM, Accept: "application/json" },
      body: L.jqParam(item ? { module: "Documents", item } : { module: "Documents" }),
    });
    if (!r.ok) throw new Error(`de kiezer gaf HTTP ${r.status}`);
    const data = await r.json();
    const lijst = Array.isArray(data) ? data : [];
    kiezerCache.set(sleutel, lijst);
    return lijst;
  }
  const kinderenVan = async (k) => (Array.isArray(k.children) && k.children.length ? k.children : kiezer(k));

  async function bestemming(doel) {
    // Elke keer vers: een map die net gemaakt, verplaatst of hernoemd is,
    // staat anders niet in de kiezer, en een vak kan intussen verborgen zijn.
    // Binnen één opzoeking hergebruiken we wel wat we al lazen.
    kiezerCache.clear();
    let vak = null;
    for (const w of ["myc", "allc"]) {
      vak = (await kiezer({ id: w, courseid: w, parentid: 0, isItem: false }))
        .find((k) => String(k.courseid) === String(C));
      if (vak) break;
    }
    if (!vak) return null;
    let knoop = (await kinderenVan(vak)).find((k) => String(k.id).endsWith("_DOCUMENTS"));
    for (const m of L.pad(staat.boom, doel).slice(1)) {
      if (!knoop) return null;
      const kids = await kinderenVan(knoop);
      knoop = kids.find((k) => String(k.parentid) === m.id) || kids.find((k) => String(k.id) === m.id);
    }
    return knoop || null;
  }

  async function verplaats(items, doel) {
    doel = String(doel);
    items = items.filter((i) => i.ouder !== doel);
    if (!items.length) return 0;
    for (const i of items) {
      if (i.map && L.ligtIn(staat.boom, doel, i.id)) throw new Error(`"${i.naam}" kan niet in zichzelf`);
    }
    const knoop = await bestemming(doel);
    if (knoop) {
      const t = await post("/Documents/Copymove/move", L.jqParam({
        selection: [knoop], id: items.map((i) => i.id), courseid: C, ssid: SS, module: "Documents",
      }));
      const a = L.verplaatsAntwoord(t);
      if (!a.gelukt) throw new Error(a.reden);
      return items.length;
    }
    // Een verborgen vak staat niet in de kiezer. Dan via het bewerkformulier
    // van elk item, met een andere doelmap: dat doet de keuzelijst "Doelmap"
    // in Smartschool zelf ook.
    for (const i of items) {
      if (!i.bewerk || /\/Documents\/File\//.test(i.bewerk)) {
        throw new Error(`"${i.naam}" kan hier niet verplaatst worden: dit vak staat niet in de kopieerkiezer (verborgen vak?)`);
      }
      const f = await formulier(i.bewerk);
      f.velden.set("parentID", doel);
      await post(f.actie, f.velden);
    }
    return items.length;
  }

  // Kopiëren gaat altijd via Copymove/copy: het origineel blijft staan, en
  // een map gaat mee met alles erin. Een vak dat niet in de kopieerkiezer
  // staat (verborgen vak), kan geen bestemming zijn; daar is geen terugval.
  async function kopieer(items, doel) {
    doel = String(doel);
    if (!items.length) return 0;
    for (const i of items) {
      if (i.map && L.ligtIn(staat.boom, doel, i.id)) throw new Error(`"${i.naam}" kan niet in zichzelf gekopieerd worden`);
    }
    const knoop = await bestemming(doel);
    if (!knoop) throw new Error("kopiëren lukt alleen in een vak dat in de kopieerkiezer van Smartschool staat (een zichtbaar vak)");
    const t = await post("/Documents/Copymove/copy", L.jqParam({
      selection: [knoop], id: items.map((i) => i.id), courseid: C, ssid: SS, module: "Documents",
    }));
    const a = L.kopieerAntwoord(t);
    if (!a.gelukt) throw new Error(a.reden);
    return items.length;
  }

  // ---------- uploaden ----------

  function stuurBestand(dir, bestand, voortgang) {
    return new Promise((klaar, fout) => {
      const fd = new FormData();
      fd.append("file", bestand, bestand.name);
      fd.append("uploadDir", dir);
      const x = new XMLHttpRequest();
      x.open("POST", "/Upload/Upload/Index");
      x.setRequestHeader("X-Requested-With", "XMLHttpRequest");
      x.upload.onprogress = (e) => { if (e.lengthComputable) voortgang(e.loaded); };
      x.onload = () => (x.status >= 200 && x.status < 300 ? klaar() : fout(new Error(`uploaden gaf HTTP ${x.status}`)));
      x.onerror = () => fout(new Error("de verbinding viel weg"));
      x.send(fd);
    });
  }

  async function uploadEen(map, bestand, voortgang) {
    const f = await formulier(url.uploadForm(map));
    const dir = f.velden.get("randomDir");
    if (!dir) throw new Error("het uploadformulier heeft geen randomDir");
    await stuurBestand(dir, bestand, voortgang);
    // Controleren dat het bestand aankwam, zoals het afdrukcentrum doet. Kent
    // deze plek de map niet, dan gaan we zonder controle verder.
    try {
      const r = await fetch(`/upload/api/v1/files/${encodeURIComponent(dir)}`, {
        credentials: "same-origin", headers: { Accept: "application/json" },
      });
      if (r.ok) {
        const lijst = await r.json();
        if (Array.isArray(lijst) && !lijst.length) throw new Error("het bestand kwam niet aan bij Smartschool");
      }
    } catch (e) {
      if (/kwam niet aan/.test(e.message)) throw e;
    }
    f.velden.set("parentID", map);
    f.velden.set("name", L.weergavenaam(bestand.name));
    f.velden.set("sendNotification", "0");
    await post(f.actie, f.velden);
  }

  const OVERSLAAN = /^(\..*|thumbs\.db|desktop\.ini)$/i;

  async function upload(doel, items) {
    items = items.filter((i) => !(i.bestand && OVERSLAAN.test(i.bestand.name)));
    if (!items.length) return;
    const plan = L.uploadPlan(items);
    const totaal = plan.bestanden.reduce((s, b) => s + (b.bestand.size || 0), 0) || 1;
    let gedaan = 0;
    let afbreken = false;
    const fouten = [];
    const balk = toonVoortgang(() => { afbreken = true; });
    const ids = { "": String(doel) };
    const inhoud = new Map();
    const kinderen = async (id) => {
      if (!inhoud.has(id)) inhoud.set(id, await leesMap(id));
      return inhoud.get(id);
    };
    try {
      for (const m of plan.mappen) {
        if (afbreken) break;
        const ouder = ids[m.ouder];
        if (!ouder) continue;
        balk.zet(`Map "${m.naam}" aanmaken`, gedaan / totaal);
        try {
          const bestaand = (await kinderen(ouder)).find((r) => r.map && r.naam === m.naam);
          ids[m.sleutel] = bestaand ? bestaand.id : await maakMap(ouder, m.naam);
          if (!bestaand) { inhoud.delete(ouder); inhoud.set(ids[m.sleutel], []); }
        } catch (e) {
          fouten.push(`map ${m.sleutel}: ${e.message}`);
        }
      }
      // Staat er al een document met die naam? Smartschool zou er gewoon een
      // tweede naast zetten; we vragen het eerst, zoals Windows.
      const dubbel = new Set();
      for (const b of plan.bestanden) {
        const map = ids[b.map];
        if (afbreken || !map) continue;
        try {
          if ((await kinderen(map)).some((r) => !r.map && r.naam === L.weergavenaam(b.bestand.name))) dubbel.add(b);
        } catch (_) { /* dan merkt de upload het wel */ }
      }
      if (dubbel.size && !afbreken) {
        const k = await keuze(
          dubbel.size === 1 ? "Dit bestand staat er al" : `${dubbel.size} bestanden staan er al`,
          [...dubbel].slice(0, 5).map((b) => L.weergavenaam(b.bestand.name)).join(", ") + (dubbel.size > 5 ? ", ..." : "") +
            ". Overslaan, of toch uploaden als extra document naast het bestaande?",
          [["stop", "Annuleren"], ["over", "Overslaan"], ["toch", "Toch uploaden", true]]);
        if (k === "stop" || k == null) afbreken = true;
        if (k === "over") plan.bestanden = plan.bestanden.filter((b) => !dubbel.has(b));
      }
      let n = 0;
      for (const b of plan.bestanden) {
        if (afbreken) break;
        n++;
        const map = ids[b.map];
        if (!map) { fouten.push(`${b.bestand.name}: de map ${b.map} ontbreekt`); continue; }
        const tekst = `Uploaden ${n} van ${plan.bestanden.length}: ${b.bestand.name}`;
        balk.zet(tekst, gedaan / totaal);
        try {
          await uploadEen(map, b.bestand, (geladen) => balk.zet(tekst, (gedaan + geladen) / totaal));
        } catch (e) {
          fouten.push(`${b.bestand.name}: ${e.message}`);
        }
        gedaan += b.bestand.size || 0;
        balk.zet(tekst, gedaan / totaal);
      }
    } finally {
      balk.weg();
    }
    const aantal = plan.bestanden.length - fouten.filter((f) => !f.startsWith("map ")).length;
    if (fouten.length) meld(`Uploaden klaar met ${fouten.length} fout${fouten.length > 1 ? "en" : ""}: ${fouten.join("; ")}`, true);
    else if (afbreken) meld("Uploaden afgebroken.");
    else meld(aantal === 1 ? "1 bestand geüpload." : `${aantal} bestanden geüpload.`);
    await vernieuw(true);
  }

  // Wat er uit de verkenner van Windows of de Finder binnenkomt, met mappen.
  // `webkitGetAsEntry` moet meteen in de drop-handler, daarna is het te laat.
  function entriesUit(dt) {
    return [...(dt.items || [])].filter((i) => i.kind === "file")
      .map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
  }
  const itemsUitInvoer = (bestanden) => [...bestanden].map((f) => {
    const delen = (f.webkitRelativePath || f.name).split("/");
    return { pad: delen.slice(0, -1), bestand: f };
  });

  // ---------- de schakelaar ----------

  const schakel = el("div", "dv-schakel");
  schakel.id = "dv-schakel";
  schakel.innerHTML = `
    <label class="dv-schakel__label">
      <input type="checkbox" class="dv-schakel__vak" role="switch">
      <span class="dv-schakel__ico" aria-hidden="true"></span>
      <span class="dv-schakel__tekst">Verkenner</span>
      <span class="dv-schakel__baan" aria-hidden="true"><span class="dv-schakel__duim"></span></span>
    </label>`;
  schakel.querySelector(".dv-schakel__ico").style.backgroundImage = svg("folder/folder_24x24.svg");
  const vak = schakel.querySelector("input");

  // ---------- de verkenner ----------

  const v = el("div");
  v.id = "dv-verkenner";
  v.innerHTML = `
    <div class="dv-balk">
      <button type="button" class="dv-knop dv-omhoog" title="Naar de bovenliggende map (Backspace)" aria-label="Omhoog">&#8593;</button>
      <nav class="dv-kruimel" aria-label="Pad"></nav>
      <span class="dv-vul"></span>
      <button type="button" class="dv-knop dv-nieuwemap">Nieuwe map</button>
      <button type="button" class="dv-knop dv-upbestand">Bestanden uploaden</button>
      <button type="button" class="dv-knop dv-upmap">Map uploaden</button>
      <button type="button" class="dv-knop dv-ververs" title="Opnieuw ophalen" aria-label="Vernieuwen">&#8635;</button>
      <input type="file" class="dv-invoer-bestand" multiple hidden>
      <input type="file" class="dv-invoer-map" webkitdirectory multiple hidden>
    </div>
    <div class="dv-paneel">
      <div class="dv-boom" role="tree" aria-label="Mappen"></div>
      <div class="dv-inhoud">
        <div class="dv-kop" aria-hidden="true">
          <span class="dv-kol-naam">Naam</span><span class="dv-kol-soort">Soort</span>
          <span class="dv-kol-datum">Van</span><span class="dv-kol-datum">Tot</span>
          <span class="dv-kol-zicht">Leerlingen</span>
        </div>
        <div class="dv-lijst" role="listbox" aria-multiselectable="true" aria-label="Inhoud van de map" tabindex="0"></div>
        <div class="dv-leeg" hidden>Deze map is leeg. Sleep bestanden of mappen van je computer hierheen.</div>
      </div>
    </div>
    <div class="dv-status" aria-live="polite"></div>`;
  hoofd.prepend(schakel);
  schakel.after(v);

  const $ = (s) => v.querySelector(s);
  const lijstEl = $(".dv-lijst");
  const boomEl = $(".dv-boom");
  const inhoudEl = $(".dv-inhoud");
  const kruimelEl = $(".dv-kruimel");
  const statusEl = $(".dv-status");
  const leegEl = $(".dv-leeg");

  const staat = {
    aan: false,
    map: paginaMap,
    boom: null,
    items: [],
    gekozen: new Set(),
    anker: null,
    open: new Set(["0"]),
    padOpen: null, // voor welke map de weg in de boom al opengeklapt is
    zicht: new Map(), // docID van een map -> zichtbaar, zodra we zijn ouder lazen
    klembord: null, // { soort: "knip" | "kopie", ids, items }
    bezig: 0,
  };

  let meldTimer = null;
  function meld(tekst, fout) {
    statusEl.textContent = tekst || "";
    statusEl.classList.toggle("dv-fout", !!fout);
    clearTimeout(meldTimer);
    if (tekst && !fout) meldTimer = setTimeout(() => { statusEl.textContent = ""; }, 6000);
  }

  async function bezig(fn) {
    staat.bezig++;
    v.classList.add("dv-bezig");
    try { return await fn(); } catch (e) { meld(e.message || String(e), true); return undefined; } finally {
      if (!--staat.bezig) v.classList.remove("dv-bezig");
    }
  }

  // ---------- tekenen ----------

  function tekenKruimel() {
    kruimelEl.replaceChildren();
    const keten = staat.boom ? L.pad(staat.boom, staat.map) : [{ id: staat.map, naam: "Documenten" }];
    keten.forEach((k, i) => {
      if (i) kruimelEl.append(el("span", "dv-kruimel__sep", "›"));
      const b = knop("dv-kruimel__stap", k.naam);
      b.dataset.map = k.id;
      b.disabled = i === keten.length - 1;
      kruimelEl.append(b);
    });
    $(".dv-omhoog").disabled = staat.map === "0";
  }

  function tekenBoom() {
    boomEl.replaceChildren();
    if (!staat.boom) return;
    // De weg naar de huidige map klapt open als je er naartoe gaat, één keer.
    // Niet bij elke hertekening: dan kan je een map erboven niet meer dichtklappen.
    if (staat.padOpen !== staat.map) {
      for (const k of L.pad(staat.boom, staat.map)) staat.open.add(k.id);
      staat.padOpen = staat.map;
    }
    const tak = (k, ul) => {
      const li = el("li");
      li.setAttribute("role", "treeitem");
      const heeft = k.kinderen.length > 0;
      if (heeft) li.setAttribute("aria-expanded", staat.open.has(k.id) ? "true" : "false");
      const rij = el("div", "dv-knoop");
      rij.dataset.map = k.id;
      rij.style.paddingLeft = (k.diepte * 14 + 4) + "px";
      if (k.id === staat.map) { rij.classList.add("dv-hier"); li.setAttribute("aria-selected", "true"); }
      if (staat.zicht.get(k.id) === false) rij.classList.add("dv-verborgen");
      const pijl = el("span", "dv-pijl" + (heeft ? (staat.open.has(k.id) ? " dv-pijl--open" : "") : " dv-pijl--geen"));
      pijl.dataset.pijl = k.id;
      const ico = el("span", "dv-boomico");
      ico.style.backgroundImage = mimeIcoon("folder");
      rij.append(pijl, ico, el("span", "dv-knoop__naam", k.naam));
      li.append(rij);
      if (heeft && staat.open.has(k.id)) {
        const sub = el("ul");
        sub.setAttribute("role", "group");
        for (const c of k.kinderen) tak(c, sub);
        li.append(sub);
      }
      ul.append(li);
    };
    const ul = el("ul");
    tak(staat.boom.wortel, ul);
    boomEl.append(ul);
  }

  function tekenLijst() {
    // Wie in de lijst stond, blijft er staan: anders komt een volgende toets
    // (Ctrl+V na Ctrl+C) nergens aan.
    const focus = lijstEl.contains(document.activeElement) && document.activeElement.dataset
      ? document.activeElement.dataset.id || "" : null;
    lijstEl.replaceChildren();
    for (const it of staat.items) {
      const r = el("div", "dv-rij");
      r.setAttribute("role", "option");
      r.id = "dv-rij-" + it.id;
      r.dataset.id = it.id;
      r.draggable = true;
      r.tabIndex = -1;
      if (staat.gekozen.has(it.id)) { r.classList.add("dv-gekozen"); r.setAttribute("aria-selected", "true"); } else r.setAttribute("aria-selected", "false");
      if (it.zichtbaar === false) r.classList.add("dv-verborgen");
      if (staat.klembord && staat.klembord.soort === "knip" && staat.klembord.ids.includes(it.id)) r.classList.add("dv-geknipt");
      const ico = el("span", "dv-ico");
      ico.style.backgroundImage = mimeIcoon(it.mime);
      const naam = el("span", "dv-kol-naam");
      naam.append(ico, el("span", "dv-naam", it.naam));
      const soort = el("span", "dv-kol-soort", it.map ? "Map" : (it.mime || "bestand").replace(/_/g, " "));
      const zicht = el("span", "dv-kol-zicht");
      if (it.zichtbaar !== null) {
        // Geen title: de infokaart (zie onder) zegt meer, en twee ballonnen tegelijk is er een te veel.
        const z = knop("dv-zicht" + (it.zichtbaar ? "" : " dv-zicht--uit"), it.zichtbaar ? "Zichtbaar" : "Verborgen");
        z.setAttribute("aria-label", (it.zichtbaar ? "Zichtbaar" : "Verborgen") + " voor leerlingen: " + it.naam);
        z.dataset.zicht = it.id;
        zicht.append(z);
      }
      r.append(naam, soort, el("span", "dv-kol-datum", it.van), el("span", "dv-kol-datum", it.tot), zicht);
      lijstEl.append(r);
    }
    leegEl.hidden = staat.items.length > 0;
    if (focus !== null) {
      const r = focus && document.getElementById("dv-rij-" + focus);
      (r || lijstEl).focus({ preventScroll: true });
    }
  }

  // Alleen de klassen: de rijen zelf blijven staan, anders breekt een
  // dubbelklik of een sleepbeweging die op dezelfde rij begon.
  function werkKeuzeBij() {
    for (const r of lijstEl.children) {
      const aan = staat.gekozen.has(r.dataset.id);
      r.classList.toggle("dv-gekozen", aan);
      r.setAttribute("aria-selected", aan ? "true" : "false");
    }
  }

  function teken() { tekenKruimel(); tekenBoom(); tekenLijst(); }

  // ---------- laden ----------

  async function vernieuw(boomOok) {
    await bezig(async () => {
      const [items, boom] = await Promise.all([
        leesMap(staat.map),
        boomOok || !staat.boom ? leesBoom() : Promise.resolve(staat.boom),
      ]);
      staat.boom = boom;
      staat.items = items.map((i) => ({ ...i, ouder: staat.map }));
      for (const i of staat.items) if (i.map) staat.zicht.set(i.id, i.zichtbaar);
      const ids = new Set(staat.items.map((i) => i.id));
      for (const g of [...staat.gekozen]) if (!ids.has(g)) staat.gekozen.delete(g);
      if (staat.boom && !staat.boom.alle.has(staat.map)) { staat.map = "0"; return vernieuw(false); }
      teken();
      return undefined;
    });
  }

  async function ga(map, { geschiedenis = true } = {}) {
    map = String(map);
    if (map !== staat.map) {
      staat.map = map;
      staat.gekozen.clear();
      staat.anker = null;
      if (geschiedenis) history.pushState({ dvMap: map }, "", url.admin(map));
    }
    staat.items = [];
    tekenKruimel();
    tekenBoom();
    lijstEl.replaceChildren(el("div", "dv-laden", "Laden..."));
    leegEl.hidden = true;
    await vernieuw(false);
    lijstEl.focus({ preventScroll: true });
  }

  window.addEventListener("popstate", (e) => {
    if (!staat.aan) return;
    const p = L.plaats(location.pathname);
    if (p) ga((e.state && e.state.dvMap) || p.map, { geschiedenis: false });
  });

  // ---------- selectie ----------

  const item = (id) => staat.items.find((i) => i.id === String(id));
  const gekozenItems = () => staat.items.filter((i) => staat.gekozen.has(i.id));

  function kies(id, { ctrl = false, shift = false } = {}) {
    id = String(id);
    if (shift && staat.anker) {
      const ids = staat.items.map((i) => i.id);
      const a = ids.indexOf(staat.anker);
      const b = ids.indexOf(id);
      if (!ctrl) staat.gekozen.clear();
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) staat.gekozen.add(ids[i]);
    } else if (ctrl) {
      if (staat.gekozen.has(id)) staat.gekozen.delete(id); else staat.gekozen.add(id);
      staat.anker = id;
    } else {
      staat.gekozen = new Set([id]);
      staat.anker = id;
    }
    werkKeuzeBij();
    const r = document.getElementById("dv-rij-" + id);
    if (r) { r.focus({ preventScroll: true }); r.scrollIntoView({ block: "nearest" }); }
  }

  // ---------- acties ----------

  function openItem(it) {
    if (it.map) { ga(it.id); return; }
    const u = it.open || it.download || url.download(it.id);
    window.open(u, "_blank", "noopener");
  }

  function downloadItem(it) {
    const a = document.createElement("a");
    a.href = it.download || url.download(it.id);
    a.rel = "noopener";
    document.body.append(a);
    a.click();
    a.remove();
  }

  async function wordAlsPdf(it) {
    meld("Omzetten naar pdf...");
    try {
      const naam = await globalThis.KrijtjeWordDownload(it.download || url.download(it.id), it.naam);
      meld(`${naam} gedownload. Omgezet in je browser; de opmaak kan wat afwijken.`);
    } catch (e) { meld("Omzetten naar pdf lukte niet: " + (e.message || e), true); }
  }

  function afdrukItem(it) {
    const sa = globalThis.SdAfdruk;
    if (!sa) { meld("Stuur naar Afdrukdienst is niet geladen.", true); return; }
    sa.open({ naam: it.naam, url: it.download || url.download(it.id) });
  }

  async function nieuweMap(ouder = staat.map) {
    const naam = await vraag("Nieuwe map", "Naam van de map", "Nieuwe map");
    if (!naam) return;
    await bezig(async () => {
      const id = await maakMap(String(ouder), naam);
      meld(`Map "${naam}" gemaakt.`);
      staat.open.add(String(ouder));
      await vernieuw(true);
      if (String(ouder) === staat.map) kies(id);
    });
  }

  function hernoemInline(it) {
    const r = document.getElementById("dv-rij-" + it.id);
    const naamEl = r && r.querySelector(".dv-naam");
    if (!naamEl) return;
    const inv = el("input", "dv-hernoem");
    inv.value = it.naam;
    inv.setAttribute("aria-label", "Nieuwe naam");
    naamEl.replaceWith(inv);
    r.draggable = false;
    inv.focus();
    inv.select();
    let klaar = false;
    const sluit = async (bewaar) => {
      if (klaar) return;
      klaar = true;
      const nieuw = inv.value.trim();
      if (!bewaar || !nieuw || nieuw === it.naam) { tekenLijst(); kies(it.id); return; }
      await bezig(async () => {
        await hernoem(it, nieuw);
        meld(`Hernoemd naar "${nieuw}".`);
      });
      await vernieuw(it.map);
      kies(it.id);
    };
    inv.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") { e.preventDefault(); sluit(true); }
      if (e.key === "Escape") { e.preventDefault(); sluit(false); }
    });
    inv.addEventListener("blur", () => sluit(true));
    inv.addEventListener("mousedown", (e) => e.stopPropagation());
    inv.addEventListener("dblclick", (e) => e.stopPropagation());
  }

  async function hernoemMap(id) {
    const k = staat.boom && staat.boom.alle.get(String(id));
    if (!k || k.id === "0") return;
    const naam = await vraag("Map hernoemen", "Nieuwe naam", k.naam);
    if (!naam || naam === k.naam) return;
    await bezig(async () => {
      await hernoem({ id: k.id, naam: k.naam, map: true, ouder: k.ouder, bewerk: url.mapBewerk(k.id) }, naam);
      meld(`Hernoemd naar "${naam}".`);
    });
    await vernieuw(true);
  }

  async function zetZicht(items, zichtbaar) {
    const te = items.filter((i) => i.zichtbaar !== null && i.zichtbaar !== zichtbaar);
    if (!te.length) return;
    await bezig(async () => {
      for (const i of te) {
        await schakelZicht(i);
        if (i.map) staat.zicht.set(i.id, i.zichtbaar);
      }
      meld(zichtbaar ? `${te.length} item${te.length > 1 ? "s" : ""} zichtbaar gemaakt.` : `${te.length} item${te.length > 1 ? "s" : ""} verborgen.`);
    });
    tekenLijst();
    tekenBoom();
  }

  async function verwijderItems(items) {
    if (!items.length) return;
    const mappen = items.filter((i) => i.map).length;
    const wat = items.length === 1 ? `"${items[0].naam}"` : `deze ${items.length} items`;
    const ok = await bevestig(
      `${wat.charAt(0).toUpperCase() + wat.slice(1)} verwijderen?`,
      (mappen ? "Een map gaat weg met alles wat erin zit. " : "") + "Dit kan je hier niet ongedaan maken.",
      "Verwijderen");
    if (!ok) return;
    await bezig(async () => {
      let n = 0;
      for (const i of items) { await verwijder(i); n++; }
      meld(`${n} item${n > 1 ? "s" : ""} verwijderd.`);
    });
    staat.gekozen.clear();
    await vernieuw(mappen > 0);
  }

  async function verplaatsNaar(items, doel) {
    if (!items.length) return;
    let n = 0;
    await bezig(async () => {
      n = await verplaats(items, doel);
      if (n) {
        const k = staat.boom && staat.boom.alle.get(String(doel));
        meld(`${n} item${n > 1 ? "s" : ""} verplaatst naar "${k ? k.naam : "de map"}".`);
      }
    });
    if (staat.klembord && staat.klembord.soort === "knip") staat.klembord = null;
    await vernieuw(items.some((i) => i.map));
  }
  async function kopieerNaar(items, doel) {
    if (!items.length) return;
    await bezig(async () => {
      const n = await kopieer(items, doel);
      const k = staat.boom && staat.boom.alle.get(String(doel));
      meld(`${n} item${n > 1 ? "s" : ""} gekopieerd naar "${k ? k.naam : "de map"}".`);
    });
    await vernieuw(items.some((i) => i.map));
  }


  async function herschikNaar(ids, voor) {
    const nieuw = L.herschik(staat.items.map((i) => i.id), ids, voor);
    if (nieuw.join() === staat.items.map((i) => i.id).join()) return;
    // Meteen tonen; daarna bewaren en nalezen.
    staat.items = nieuw.map((id) => item(id));
    tekenLijst();
    await bezig(async () => { await post(url.volgorde(staat.map), L.volgordeBody(nieuw)); });
    await vernieuw(false);
  }

  function kiesBestanden(map) {
    const inv = map ? $(".dv-invoer-map") : $(".dv-invoer-bestand");
    inv.value = "";
    inv.dataset.doel = staat.map;
    inv.click();
  }
  for (const inv of [$(".dv-invoer-bestand"), $(".dv-invoer-map")]) {
    inv.addEventListener("change", () => {
      const items = itemsUitInvoer(inv.files || []);
      if (items.length) upload(inv.dataset.doel || staat.map, items);
    });
  }

  // ---------- kleine vensters ----------

  function venster(titel) {
    const achter = el("div", "dv-achter");
    const doos = el("div", "dv-venster");
    doos.setAttribute("role", "dialog");
    doos.setAttribute("aria-modal", "true");
    doos.setAttribute("aria-label", titel);
    doos.append(el("h2", "dv-venster__titel", titel));
    achter.append(doos);
    document.body.append(achter);
    return { achter, doos };
  }

  function vraag(titel, label, standaard) {
    return new Promise((klaar) => {
      const { achter, doos } = venster(titel);
      const lab = el("label", "dv-venster__label", label);
      const inv = el("input", "dv-venster__invoer");
      inv.value = standaard || "";
      lab.append(inv);
      const rij = el("div", "dv-venster__knoppen");
      const nee = knop("dv-knop", "Annuleren");
      const ja = knop("dv-knop dv-knop--hoofd", "OK");
      rij.append(nee, ja);
      doos.append(lab, rij);
      const sluit = (w) => { achter.remove(); klaar(w); };
      ja.addEventListener("click", () => sluit(inv.value.trim() || null));
      nee.addEventListener("click", () => sluit(null));
      achter.addEventListener("mousedown", (e) => { if (e.target === achter) sluit(null); });
      inv.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); sluit(inv.value.trim() || null); }
        if (e.key === "Escape") { e.preventDefault(); sluit(null); }
      });
      inv.focus();
      inv.select();
    });
  }

  // Een vraag met knoppen [waarde, tekst, hoofdknop?]; Escape of ernaast
  // klikken geeft null. De eerste knop krijgt de focus: dat is de veilige.
  function keuze(titel, uitleg, knoppen, gevaar) {
    return new Promise((klaar) => {
      const { achter, doos } = venster(titel);
      doos.append(el("p", "dv-venster__uitleg", uitleg));
      const rij = el("div", "dv-venster__knoppen");
      const sluit = (w) => { achter.remove(); klaar(w); };
      for (const [waarde, tekst, hoofd] of knoppen) {
        const b = knop("dv-knop" + (hoofd ? (gevaar ? " dv-knop--gevaar" : " dv-knop--hoofd") : ""), tekst);
        b.addEventListener("click", () => sluit(waarde));
        rij.append(b);
      }
      doos.append(rij);
      achter.addEventListener("mousedown", (e) => { if (e.target === achter) sluit(null); });
      doos.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); sluit(null); }
      });
      rij.firstChild.focus();
    });
  }

  const bevestig = async (titel, uitleg, actie) =>
    (await keuze(titel, uitleg, [[false, "Annuleren"], [true, actie, true]], true)) === true;

  function toonVoortgang(stop) {
    const d = el("div", "dv-voortgang");
    d.setAttribute("role", "status");
    const tekst = el("div", "dv-voortgang__tekst");
    const baan = el("div", "dv-voortgang__baan");
    const vul = el("div", "dv-voortgang__vul");
    baan.append(vul);
    baan.setAttribute("role", "progressbar");
    baan.setAttribute("aria-valuemin", "0");
    baan.setAttribute("aria-valuemax", "100");
    const af = knop("dv-knop", "Stoppen", "Stoppen na het bestand dat nu bezig is");
    af.addEventListener("click", () => { stop(); af.disabled = true; af.textContent = "Stopt na dit bestand"; });
    d.append(tekst, baan, af);
    v.append(d);
    return {
      zet(t, deel) {
        const pct = Math.max(0, Math.min(100, Math.round(deel * 100)));
        tekst.textContent = `${t} (${pct}%)`;
        vul.style.width = pct + "%";
        baan.setAttribute("aria-valuenow", String(pct));
      },
      weg() { d.remove(); },
    };
  }

  // ---------- de infokaart bij een schakelaar ----------
  //
  // Wie over een schakelaar hangt (of er met Tab op komt), krijgt na een
  // korte pauze een kaartje: hoe hij nu staat, wat dat betekent, en wat een
  // klik doet. Bij de schakelaar Verkenner ook de sneltoetsen.

  const infoEl = el("div", "dv-info");
  infoEl.id = "dv-info";
  infoEl.setAttribute("role", "tooltip");
  infoEl.hidden = true;
  document.body.append(infoEl);
  let infoTimer = null;
  let infoVan = null;

  function toonInfo(doel, { titel, regels = [], toetsen = [] }) {
    infoEl.replaceChildren(el("div", "dv-info__titel", titel));
    for (const r of regels.filter(Boolean)) infoEl.append(el("p", "dv-info__regel", r));
    if (toetsen.length) {
      const dl = el("dl", "dv-info__toetsen");
      for (const [t, uitleg] of toetsen) dl.append(el("dt", "", t), el("dd", "", uitleg));
      infoEl.append(dl);
    }
    infoEl.hidden = false;
    doel.setAttribute("aria-describedby", "dv-info");
    const b = doel.getBoundingClientRect();
    const w = infoEl.offsetWidth;
    const h = infoEl.offsetHeight;
    const onder = b.bottom + 8 + h <= innerHeight;
    infoEl.style.left = Math.max(8, Math.min(b.left + b.width / 2 - w / 2, innerWidth - w - 8)) + "px";
    infoEl.style.top = (onder ? b.bottom + 8 : Math.max(8, b.top - h - 8)) + "px";
  }

  function verbergInfo() {
    clearTimeout(infoTimer);
    infoEl.hidden = true;
    if (infoVan) infoVan.removeAttribute("aria-describedby");
    infoVan = null;
  }

  function infoBij(zone, selector, maak) {
    zone.addEventListener("mouseover", (e) => {
      const t = e.target.closest(selector);
      if (!t || t === infoVan) return;
      clearTimeout(infoTimer);
      infoTimer = setTimeout(() => { if (t.isConnected) { infoVan = t; toonInfo(t, maak(t)); } }, 400);
    });
    zone.addEventListener("mouseout", (e) => {
      const t = e.target.closest(selector);
      if (t && !t.contains(e.relatedTarget)) verbergInfo();
    });
    zone.addEventListener("focusin", (e) => {
      const t = e.target.closest(selector);
      if (t && t.matches(":focus-within") && e.target.matches(":focus-visible")) { infoVan = t; toonInfo(t, maak(t)); }
    });
    zone.addEventListener("focusout", verbergInfo);
  }
  document.addEventListener("mousedown", verbergInfo, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") verbergInfo(); }, true);
  window.addEventListener("scroll", verbergInfo, true);

  // Ligt dit item in een verborgen map? Dan vindt een leerling het niet, ook
  // als het zelf op zichtbaar staat.
  function verborgenBoven(it) {
    const keten = staat.boom ? L.pad(staat.boom, it.ouder).slice(1) : [];
    return keten.find((k) => staat.zicht.get(k.id) === false) || null;
  }

  infoBij(lijstEl, ".dv-zicht", (z) => {
    const it = item(z.dataset.zicht);
    if (!it) return { titel: "" };
    const boven = verborgenBoven(it);
    const regels = [];
    if (it.map) {
      regels.push(it.zichtbaar
        ? "Leerlingen zien deze map, en daarin alles wat zelf op zichtbaar staat."
        : "Leerlingen zien deze map niet, en dus ook niets wat erin zit, ook niet wat daar op zichtbaar staat.");
    } else {
      regels.push(it.zichtbaar ? "Leerlingen kunnen dit document openen." : "Leerlingen zien dit document niet.");
    }
    if (boven && it.zichtbaar) regels.push(`Let op: de map "${boven.naam}" erboven is verborgen, dus leerlingen vinden dit nu niet.`);
    if (it.van || it.tot) regels.push(`Alleen zichtbaar${it.van ? " vanaf " + it.van : ""}${it.tot ? " tot " + it.tot : ""}.`);
    regels.push(it.zichtbaar ? "Klik om te verbergen." : "Klik om zichtbaar te maken.");
    if (staat.gekozen.size > 1 && staat.gekozen.has(it.id)) {
      regels.push("Een klik geldt alleen voor dit item. Voor de hele selectie: rechtermuisknop.");
    }
    return { titel: it.zichtbaar ? "Zichtbaar voor leerlingen" : "Verborgen voor leerlingen", regels };
  });

  infoBij(schakel, ".dv-schakel__label", () => ({
    titel: staat.aan ? "Verkenner staat aan" : "Verkenner staat uit",
    regels: [
      "Aan: de documenten van dit vak als verkenner, met een mappenboom, slepen en een snelmenu.",
      "Uit: de gewone pagina van Smartschool.",
      "Je keuze blijft bewaard voor de volgende keer.",
    ],
    toetsen: [
      ["Dubbelklik, Enter", "openen"],
      ["Ctrl+klik, Shift+klik", "meer selecteren"],
      ["Ctrl+C, Ctrl+X, Ctrl+V", "kopiëren, knippen, plakken"],
      ["Slepen", "verplaatsen of volgorde"],
      ["Ctrl+slepen", "kopiëren"],
      ["F2", "hernoemen"],
      ["Delete", "verwijderen"],
      ["Backspace", "map omhoog"],
      ["Rechtermuisknop", "snelmenu"],
    ],
  }));

  // ---------- het snelmenu ----------

  let menuEl = null;
  function sluitMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }

  function toonMenu(x, y, regels) {
    sluitMenu();
    menuEl = el("div", "dv-menu");
    menuEl.setAttribute("role", "menu");
    for (const r of regels) {
      if (r === "-") { menuEl.append(el("div", "dv-menu__lijn")); continue; }
      const b = knop("dv-menu__item" + (r.gevaar ? " dv-menu__item--gevaar" : ""), r.tekst);
      b.setAttribute("role", "menuitem");
      if (r.toets) b.append(el("span", "dv-menu__toets", r.toets));
      b.disabled = !!r.uit;
      b.addEventListener("click", () => { sluitMenu(); r.doe(); });
      menuEl.append(b);
    }
    document.body.append(menuEl);
    const w = menuEl.offsetWidth;
    const h = menuEl.offsetHeight;
    menuEl.style.left = Math.max(4, Math.min(x, innerWidth - w - 4)) + "px";
    menuEl.style.top = Math.max(4, Math.min(y, innerHeight - h - 4)) + "px";
    menuEl.addEventListener("keydown", (e) => {
      const knoppen = [...menuEl.querySelectorAll(".dv-menu__item:not(:disabled)")];
      const i = knoppen.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); sluitMenu(); lijstEl.focus(); }
      if (e.key === "ArrowDown") { e.preventDefault(); (knoppen[i + 1] || knoppen[0]).focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); (knoppen[i - 1] || knoppen[knoppen.length - 1]).focus(); }
    });
    const eerste = menuEl.querySelector(".dv-menu__item:not(:disabled)");
    if (eerste) eerste.focus({ preventScroll: true });
  }
  document.addEventListener("mousedown", (e) => { if (menuEl && !menuEl.contains(e.target)) sluitMenu(); }, true);
  window.addEventListener("blur", sluitMenu);
  window.addEventListener("resize", sluitMenu);

  function menuVoorItems(x, y) {
    const items = gekozenItems();
    if (!items.length) return menuVoorMap(x, y, staat.map, true);
    const een = items.length === 1 ? items[0] : null;
    const bestand = een && !een.map;
    const verborgen = items.some((i) => i.zichtbaar === false);
    const zichtbaar = items.some((i) => i.zichtbaar === true);
    const regels = [];
    if (een) regels.push({ tekst: een.map ? "Openen" : "Openen in nieuw tabblad", toets: "Enter", doe: () => openItem(een) });
    if (bestand) {
      regels.push({ tekst: "Downloaden", doe: () => downloadItem(een) });
      // Word naar pdf (wordpdf/), als die functie aan staat.
      if (globalThis.KrijtjeWordDownload && /^(docx|docm)$/.test(een.mime || "")) {
        regels.push({ tekst: "Download als pdf", doe: () => wordAlsPdf(een) });
      }
      regels.push({ tekst: "Afdrukken...", uit: !globalThis.SdAfdruk, doe: () => afdrukItem(een) });
    }
    if (regels.length) regels.push("-");
    regels.push({ tekst: "Hernoemen", toets: "F2", uit: !een || !een.bewerk || /\/Documents\/File\//.test(een.bewerk), doe: () => hernoemInline(een) });
    regels.push({ tekst: "Knippen", toets: "Ctrl+X", doe: () => naarKlembord("knip", items) });
    regels.push({ tekst: "Kopiëren", toets: "Ctrl+C", doe: () => naarKlembord("kopie", items) });
    if (een && een.map) regels.push({ tekst: "Plakken in deze map", toets: "", uit: !staat.klembord, doe: () => plak(een.id) });
    regels.push("-");
    if (verborgen) regels.push({ tekst: "Zichtbaar maken voor leerlingen", doe: () => zetZicht(items, true) });
    if (zichtbaar) regels.push({ tekst: "Verbergen voor leerlingen", doe: () => zetZicht(items, false) });
    regels.push("-");
    regels.push({ tekst: "Nieuwe map", doe: () => nieuweMap(een && een.map ? een.id : staat.map) });
    regels.push({ tekst: items.length > 1 ? `Verwijderen (${items.length})` : "Verwijderen", toets: "Delete", gevaar: true, doe: () => verwijderItems(items) });
    toonMenu(x, y, regels);
  }

  function menuVoorMap(x, y, map, achtergrond) {
    map = String(map);
    const regels = [];
    if (!achtergrond) regels.push({ tekst: "Openen", doe: () => ga(map) }, "-");
    regels.push({ tekst: "Nieuwe map", doe: () => nieuweMap(map) });
    regels.push({ tekst: "Bestanden uploaden...", doe: () => { if (map !== staat.map) ga(map).then(() => kiesBestanden(false)); else kiesBestanden(false); } });
    regels.push({ tekst: "Map uploaden...", doe: () => { if (map !== staat.map) ga(map).then(() => kiesBestanden(true)); else kiesBestanden(true); } });
    regels.push({ tekst: "Plakken", toets: "Ctrl+V", uit: !staat.klembord, doe: () => plak(map) });
    if (!achtergrond && map !== "0") {
      regels.push("-", { tekst: "Hernoemen", doe: () => hernoemMap(map) });
      regels.push({
        tekst: "Verwijderen", gevaar: true, doe: () => {
          const k = staat.boom.alle.get(map);
          verwijderItems([{ id: map, naam: k.naam, map: true, ouder: k.ouder, zichtbaar: null }]).then(() => {
            if (L.ligtIn(staat.boom, staat.map, map)) ga(k.ouder);
          });
        },
      });
    }
    if (achtergrond) regels.push("-", { tekst: "Vernieuwen", doe: () => vernieuw(true) });
    toonMenu(x, y, regels);
  }

  // Knippen, kopiëren en plakken, zoals in Windows. Knippen + plakken =
  // verplaatsen (daarna is het klembord leeg); kopiëren + plakken = een kopie,
  // en dat kan meer dan eens. Het klembord is dat van de verkenner, niet dat
  // van je computer.
  function naarKlembord(soort, items) {
    if (!items.length) return;
    staat.klembord = { soort, ids: items.map((i) => i.id), items: items.slice() };
    const n = `${items.length} item${items.length > 1 ? "s" : ""}`;
    meld(`${n} ${soort === "knip" ? "geknipt" : "gekopieerd"}. Kies een map en plak met Ctrl+V.`);
    tekenLijst();
  }
  function plak(map) {
    const k = staat.klembord;
    if (!k) return;
    if (k.soort === "knip") verplaatsNaar(k.items, map);
    else kopieerNaar(k.items, map);
  }

  // ---------- muis en toetsen in de lijst ----------

  lijstEl.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (e.target.closest(".dv-zicht")) return;
    const r = e.target.closest(".dv-rij");
    if (!r) { if (!e.ctrlKey && !e.shiftKey) { staat.gekozen.clear(); werkKeuzeBij(); } return; }
    // Klikken op een item dat al gekozen is, laat de selectie staan (om te slepen).
    if (staat.gekozen.has(r.dataset.id) && !e.ctrlKey && !e.shiftKey) { r.dataset.klik = "1"; return; }
    kies(r.dataset.id, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
  });
  lijstEl.addEventListener("click", (e) => {
    const z = e.target.closest(".dv-zicht");
    if (z) {
      const it = item(z.dataset.zicht);
      if (it) zetZicht([it], !it.zichtbaar);
      return;
    }
    const r = e.target.closest(".dv-rij");
    if (r && r.dataset.klik) { delete r.dataset.klik; kies(r.dataset.id); }
  });
  lijstEl.addEventListener("dblclick", (e) => {
    if (e.target.closest(".dv-zicht")) return;
    const r = e.target.closest(".dv-rij");
    const it = r && item(r.dataset.id);
    if (it) openItem(it);
  });
  inhoudEl.addEventListener("contextmenu", (e) => {
    if (!staat.aan) return;
    e.preventDefault();
    const r = e.target.closest(".dv-rij");
    if (r && !staat.gekozen.has(r.dataset.id)) kies(r.dataset.id);
    if (!r) { staat.gekozen.clear(); werkKeuzeBij(); }
    menuVoorItems(e.clientX, e.clientY);
  });

  lijstEl.addEventListener("keydown", (e) => {
    if (!staat.aan || e.target.closest("input")) return;
    const ids = staat.items.map((i) => i.id);
    const huidig = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
    const pos = huidig ? ids.indexOf(huidig) : -1;
    const ctrl = e.ctrlKey || e.metaKey;
    const items = gekozenItems();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = Math.max(0, Math.min(ids.length - 1, pos + (e.key === "ArrowDown" ? 1 : -1)));
      if (ids[n]) kies(ids[n], { shift: e.shiftKey });
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const id = e.key === "Home" ? ids[0] : ids[ids.length - 1];
      if (id) kies(id, { shift: e.shiftKey });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items.length === 1) openItem(items[0]);
    } else if (e.key === "Backspace" || (e.altKey && e.key === "ArrowUp")) {
      e.preventDefault();
      const k = staat.boom && staat.boom.alle.get(staat.map);
      if (k && k.ouder != null) ga(k.ouder);
    } else if (e.key === "Delete") {
      e.preventDefault();
      verwijderItems(items);
    } else if (e.key === "F2") {
      e.preventDefault();
      if (items.length === 1) hernoemInline(items[0]);
    } else if (ctrl && e.key.toLowerCase() === "a") {
      e.preventDefault();
      staat.gekozen = new Set(ids);
      werkKeuzeBij();
    } else if (ctrl && e.key.toLowerCase() === "x") {
      e.preventDefault();
      naarKlembord("knip", items);
    } else if (ctrl && e.key.toLowerCase() === "c") {
      e.preventDefault();
      naarKlembord("kopie", items);
    } else if (ctrl && e.key.toLowerCase() === "v") {
      e.preventDefault();
      plak(items.length === 1 && items[0].map ? items[0].id : staat.map);
    } else if (e.key === "Escape") {
      if (staat.klembord) { staat.klembord = null; meld(""); }
      staat.gekozen.clear();
      tekenLijst();
    } else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      e.preventDefault();
      const r = huidig && document.getElementById("dv-rij-" + huidig);
      const b = (r || lijstEl).getBoundingClientRect();
      menuVoorItems(b.left + 24, b.top + Math.min(b.height, 24));
    }
  });

  // ---------- de boom en de kruimels ----------

  boomEl.addEventListener("click", (e) => {
    const p = e.target.closest("[data-pijl]");
    if (p && !p.classList.contains("dv-pijl--geen")) {
      const id = p.dataset.pijl;
      if (staat.open.has(id)) staat.open.delete(id); else staat.open.add(id);
      tekenBoom();
      return;
    }
    const k = e.target.closest(".dv-knoop");
    if (k) ga(k.dataset.map);
  });
  boomEl.addEventListener("contextmenu", (e) => {
    if (!staat.aan) return;
    const k = e.target.closest(".dv-knoop");
    if (!k) return;
    e.preventDefault();
    menuVoorMap(e.clientX, e.clientY, k.dataset.map, false);
  });
  kruimelEl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-map]");
    if (b) ga(b.dataset.map);
  });
  $(".dv-omhoog").addEventListener("click", () => {
    const k = staat.boom && staat.boom.alle.get(staat.map);
    if (k && k.ouder != null) ga(k.ouder);
  });
  $(".dv-nieuwemap").addEventListener("click", () => nieuweMap());
  $(".dv-upbestand").addEventListener("click", () => kiesBestanden(false));
  $(".dv-upmap").addEventListener("click", () => kiesBestanden(true));
  $(".dv-ververs").addEventListener("click", () => vernieuw(true));

  // ---------- slepen ----------
  //
  // Binnen de verkenner: op het midden van een map = erin verplaatsen; op de
  // boven- of onderrand van een rij = de volgorde in deze map. Op een map in de
  // boom of in het pad = erheen verplaatsen.
  // Van de computer: bestanden en hele mappen, in de map waarop je ze loslaat.

  const SOORT = "application/x-krijtje-documenten";
  let sleep = null;
  let doelEl = null;

  function wisDoel() {
    if (doelEl) doelEl.classList.remove("dv-doel", "dv-doel--voor", "dv-doel--na");
    inhoudEl.classList.remove("dv-doel");
    doelEl = null;
  }

  lijstEl.addEventListener("dragstart", (e) => {
    const r = e.target.closest && e.target.closest(".dv-rij");
    if (!r) return;
    if (!staat.gekozen.has(r.dataset.id)) kies(r.dataset.id);
    sleep = gekozenItems();
    e.dataTransfer.effectAllowed = "copyMove";
    e.dataTransfer.setData(SOORT, sleep.map((i) => i.id).join(","));
    e.dataTransfer.setData("text/plain", sleep.map((i) => i.naam).join("\n"));
    for (const i of sleep) { const x = document.getElementById("dv-rij-" + i.id); if (x) x.classList.add("dv-sleept"); }
  });
  lijstEl.addEventListener("dragend", () => {
    sleep = null;
    wisDoel();
    for (const x of lijstEl.querySelectorAll(".dv-sleept")) x.classList.remove("dv-sleept");
  });

  const vanComputer = (e) => !sleep && [...(e.dataTransfer.types || [])].includes("Files");

  // Wat gebeurt er als je hier loslaat?
  function bepaal(e) {
    const knoopEl = e.target.closest && e.target.closest(".dv-knoop, .dv-kruimel__stap");
    if (knoopEl) {
      const map = knoopEl.dataset.map;
      if (sleep && sleep.some((i) => i.map && L.ligtIn(staat.boom, map, i.id))) return null;
      return { soort: "in", map, el: knoopEl };
    }
    if (!inhoudEl.contains(e.target)) return null;
    const r = e.target.closest(".dv-rij");
    if (r) {
      const it = item(r.dataset.id);
      const b = r.getBoundingClientRect();
      const f = (e.clientY - b.top) / b.height;
      const gesleept = sleep && sleep.some((i) => i.id === it.id);
      if (it.map && !gesleept && (vanComputer(e) || (f > 0.25 && f < 0.75))) return { soort: "in", map: it.id, el: r };
      if (sleep && (e.ctrlKey || e.metaKey)) return { soort: "in", map: staat.map, el: null };
      if (sleep) return { soort: f < 0.5 ? "voor" : "na", id: it.id, el: r };
    }
    if (vanComputer(e)) return { soort: "in", map: staat.map, el: null };
    // Met Ctrl naast de rijen loslaten: een kopie in deze map.
    if (sleep && (e.ctrlKey || e.metaKey)) return { soort: "in", map: staat.map, el: null };
    return null;
  }

  function overSleep(e) {
    if (!staat.aan) return;
    const types = [...(e.dataTransfer.types || [])];
    if (!sleep && !types.includes("Files")) return;
    const d = bepaal(e);
    wisDoel();
    // Ctrl ingedrukt tijdens het slepen = kopiëren, ook naar dezelfde map.
    const kopie = sleep && (e.ctrlKey || e.metaKey);
    if (!d || (sleep && !kopie && d.soort === "in" && d.map === staat.map) || (kopie && d.soort !== "in")) {
      e.dataTransfer.dropEffect = "none";
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = sleep && !kopie ? "move" : "copy";
    if (d.el) {
      doelEl = d.el;
      d.el.classList.add(d.soort === "in" ? "dv-doel" : d.soort === "voor" ? "dv-doel--voor" : "dv-doel--na");
    } else inhoudEl.classList.add("dv-doel");
  }

  async function losLaten(e) {
    if (!staat.aan) return;
    const d = bepaal(e);
    wisDoel();
    if (!d) return;
    e.preventDefault();
    if (sleep) {
      const items = sleep;
      sleep = null;
      if (e.ctrlKey || e.metaKey) { if (d.soort === "in") await kopieerNaar(items, d.map); }
      else if (d.soort === "in") await verplaatsNaar(items, d.map);
      else {
        const ids = staat.items.map((i) => i.id);
        const pos = ids.indexOf(d.id) + (d.soort === "na" ? 1 : 0);
        const weg = new Set(items.map((i) => i.id));
        const voor = ids.slice(pos).find((i) => !weg.has(i));
        await herschikNaar(items.map((i) => i.id), voor == null ? null : voor);
      }
      return;
    }
    const entries = entriesUit(e.dataTransfer);
    const items = entries.length ? await L.itemsUitEntries(entries) : itemsUitInvoer(e.dataTransfer.files || []);
    if (items.length) await upload(d.map, items);
  }

  for (const zone of [inhoudEl, boomEl, kruimelEl]) {
    zone.addEventListener("dragover", overSleep);
    zone.addEventListener("dragenter", overSleep);
    zone.addEventListener("dragleave", (e) => { if (!zone.contains(e.relatedTarget)) wisDoel(); });
    zone.addEventListener("drop", losLaten);
  }
  // Een bestand dat net naast de verkenner valt, mag de pagina niet vervangen.
  for (const t of ["dragover", "drop"]) {
    window.addEventListener(t, (e) => {
      if (staat.aan && !sleep && [...(e.dataTransfer.types || [])].includes("Files") && !v.contains(e.target)) e.preventDefault();
    });
  }

  // ---------- aan en uit ----------

  function zetAan(aan) {
    staat.aan = aan;
    vak.checked = aan;
    document.documentElement.classList.toggle("dv-aan", aan);
    try { localStorage.setItem("dv-aan", aan ? "1" : "0"); } catch (_) { /* leeg */ }
    if (aan) {
      ga(staat.map, { geschiedenis: false });
    } else {
      sluitMenu();
      // De pagina van Smartschool toont nog de map van bij het laden; staan we
      // ergens anders (of veranderde er iets), dan laden we ze opnieuw.
      if (staat.map !== paginaMap || staat.veranderd) location.assign(url.admin(staat.map));
    }
  }
  vak.addEventListener("change", () => zetAan(vak.checked));
  let stand = "0";
  try { stand = localStorage.getItem("dv-aan") || "0"; } catch (_) { /* leeg */ }
  if (stand === "1") zetAan(true);
})();
