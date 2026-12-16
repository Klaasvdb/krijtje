// Afdrukdienst: het venster "Nieuwe afdrukopdracht" op één scherm, gedeeld.
//
// Smartschools eigen venster in het afdrukcentrum vraagt eerst het bestand,
// dan de instellingen, dan de ontvangers, en "Kopie voor mezelf" werkt er pas
// als je ook een klas of persoon kiest (zie logica.js). Hier staat alles op één
// scherm: bovenaan "Voor jezelf", daaronder je Mijn groepen om aan te vinken,
// je printinstelling in een keuzelijst, leverdatum en opmerking. Het bestand
// uploadt meteen; ondertussen vul je de rest in. Er vertrekt pas iets na de
// knop Bestellen: dit is een echte bestelling.
//
// Eén venster voor heel Krijtje: de + in het afdrukcentrum (afdrukdienst.js),
// de printerknop bij documenten en bijlagen (afdrukken/afdruk.js) en Alles als
// één PDF openen allemaal dit. `KrijtjeAfdrukVenster.open(bron)`, met bron
// leeg (zelf een pdf kiezen), {naam, url} (eerst ophalen) of {naam, blob}.
(() => {
  "use strict";
  if (window.top !== window || globalThis.KrijtjeAfdrukVenster) return;
  const L = globalThis.KrijtjeAfdrukdienst;
  if (!L) return;

  const PC = "/printing-center/api/v1";
  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };
  const svg = (pad) => `url("${location.origin}/smsc/svg/${pad}")`;
  const bewaar = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* leeg */ } };
  const lees = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };

  async function json(url, opties = {}) {
    const r = await fetch(url, {
      credentials: "same-origin",
      ...opties,
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest", ...(opties.headers || {}) },
    });
    const tekst = await r.text();
    let data = null;
    try { data = tekst ? JSON.parse(tekst) : null; } catch (_) { /* geen json */ }
    if (!r.ok) {
      const uitleg = data && (data.detail || data.title || data.message || data.error);
      throw new Error(`HTTP ${r.status}` + (uitleg ? `: ${uitleg}` : ""));
    }
    if (data === null && tekst) throw new Error("onverwacht antwoord (sessie verlopen?)");
    return data;
  }
  const post = (url, body) => json(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  const ik = L.mijnId(document.documentElement.innerHTML);
  const ss = L.school(ik);

  // ---------- gegevens ----------

  // Smartschools kiezer leest Mijn groepen via een tijdelijke selectie; die
  // maakt het afdrukcentrum zelf ook bij elk nieuw venster aan.
  let selectie = null;
  const selectieId = () => (selectie ||= post(`/privileges/api/v1/${ss}/groups/`, { usedAtLocation: "printing_center_recipients" })
    .then((s) => s.id).catch((e) => { selectie = null; throw e; }));

  async function laadGroepen() {
    const s = await selectieId();
    return L.mijnGroepen(await json(`/userselect/api/v1/getlisting/${ss}/${encodeURIComponent(s)}/mygroupparent/${ss}`));
  }
  async function leden(id) {
    const s = await selectieId();
    return L.aantalLeden(await json(`/userselect/api/v1/getlisting/${ss}/${encodeURIComponent(s)}/group/${encodeURIComponent(id)}`));
  }

  async function zoek(tekst) {
    const s = await selectieId();
    return L.gevonden(await json(`/userselect/api/v1/searchlisting/${ss}/${encodeURIComponent(s)}/own?searchString=${encodeURIComponent(tekst)}`), ik);
  }

  // Welke printinstellingen de school toelaat; die staan alleen in de pagina
  // van het afdrukcentrum, en dit venster opent ook op andere pagina's.
  let school = null;
  const schoolInstellingen = () => (school ||= fetch("/printing-center", { credentials: "same-origin" })
    .then((r) => r.text()).then((h) => L.schoolInstellingen(h)).catch(() => null)
    .then((s) => { if (!s) school = null; return s; }));

  // Uploaden zoals het afdrukcentrum: een uploadmap aanvragen en het bestand
  // erin zetten. Met XMLHttpRequest, voor de voortgang.
  function upload(bestand, voortgang) {
    let xhr = null, gestopt = false;
    const belofte = (async () => {
      const { uploadDir } = await json("/upload/api/v1/get-upload-directory");
      if (gestopt) throw new Error("gestopt");
      await new Promise((ok, nok) => {
        xhr = new XMLHttpRequest();
        xhr.open("POST", "/Upload/Upload/index");
        xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) voortgang(e.loaded / e.total); };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? ok() : nok(new Error(`uploaden gaf HTTP ${xhr.status}`)));
        xhr.onerror = () => nok(new Error("uploaden mislukt (netwerk)"));
        xhr.onabort = () => nok(new Error("gestopt"));
        const fd = new FormData();
        fd.append("file", bestand, bestand.name);
        fd.append("uploadDir", uploadDir);
        xhr.send(fd);
      });
      const aanwezig = await json(`/upload/api/v1/files/${encodeURIComponent(uploadDir)}`);
      if (!Array.isArray(aanwezig) || !aanwezig.length) throw new Error("het bestand kwam niet aan bij Smartschool");
      return uploadDir;
    })();
    return { belofte, stop: () => { gestopt = true; if (xhr) xhr.abort(); } };
  }

  // Een bestand van Smartschool ophalen (een vakdocument, een bijlage). Een
  // vakdocument zonder toegang geeft geen fout maar een foutpagina met HTTP
  // 200; een echt bestand draagt een Content-Disposition.
  async function haalBestand(url, naam) {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) throw new Error(`downloaden gaf HTTP ${r.status}`);
    const cd = r.headers.get("Content-Disposition");
    const soort = (r.headers.get("Content-Type") || "").split(";")[0];
    if (!cd && soort === "text/html") throw new Error("Smartschool gaf een pagina terug in plaats van het bestand (geen toegang?)");
    const blob = await r.blob();
    return new File([blob], L.naamUit(cd) || naam || "document.pdf", { type: blob.type });
  }
  const inAfdrukcentrum = () => location.pathname.startsWith("/printing-center");

  // ---------- slepen: heel het scherm neemt een bestand aan ----------
  //
  // Zoals Smartschools eigen dropzone (@smartschool/dropzone, dropAreaBox):
  // tijdens het slepen een doorschijnend wit vlak over alles, een dikke blauwe
  // stippelrand en bovenaan een bubbeltje "... hier loslaten om te uploaden."
  // `magNu()` zegt of dit vlak nu mag reageren; `opLos(files)` krijgt de bestanden.
  function sleepvlak(opLos, magNu = () => true) {
    let teller = 0, vlak = null;
    const bestanden = (e) => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes("Files");
    const toon = () => {
      if (vlak) return;
      vlak = el("div", "kd-sleepvlak");
      const rand = el("div", "kd-sleepvlak__rand");
      const bel = el("div", "kd-sleepvlak__bel");
      const ico = el("span", "kd-ico");
      ico.style.backgroundImage = svg("arrow_green_upload/arrow_green_upload_16x16.svg");
      bel.append(ico, el("span", "kd-sleepvlak__tekst", "Bestand hier loslaten om te uploaden."));
      rand.append(bel);
      vlak.append(rand);
      document.body.append(vlak);
    };
    const weg = () => { teller = 0; if (vlak) vlak.remove(); vlak = null; };
    const op = {
      dragenter: (e) => { if (!bestanden(e) || !magNu()) return; e.preventDefault(); teller++; toon(); },
      dragover: (e) => { if (!bestanden(e) || !magNu()) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; },
      dragleave: (e) => { if (!bestanden(e) || !vlak) return; if (--teller <= 0) weg(); },
      drop: (e) => {
        if (!bestanden(e) || !magNu()) return;
        e.preventDefault();
        e.stopPropagation();
        weg();
        const f = [...e.dataTransfer.files];
        if (f.length) opLos(f);
      },
    };
    for (const [t, f] of Object.entries(op)) document.addEventListener(t, f, true);
    return () => { for (const [t, f] of Object.entries(op)) document.removeEventListener(t, f, true); weg(); };
  }

  // ---------- het venster ----------

  // Het vakje staat rechts; aangevinkt toont het Smartschools groene vink.
  // Het echte aanvinkvak blijft (onzichtbaar) voor toetsenbord en voorlezer.
  let vakNr = 0;
  function vink(vak) {
    vak.id = "kd-vak-" + ++vakNr;
    vak.classList.add("kd-vink__vak");
    const doos = el("span", "kd-vink");
    doos.setAttribute("aria-hidden", "true");
    doos.style.setProperty("--kd-vink", svg("checkmark/checkmark_16x16.svg"));
    return [vak, doos];
  }
  function icoon(naam) {
    const s = el("span", "kd-ico");
    s.style.backgroundImage = svg(`${naam}/${naam}_16x16.svg`);
    return s;
  }
  const ster = () => icoon("star_green");

  // bron: niets (zelf kiezen), {naam, url}, {naam, blob} of {bestanden: [File]}.
  function open(bron = {}) {
    if (document.querySelector(".kd-venster")) return;
    const achter = el("div", "kv-achter");
    const venster = el("div", "kv-venster kd-venster");
    venster.setAttribute("role", "dialog");
    venster.setAttribute("aria-modal", "true");
    venster.setAttribute("aria-label", "Nieuwe afdrukopdracht");
    venster.tabIndex = -1;
    const kop = el("div", "kv-kop");
    kop.append(el("h1", "smsc-title--1", "Nieuwe afdrukopdracht"));
    const x = el("button", "btn btn--close", "×");
    x.type = "button";
    x.setAttribute("aria-label", "Sluiten");
    kop.append(x);
    const lijf = el("form", "kv-lijf kd-lijf");
    lijf.noValidate = true;
    const voet = el("div", "kv-voet");
    venster.append(kop, lijf, voet);
    achter.append(venster);
    document.body.append(achter);

    // De bestanden, elk met zijn eigen upload en straks zijn eigen opdracht:
    // {f, rij, upl: {belofte, stop}, klaar, besteld}.
    let items = [];
    let besteld = false;
    const sluit = () => {
      items.forEach((i) => { if (!i.klaar) i.upl.stop(); });
      achter.remove();
      document.removeEventListener("keydown", opEscape, true);
      losLaten();
      if ((besteld || items.some((i) => i.besteld)) && inAfdrukcentrum()) location.reload();  // de nieuwe opdracht in de lijst
    };
    const opEscape = (e) => { if (e.key === "Escape" && achter.isConnected) { e.stopPropagation(); sluit(); } };
    document.addEventListener("keydown", opEscape, true);
    x.addEventListener("click", sluit);
    achter.addEventListener("mousedown", (e) => { if (e.target === achter) sluit(); });

    // ---- de bestanden ----
    lijf.append(el("h2", "smsc-title--3", "Bestand"));
    const kiezer = el("input");
    kiezer.type = "file";
    kiezer.accept = "application/pdf,.pdf";
    kiezer.multiple = true;
    kiezer.hidden = true;
    const drop = el("div", "kd-drop");
    drop.tabIndex = 0;
    drop.setAttribute("role", "button");
    const dropIco = el("span", "kd-drop__ico");
    dropIco.style.backgroundImage = svg("arrow_green_upload/arrow_green_upload_16x16.svg");
    const dropTekst = el("span", "kd-drop__tekst");
    dropTekst.append("Sleep een of meer pdf's naar hier om te uploaden of", el("span", "kd-drop__link", "klik hier"), "om een bestand te selecteren");
    drop.append(dropIco, dropTekst);
    const bestandLijst = el("div", "kd-bestanden");
    const nogEen = el("button", "kv-link kd-bestand__nog", "Nog een bestand toevoegen");
    nogEen.type = "button";
    nogEen.hidden = true;
    // Een pil per bestand: naam, stand, balk en een knop om het weg te halen.
    function bestandRij(naam, stand) {
      const rij = el("div", "kd-bestand");
      const ico = el("span", "kd-bestand__ico");
      ico.style.backgroundImage = svg("mime_pdf/mime_pdf_24x24.svg");
      const info = el("span", "kd-bestand__info", stand);
      const balk = el("progress", "kv-voortgang kd-bestand__balk");
      balk.max = 1;
      balk.hidden = true;
      const weg = el("button", "kv-link kd-bestand__weg", "Weghalen");
      weg.type = "button";
      weg.setAttribute("aria-label", "Haal weg: " + naam);
      const midden = el("span", "kd-bestand__midden");
      midden.append(el("span", "kd-bestand__naam", naam), info, balk);
      rij.append(ico, midden, weg);
      bestandLijst.append(rij);
      return { rij, info, balk, weg };
    }
    const toonBestanden = () => {
      const iets = bestandLijst.childElementCount > 0;
      drop.hidden = iets;
      nogEen.hidden = !iets;
    };
    lijf.append(kiezer, drop, bestandLijst, nogEen);

    // ---- voor wie ----
    lijf.append(el("h2", "smsc-title--3", "Voor wie"));
    const lijst = el("div", "kv-lijst kd-wie");
    const mijRij = el("label", "kv-rij kd-rij");
    const mijVak = el("input");
    mijVak.type = "checkbox";
    mijVak.checked = lees("kd-voor-mij") !== "0";
    const mijAantal = el("input", "kd-aantal");
    mijAantal.type = "number"; mijAantal.min = "1"; mijAantal.max = "9999"; mijAantal.value = "1";
    mijAantal.setAttribute("aria-label", "Exemplaren voor jezelf");
    mijRij.append(el("span", "kd-ico"), el("span", "kv-rij__naam kd-rij__naam--mij", "Voor jezelf"), mijAantal, el("span", "kv-rij__info", "ex."), ...vink(mijVak));
    mijRij.htmlFor = mijVak.id;
    lijst.append(mijRij);
    // Mijn groepen, met de groene ster zoals in Smartschools personenkiezer.
    const groepKop = el("h3", "smsc-title--3 kd-groepkop");
    groepKop.append(ster(), el("span", "", "Mijn groepen"));
    const groepLaden = el("div", "kv-rij kv-uitleg", "Mijn groepen laden...");
    lijst.append(groepKop, groepLaden);
    lijf.append(lijst);
    const groepen = [];  // {id, naam, type, vak, aantal (input)}

    // Daaronder: zoeken naar een andere klas, groep of persoon. Wat je kiest,
    // komt als aangevinkte rij boven het zoekveld te staan.
    const anderen = el("div", "kd-zoek");
    const gekozen = el("div", "kd-zoek__gekozen");
    const zoekVeld = el("input", "kd-invoer kd-zoek__veld");
    zoekVeld.type = "search";
    zoekVeld.autocomplete = "off";
    zoekVeld.placeholder = "Zoek een andere klas, groep of leerling";
    zoekVeld.setAttribute("aria-label", zoekVeld.placeholder);
    zoekVeld.style.backgroundImage = svg("search_dark/search_dark_16x16.svg");
    const treffers = el("div", "kd-zoek__treffers");
    treffers.hidden = true;
    treffers.setAttribute("aria-live", "polite");
    anderen.append(gekozen, zoekVeld, treffers);
    lijf.append(anderen);

    // ---- printinstelling ----
    const instRij = el("label", "kv-veld");
    instRij.append(el("span", "", "Printinstelling"));
    const sel = el("select", "kd-select");
    sel.disabled = true;
    sel.append(el("option", "", "Laden..."));
    instRij.append(sel);
    const instUitleg = el("p", "kv-uitleg kd-inst-uitleg");
    const instNieuw = el("button", "kv-link kd-inst-nieuw", "Nieuwe printinstelling");
    instNieuw.type = "button";
    const instOnder = el("div", "kd-inst-onder");
    instOnder.append(instUitleg, instNieuw);
    const profiel = el("div", "kd-profiel");
    profiel.hidden = true;
    lijf.append(instRij, instOnder, profiel);
    let voorkeuren = [];
    let toegelaten = null;  // wat de school toelaat, zie L.printInstellingen

    // ---- levering en opmerking ----
    const twee = el("div", "kd-twee");
    const levRij = el("label", "kv-veld");
    levRij.append(el("span", "", "Leveren op"));
    const lev = el("input", "kd-invoer");
    lev.type = "datetime-local";
    lev.value = L.standaardLevering(new Date());
    levRij.append(lev);
    const opmRij = el("label", "kv-veld");
    opmRij.append(el("span", "", "Opmerking voor de afdrukdienst"));
    const opm = el("input", "kd-invoer");
    opm.type = "text";
    opm.placeholder = "mag leeg";
    opmRij.append(opm);
    twee.append(levRij, opmRij);
    lijf.append(twee);

    const fout = el("p", "kv-fout kd-fout");
    fout.setAttribute("role", "alert");
    lijf.append(fout);

    const annuleer = el("button", "btn btn--neutral", "Annuleren");
    annuleer.type = "button";
    annuleer.addEventListener("click", sluit);
    const bestel = el("button", "btn btn--primary", "Bestellen");
    bestel.type = "submit";
    bestel.setAttribute("form", "kd-vorm");
    lijf.id = "kd-vorm";
    voet.append(annuleer, bestel);

    // ---- gedrag ----
    const keuze = () => ({
      voorMij: mijVak.checked,
      aantalMij: mijAantal.value,
      groepen: groepen.filter((g) => g.vak.checked).map((g) => ({ id: g.id, naam: g.naam, type: g.type, aantal: g.aantal.value })),
      voorkeur: voorkeuren.find((v) => v.id === sel.value) || null,
      levering: new Date(lev.value),
      nu: new Date(),
    });
    const tel = () => {
      const k = keuze();
      const n = (k.voorMij ? +k.aantalMij || 0 : 0) + k.groepen.reduce((t, g) => t + (+g.aantal || 0), 0);
      const b = items.filter((i) => !i.besteld).length;
      bestel.textContent = n ? `Bestellen (${b > 1 ? b + " × " : ""}${n} ex.)` : "Bestellen";
    };
    mijAantal.disabled = !mijVak.checked;
    mijVak.addEventListener("change", () => { mijAantal.disabled = !mijVak.checked; bewaar("kd-voor-mij", mijVak.checked ? "1" : "0"); tel(); });
    lijf.addEventListener("input", tel);

    const haalWeg = (item) => {
      if (!item.klaar) item.upl.stop();
      items = items.filter((i) => i !== item);
      item.rij.remove();
      toonBestanden();
      tel();
    };
    const kies = (bestanden) => {
      fout.textContent = "";
      const geenPdf = [];
      for (const f of bestanden) {
        if (!L.isPdf(f.name, f.type)) { geenPdf.push(f.name); continue; }
        // Twee keer hetzelfde bestand gekozen is een vergissing, geen dubbele bestelling.
        if (items.some((i) => i.f.name === f.name && i.f.size === f.size && i.f.lastModified === f.lastModified)) continue;
        const { rij, info, balk, weg } = bestandRij(f.name, L.grootte(f.size) + " · Bezig met uploaden...");
        rij.classList.add("kd-bestand--bezig");
        balk.hidden = false;
        balk.value = 0;
        const item = { f, rij, info, weg, upl: upload(f, (p) => { balk.value = p; }), klaar: false, besteld: false };
        items.push(item);
        weg.addEventListener("click", () => { haalWeg(item); (items.length ? nogEen : drop).focus(); });
        item.upl.belofte.then(() => {
          item.klaar = true;
          info.textContent = L.grootte(f.size) + " · geüpload";
          rij.classList.replace("kd-bestand--bezig", "kd-bestand--klaar");
          balk.hidden = true;
        }, (e) => {
          if (!items.includes(item) || !achter.isConnected) return;
          haalWeg(item);
          fout.textContent = `Uploaden van ${f.name} mislukt: ${e.message}. Kies het bestand opnieuw.`;
        });
      }
      if (geenPdf.length) fout.textContent = `${geenPdf.join(", ")} ${geenPdf.length === 1 ? "is geen pdf" : "zijn geen pdf's"}. De afdrukdienst neemt alleen pdf-bestanden.`;
      toonBestanden();
      tel();
    };
    kiezer.addEventListener("change", () => { kies([...kiezer.files]); kiezer.value = ""; });
    drop.addEventListener("click", () => kiezer.click());
    drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); kiezer.click(); } });
    nogEen.addEventListener("click", () => kiezer.click());
    // Heel het scherm neemt een pdf aan, zolang het nog niet besteld is.
    const losLaten = sleepvlak(kies, () => !besteld && !bestel.disabled);

    // Voorkeuren.
    const toonInst = () => {
      const p = voorkeuren.find((x) => x.id === sel.value);
      // Wat er echt meegaat: een waarde die niet meer bestaat, is hier al vervangen.
      instUitleg.textContent = p ? L.samenvatting({ printSettings: L.printInstellingen(p, toegelaten).lijst }) : "Je hebt nog geen afdrukprofiel. Maak er hier een.";
    };
    const vulSel = (id) => {
      sel.replaceChildren(...voorkeuren.map((p) => {
        const o = el("option", "", p.name + (p.isDefault ? " (standaard)" : ""));
        o.value = p.id;
        return o;
      }));
      sel.value = id || "";
      sel.disabled = !voorkeuren.length;
      toonInst();
    };
    sel.addEventListener("change", () => { toonInst(); bewaar("kd-voorkeur", sel.value); });
    json(`${PC}/print-presets/`).then((v) => {
      voorkeuren = Array.isArray(v) ? v : [];
      vulSel(L.beginVoorkeur(voorkeuren, lees("kd-voorkeur")));
      schoolInstellingen().then((s) => { toegelaten = s; if (!besteld) toonInst(); });
    }, (e) => { sel.replaceChildren(el("option", "", "—")); instUitleg.textContent = "Kon je printinstellingen niet ophalen: " + e.message; });

    // Een nieuwe printinstelling: een afdrukprofiel in het afdrukcentrum, dus
    // ook in Smartschools eigen venster te kiezen. Vertrekt van wat gekozen staat.
    const sluitProfiel = () => { profiel.hidden = true; profiel.replaceChildren(); instNieuw.hidden = false; fout.textContent = ""; };
    instNieuw.addEventListener("click", async () => {
      instNieuw.disabled = true;
      fout.textContent = "";
      const s = toegelaten = toegelaten || await schoolInstellingen();
      instNieuw.disabled = false;
      if (!s) { fout.textContent = "Kon niet lezen welke instellingen je school toelaat. Maak het profiel in het afdrukcentrum, of probeer het later opnieuw."; return; }
      const velden = L.profielVelden(voorkeuren.find((p) => p.id === sel.value), s);
      const naamRij = el("label", "kv-veld kd-profiel__naam");
      const naam = el("input", "kd-invoer");
      naam.type = "text"; naam.maxLength = 255; naam.placeholder = "bv. Toets, recto-verso";
      naamRij.append(el("span", "", "Naam van je nieuwe printinstelling"), naam);
      const rooster = el("div", "kd-profiel__velden");
      const keuzes = {};
      for (const v of velden) {
        const r = el("label", "kv-veld");
        const k = el("select", "kd-select");
        if (!v.waarde || !v.verplicht) { const o = el("option", "", "Maak je keuze"); o.value = ""; k.append(o); }
        for (const w of v.waarden) { const o = el("option", "", w.naam); o.value = w.waarde; k.append(o); }
        k.value = v.waarde;
        keuzes[v.id] = k;
        r.append(el("span", "", v.naam), k);
        rooster.append(r);
      }
      const stdRij = el("label", "kv-optie");
      const std = el("input");
      std.type = "checkbox";
      stdRij.append(std, "Instellen als standaard");
      const weg = el("button", "btn btn--neutral", "Niet bewaren");
      weg.type = "button";
      weg.addEventListener("click", () => { sluitProfiel(); instNieuw.focus(); });
      const bewaarKnop = el("button", "btn btn--neutral", "Printinstelling bewaren");
      bewaarKnop.type = "button";
      const mis = el("p", "kv-fout kd-fout");
      mis.setAttribute("role", "alert");
      const knoppen = el("div", "kd-profiel__knoppen");
      knoppen.append(stdRij, weg, bewaarKnop);
      const bewaarProfiel = async () => {
        if (bewaarKnop.disabled) return;
        const p = { naam: naam.value, standaard: std.checked, velden, keuzes: Object.fromEntries(Object.entries(keuzes).map(([id, k]) => [id, k.value])) };
        mis.textContent = L.controleerProfiel(p) || "";
        if (mis.textContent) return;
        bewaarKnop.disabled = weg.disabled = true;
        try {
          const nieuw = await post(`${PC}/print-presets/`, L.nieuwProfiel(p, s));
          if (!nieuw || !nieuw.id) throw new Error("onverwacht antwoord van het afdrukcentrum");
          if (nieuw.isDefault) voorkeuren.forEach((x) => { x.isDefault = false; });
          voorkeuren.push(nieuw);
          bewaar("kd-voorkeur", nieuw.id);
          sluitProfiel();
          vulSel(nieuw.id);
          sel.focus();
        } catch (e) {
          mis.textContent = "Bewaren mislukt: " + e.message + ".";
          bewaarKnop.disabled = weg.disabled = false;
        }
      };
      bewaarKnop.addEventListener("click", bewaarProfiel);
      // Enter bewaart de instelling en mag hier nooit bestellen.
      naam.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); bewaarProfiel(); } });
      std.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
      [naam, rooster].forEach((x) => x.addEventListener("input", () => { mis.textContent = ""; fout.textContent = ""; }));
      profiel.replaceChildren(naamRij, rooster, knoppen, mis);
      profiel.hidden = false;
      instNieuw.hidden = true;
      naam.focus();
    });

    // Mijn groepen, met het aantal leden als beginwaarde (wat het afdrukcentrum
    // zelf ook zet); weet de kiezer dat niet, dan wat je vorige keer bestelde.
    const bijOpenen = json(`${PC}/print-jobs/`).catch(() => null);
    const vorige = bijOpenen.then((o) => L.vorigeAantallen(o));
    let misschienBesteld = false;
    // Een rij met een aantal en een vakje: een van je groepen, of wat je opzocht.
    function voegRij(g, waar, aan) {
      const rij = el("label", "kv-rij kd-rij");
      const vak = el("input");
      vak.type = "checkbox";
      vak.checked = aan;
      const aantal = el("input", "kd-aantal");
      aantal.type = "number"; aantal.min = "1"; aantal.max = "9999"; aantal.disabled = !aan;
      aantal.setAttribute("aria-label", "Exemplaren voor " + g.naam);
      rij.append(icoon(g.icoon || "star_green"), el("span", "kv-rij__naam", g.naam), aantal, el("span", "kv-rij__info", "ex."), ...vink(vak));
      // Zonder dit hoort een klik op de rij bij het aantal, het eerste veld erin.
      rij.htmlFor = vak.id;
      vak.addEventListener("change", () => {
        aantal.disabled = !vak.checked;
        if (vak.checked && !aantal.value) aantal.value = "1";
        tel();
      });
      waar.append(rij);
      groepen.push({ id: g.id, naam: g.naam, type: g.type || "group", vak, aantal });
      if (g.type === "user") { aantal.value = "1"; tel(); return; }
      let aangeraakt = false;
      aantal.addEventListener("input", () => { aangeraakt = true; });
      Promise.all([leden(g.id).catch(() => null), vorige]).then(([n, v]) => {
        if (n != null) rij.title = `${n} ${n === 1 ? "lid" : "leden"}`;
        if (!aangeraakt) aantal.value = String(n || v[g.id] || 1);
        tel();
      });
    }

    // ---- zoeken ----
    let zoekNr = 0, zoekKlok = null, eerste = null;
    const zoekLeeg = () => { zoekNr++; clearTimeout(zoekKlok); eerste = null; treffers.replaceChildren(); treffers.hidden = true; };
    const kiesTreffer = (g) => {
      const er = groepen.find((x) => x.id === g.id);
      if (er) { er.vak.checked = true; er.vak.dispatchEvent(new Event("change")); er.vak.closest(".kd-rij").scrollIntoView({ block: "nearest" }); }
      else voegRij(g, gekozen, true);
      zoekVeld.value = "";
      zoekLeeg();
      zoekVeld.focus();
    };
    const zoekNu = async () => {
      const tekst = zoekVeld.value.trim();
      const nr = ++zoekNr;
      const zin = (t, cls = "") => { eerste = null; treffers.hidden = false; treffers.replaceChildren(el("div", "kv-rij kv-uitleg " + cls, t)); };
      try {
        const lijstT = await zoek(tekst);
        if (nr !== zoekNr) return;
        if (!lijstT.length) { zin(`Niets gevonden voor "${tekst}".`); return; }
        eerste = lijstT[0];
        treffers.hidden = false;
        treffers.replaceChildren(...lijstT.slice(0, 40).map((g) => {
          const b = el("button", "kv-rij kd-treffer");
          b.type = "button";
          b.append(icoon(g.icoon), el("span", "kv-rij__naam", g.naam));
          if (g.uitleg) b.append(el("span", "kv-rij__info", g.uitleg));
          b.addEventListener("click", () => kiesTreffer(g));
          return b;
        }));
        if (lijstT.length > 40) treffers.append(el("div", "kv-rij kv-uitleg", `Nog ${lijstT.length - 40} andere; typ iets meer.`));
        treffers.scrollTop = 0;
      } catch (e) {
        if (nr === zoekNr) zin("Zoeken mislukt: " + e.message, "kv-fout");
      }
    };
    zoekVeld.addEventListener("input", () => {
      zoekLeeg();
      if (zoekVeld.value.trim().length >= 2) zoekKlok = setTimeout(zoekNu, 250);
    });
    // Enter kiest de eerste treffer en mag hier nooit bestellen.
    zoekVeld.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); if (eerste) kiesTreffer(eerste); }
      else if (e.key === "ArrowDown" && eerste) { e.preventDefault(); treffers.querySelector("button").focus(); }
    });
    treffers.addEventListener("keydown", (e) => {
      const b = e.target.closest(".kd-treffer");
      if (!b || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
      e.preventDefault();
      const naar = e.key === "ArrowDown" ? b.nextElementSibling : b.previousElementSibling || zoekVeld;
      if (naar) naar.focus();
    });

    laadGroepen().then((lijstG) => {
      groepLaden.remove();
      if (!lijstG.length) {
        lijst.append(el("div", "kv-rij kv-uitleg", "Je hebt nog geen Mijn groepen. Je maakt ze in Smartschools personenkiezer, onder Mijn groepen."));
        return;
      }
      // Zocht je er intussen al een op, dan staat die er al.
      for (const g of lijstG) if (!groepen.some((x) => x.id === g.id)) voegRij(g, lijst, false);
    }, (e) => { groepLaden.textContent = "Kon Mijn groepen niet ophalen: " + e.message; });

    lijf.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (bestel.disabled) return;
      const k = keuze();
      const inst = L.printInstellingen(k.voorkeur, toegelaten);
      k.ontbreekt = inst.ontbreekt;
      const probleem = !profiel.hidden ? "Bewaar eerst je nieuwe printinstelling, of kies Niet bewaren." : !items.some((i) => !i.besteld) ? "Kies eerst een pdf." : !ik ? "Kon je gebruikers-id niet uit de pagina lezen." : L.controleer(k);
      if (probleem) { fout.textContent = probleem; return; }
      if (misschienBesteld && !confirm("Misschien is deze opdracht al besteld: het afdrukcentrum toont een nieuwe opdracht sinds je dit venster opende. Toch nog eens bestellen?")) return;
      fout.textContent = "";
      const alles = lijf.querySelectorAll("input, select, button");
      alles.forEach((x) => { x.disabled = true; });
      bestel.disabled = true;
      annuleer.disabled = true;
      bestel.textContent = "Wachten op de upload...";
      const vrij = () => {
        alles.forEach((x) => { x.disabled = false; });
        mijAantal.disabled = !mijVak.checked;
        groepen.forEach((g) => { g.aantal.disabled = !g.vak.checked; });
        sel.disabled = !voorkeuren.length;
        bestel.disabled = false;
        annuleer.disabled = false;
        tel();
      };
      const teGaan = items.filter((i) => !i.besteld);
      // Eerst alles binnen: mislukt er een upload, dan is er nog niets besteld.
      try { await Promise.all(teGaan.map((i) => i.upl.belofte)); } catch (_) {
        if (achter.isConnected) vrij();  // de foutzin staat er al, zie kies()
        return;
      }
      let nu = null;  // het bestand dat nu besteld wordt
      try {
        const { lijst: instellingen } = L.printInstellingen(k.voorkeur, toegelaten || await schoolInstellingen());
        const redenen = [];
        for (const item of teGaan) {
          nu = item;
          bestel.textContent = teGaan.length > 1 ? `Bestellen... (${teGaan.indexOf(item) + 1} van ${teGaan.length})` : "Bestellen...";
          const antwoord = await post(`${PC}/print-jobs/`, L.opdracht({
            instellingen, uploadDir: await item.upl.belofte, levering: k.levering, opmerking: opm.value.trim(),
            ik, voorMij: k.voorMij, aantalMij: k.aantalMij, groepen: k.groepen,
          }));
          const r = L.uitzonderingen(antwoord);
          if (L.nietBesteld(antwoord)) throw Object.assign(new Error(r.join(" ")), { geweigerd: true });
          item.besteld = true;
          item.info.textContent = "Besteld";
          item.weg.remove();
          for (const z of r) if (!redenen.includes(z)) redenen.push(z);
        }
        besteld = true;
        lijf.replaceChildren();
        lijf.append(el("h2", "smsc-title--3", "Besteld"));
        const wanneer = k.levering.toLocaleString("nl-BE", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
        lijf.append(el("p", "", L.besteldZin({ naam: teGaan.length > 1 ? `elk van deze ${teGaan.length} bestanden` : teGaan[0].f.name, ...k }) + ` Te leveren ${wanneer}.`));
        if (teGaan.length > 1) { const ul = el("ul", "kd-besteld"); ul.append(...teGaan.map((i) => el("li", "", i.f.name))); lijf.append(ul); }
        if (!inAfdrukcentrum()) {
          const a = el("a", "kv-link", "Bekijk in het afdrukcentrum");
          a.href = "/printing-center";
          a.target = "_blank";
          lijf.append(a);
        }
        if (redenen.length) lijf.append(el("p", "kv-fout", "Let op: het afdrukcentrum gaf een waarschuwing. " + redenen.join(" ") + " Kijk de opdracht na in de lijst voor je opnieuw bestelt."));
        const ok = el("button", "btn btn--primary", "Sluiten");
        ok.type = "button";
        ok.addEventListener("click", sluit);
        voet.replaceChildren(ok);
        ok.focus();
      } catch (err) {
        const al = items.filter((i) => i.besteld);
        const wat = teGaan.length > 1 && nu ? " van " + nu.f.name : "";
        fout.textContent = err.geweigerd ? `Het afdrukcentrum weigerde de opdracht${wat}, er is ${wat ? "voor dat bestand " : ""}niets besteld. ${err.message}`
          : `Bestellen${wat} mislukt: ${err.message}. Er is ${wat ? "voor dat bestand " : ""}niets besteld, tenzij het afdrukcentrum het anders zegt.`;
        // Viel de verbinding weg na het bestellen? Kijk of er intussen een
        // opdracht bijkwam (buiten die van hier); dan niet zomaar een tweede.
        const lijstNu = err.geweigerd ? null : await json(`${PC}/print-jobs/`).catch(() => null);
        if (L.nieuweOpdrachten(await bijOpenen, lijstNu).length > al.length) {
          misschienBesteld = true;
          fout.textContent = `Bestellen${wat} gaf een fout (${err.message}), maar in het afdrukcentrum staat een nieuwe opdracht sinds je dit venster opende: misschien is ze toch besteld. Kijk de lijst na voor je opnieuw bestelt.`;
        }
        if (al.length) fout.textContent += ` Wel besteld: ${al.map((i) => i.f.name).join(", ")}. Bestellen doet nu alleen de rest.`;
        vrij();
      }
    });

    tel();
    if (bron.bestanden) kies(bron.bestanden);
    else if (bron.blob) {
      kies([bron.blob instanceof File && !bron.naam ? bron.blob : new File([bron.blob], bron.naam || "document.pdf", { type: bron.blob.type })]);
    } else if (bron.url) {
      const wacht = bestandRij(bron.naam || "document", "Bestand ophalen...");
      wacht.weg.remove();
      toonBestanden();
      haalBestand(bron.url, bron.naam).then((f) => { wacht.rij.remove(); if (achter.isConnected) kies([f]); }, (e) => {
        wacht.rij.remove();
        toonBestanden();
        fout.textContent = "Kon het bestand niet ophalen: " + e.message;
      });
    }
    setTimeout(() => (bron.url || bron.blob || bron.bestanden ? (mijAantal.disabled ? mijVak : mijAantal) : drop).focus(), 0);
  }


  globalThis.KrijtjeAfdrukVenster = { open, sleepvlak };
})();
