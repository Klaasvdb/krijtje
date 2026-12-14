// Krijtje, Samenvoegen: alle bestanden van een map in Documenten of van een
// uploadmap in de Uploadzone als één pdf, om te downloaden of om naar de
// afdrukdienst te sturen.
//
// Alles gebeurt in de browser. De bestanden komen van Smartschool, langs
// dezelfde adressen als de pagina zelf, en gaan nergens anders heen. De
// afdrukdienst is het venster van afdrukdienst/venster.js: daar pas, na Bestellen,
// vertrekt er iets.
//
// Wat niet in de pdf kan (Word, een kapotte pdf, geen toegang), staat met naam
// in het venster voor je samenvoegt. Er valt nooit stil een werk weg.
(async () => {
  "use strict";
  if (window.top !== window) return;
  if (!(await KrijtjeAan("samenvoegen"))) return;
  const S = globalThis.KrijtjeSamenvoegen;
  const PDFLib = globalThis.PDFLib;
  if (!S || !PDFLib) return;

  const vraag = new URLSearchParams(location.search);
  const uploadzone = vraag.get("module") === "Uploadzone";
  const documenten = !uploadzone && S.plaats(location.pathname);
  const hoofd = document.getElementById("smscMain");
  if (!hoofd) return;
  if (uploadzone ? !document.getElementById("uploadzone") : !documenten) return;
  const afdrukken = await KrijtjeAan("afdrukken");
  // Word naar pdf (wordpdf/word.js, eigen ingang in het manifest): staat het
  // aan, dan gaan Word-bestanden mee, omgezet. Pas bij gebruik opgezocht.
  const wordAan = await KrijtjeAan("wordpdf");
  if (!uploadzone) await KrijtjeAan("documenten"); // de verkenner zet zijn schakelaar eerst
  if (document.getElementById("kp-balk") || document.querySelector('[data-krijtje="pdf"]')) return;
  if (!uploadzone) globalThis.KrijtjeNieuw?.("samenvoegen"); // in de Uploadzone: de uitleg "uploadzone"

  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };
  const knop = (cls, tekst) => { const b = el("button", cls, tekst); b.type = "button"; return b; };
  const icoon = (pad) => `url("${location.origin}/smsc/${pad}")`;
  const aantal = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
  const bestanden = (n) => aantal(n, "bestand", "bestanden");
  const bladz = (n) => aantal(n, "bladzijde", "bladzijden");

  // ---------- Smartschool lezen ----------

  async function haal(url, opties = {}) {
    const r = await fetch(url, { credentials: "same-origin", ...opties });
    if (r.status === 401) throw new Error("je sessie is verlopen; meld je opnieuw aan");
    if (!r.ok) throw new Error(`Smartschool gaf HTTP ${r.status}`);
    return r;
  }

  // Een lijst: { titel, werken: [{ groep, naam, url, reden }], submappen, leeg }.
  // `reden` zonder url: dit staat er wel, maar kan niet opgehaald worden.
  // `leeg`: leerlingen die niets indienden.

  // --- Documenten ---

  async function documentMap(p, map, groep, uit, diep, signal) {
    const pad = `/Documents/${p.beheer ? "Admin/Index" : "Index/Index"}/courseID/${p.course}/parentID/${map}/ssID/${p.ss}`;
    const html = await (await haal(pad, { signal })).text();
    const D = globalThis.DocLogica; // documenten/logica.js, geladen op elke Documentenpagina
    const goed = p.beheer ? D.isMappagina(html) : S.isGewonePagina(html);
    if (!goed) throw new Error("Smartschool gaf geen mappagina terug (geen toegang, of sessie verlopen?)");
    const rijen = p.beheer ? D.rijen(html) : S.gewoneRijen(html);
    for (const r of rijen) {
      const naam = r.naam || "(zonder naam)";
      if (!r.map) {
        const url = r.download || (p.beheer ? `/Documents/Download/Index/htm/0/courseID/${p.course}/docID/${r.id}/ssID/${p.ss}` : "");
        uit.werken.push({ groep, naam, url, reden: url ? "" : "geen bestand om op te halen (een webpagina?)" });
      } else if (diep) {
        const sub = groep ? groep + " › " + naam : naam;
        try { await documentMap(p, r.id, sub, uit, diep, signal); } catch (e) {
          if (signal.aborted) throw e;
          uit.werken.push({ groep: "", naam: sub + " (hele map)", url: "", reden: "kon de map niet lezen: " + e.message });
        }
      } else uit.submappen.push(naam);
    }
  }

  const documentBron = {
    plek: () => S.plaats(location.pathname),
    async lijst(p, diep, signal) {
      const uit = { titel: "", werken: [], submappen: [], leeg: [] };
      await documentMap(p, p.map, "", uit, diep, signal);
      uit.titel = titelDocumenten();
      return uit;
    },
  };

  // De naam van de map: uit het pad van de verkenner, anders uit het kruimelpad.
  function titelDocumenten() {
    const aan = document.documentElement.classList.contains("dv-aan");
    const stap = [...document.querySelectorAll(aan ? ".dv-kruimel__stap" : ".smsc_cm_breadcrumb .breadcrumb_url")].pop();
    return (stap && S.schoon(stap.innerHTML)) || "Documenten";
  }

  // --- Uploadzone ---

  const FORM = { "X-Requested-With": "XMLHttpRequest", "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" };

  async function boom(p, knoop, signal) {
    const t = await (await haal(`/?module=Uploadzone&file=tree&ssID=${p.ss}&courseID=${p.course}`, {
      method: "POST", headers: FORM, body: new URLSearchParams({ id: knoop }), signal,
    })).text();
    const k = S.knopen(t);
    if (!k) throw new Error("kon de boom van de Uploadzone niet lezen (sessie verlopen?)");
    return k;
  }

  // Alle leerlingen onder een uploadmap. Wordt er per groep ingediend, dan zit
  // daar nog een laag tussen. Een knoop die we niet kennen, telt als fout.
  async function indieners(p, knoop, signal, diepte = 0) {
    const uit = [];
    for (const k of await boom(p, knoop, signal)) {
      if (k.soort === "user") uit.push(k);
      else if (k.soort === "group" && diepte < 4) uit.push(...await indieners(p, k.id, signal, diepte + 1));
      else uit.push({ naam: k.naam || k.id, onbekend: true });
    }
    return uit;
  }

  async function leerlingPagina(k, signal) {
    if (k.onbekend) throw new Error("onbekend onderdeel in de boom");
    const t = await (await haal("/?module=Uploadzone&file=dispatcher&function=dispatcher", {
      method: "POST", headers: FORM, body: new URLSearchParams({ command: S.paginaCommando(k.klik, k.id) }), signal,
    })).text();
    const html = S.laadpagina(t);
    if (html == null) throw new Error("onverwacht antwoord van de Uploadzone");
    return S.ingediend(html);
  }

  const uploadBron = {
    // De pagina van de gekozen uploadmap (of leerling) draagt deze verborgen velden.
    plek() {
      const v = (n) => (document.getElementById("formval_" + n) || {}).value || "";
      return v("mapID") ? { map: v("mapID"), course: v("courseID"), ss: v("ssID") } : null;
    },
    async lijst(p, diep, signal, stap) {
      const uit = { titel: "", werken: [], submappen: [], leeg: [] };
      const link = document.querySelector(`#uploadmap_${CSS.escape(p.map)} > a`);
      uit.titel = (link && link.textContent.trim()) || "Uploadmap";
      const wie = await indieners(p, "uploadmap_" + p.map, signal);
      let n = 0;
      const paginas = new Map();
      await parallel(wie, 3, async (k) => {
        try { paginas.set(k, await leerlingPagina(k, signal)); } catch (e) {
          if (signal.aborted) throw e;
          paginas.set(k, e);
        }
        stap(`Leerlingen nakijken: ${++n} van ${wie.length}`);
      });
      const gezien = new Map();
      for (const k of wie) {
        const pag = paginas.get(k);
        if (pag instanceof Error) {
          uit.werken.push({ groep: k.naam, naam: "alle bestanden", url: "", reden: "kon de bestanden niet opvragen: " + pag.message });
          continue;
        }
        if (!pag.werken.length && pag.aantal === 0) { uit.leeg.push(k.naam); continue; }
        for (const w of pag.werken) {
          // Een groepswerk kan bij elk lid staan: één keer is genoeg.
          const al = gezien.get(w.id);
          if (al) { if (!al.groep.split(", ").includes(k.naam)) al.groep += ", " + k.naam; continue; }
          const nieuw = { groep: k.naam, naam: w.naam, url: w.url, reden: "" };
          gezien.set(w.id, nieuw);
          uit.werken.push(nieuw);
        }
        if (pag.aantal !== pag.werken.length) {
          uit.werken.push({
            groep: k.naam, naam: "kijk na in Smartschool", url: "",
            reden: pag.aantal === null ? "Krijtje herkende deze pagina niet helemaal"
              : `Smartschool telt ${bestanden(pag.aantal)}, Krijtje vond er ${pag.werken.length}`,
          });
        }
      }
      return uit;
    },
  };

  const bron = uploadzone ? uploadBron : documentBron;

  async function parallel(lijst, n, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, lijst.length) }, async () => { while (i < lijst.length) await fn(lijst[i++]); }));
  }

  // ---------- één werk ophalen en nakijken ----------

  // Elke foto wordt een rechtopstaande jpeg: createImageBitmap past de
  // draaiing van een telefoonfoto (EXIF) toe, en 2400 punten is op A4 ruim
  // genoeg om te drukken.
  const ZIJDE = 2400;
  async function naarJpeg(blob) {
    const beeld = await createImageBitmap(blob, { imageOrientation: "from-image" });
    try {
      const s = Math.min(1, ZIJDE / Math.max(beeld.width, beeld.height));
      const doek = new OffscreenCanvas(Math.max(1, Math.round(beeld.width * s)), Math.max(1, Math.round(beeld.height * s)));
      const t = doek.getContext("2d");
      t.fillStyle = "#fff"; // doorzichtig wordt wit, niet zwart
      t.fillRect(0, 0, doek.width, doek.height);
      t.drawImage(beeld, 0, 0, doek.width, doek.height);
      return await doek.convertToBlob({ type: "image/jpeg", quality: 0.88 });
    } finally { beeld.close(); }
  }

  async function haalWerk(w, signal) {
    const mislukt = (tekst) => { w.opnieuw = true; return new Error(tekst); };
    let r;
    try { r = await haal(w.url, { signal }); } catch (e) { throw mislukt("ophalen mislukt: " + e.message); }
    const kop = r.headers.get("Content-Disposition");
    // Zonder toegang geeft Smartschool een pagina met HTTP 200, geen fout.
    if (!kop && /^text\/html/i.test(r.headers.get("Content-Type") || "")) {
      throw mislukt("geen toegang: Smartschool gaf een pagina in plaats van het bestand");
    }
    let blob;
    try { blob = await r.blob(); } catch (_) { throw mislukt("ophalen afgebroken"); }
    w.bestand = S.naamUit(kop);
    if (!blob.size) throw mislukt("leeg bestand");
    return blob;
  }

  // Nakijken is rekenwerk: een voor een, met tussenin tijd voor de pagina.
  // Geen setTimeout: die staat in een tabblad op de achtergrond bijna stil.
  let rij = Promise.resolve();
  const omDeBeurt = (fn) => { const p = rij.then(fn); rij = p.catch(() => {}); return p; };
  const adem = () => new Promise((ok) => {
    const k = new MessageChannel();
    k.port1.onmessage = () => { k.port1.close(); ok(); };
    k.port2.postMessage(0);
  });

  async function bereid(w, signal) {
    w.staat = "bezig"; w.reden = ""; w.opnieuw = false;
    try {
      const blob = await haalWerk(w, signal);
      const soort = S.soort(new Uint8Array(await blob.slice(0, 1024).arrayBuffer()));
      await omDeBeurt(async () => {
        if (signal.aborted) throw new Error("gestopt");
        await adem();
        if (soort === "pdf") {
          const { paginas, waarschuwing } = await S.bekijkPdf(PDFLib, new Uint8Array(await blob.arrayBuffer()));
          Object.assign(w, { soort: "pdf", blob, paginas, waarschuwing });
        } else if (S.BEELD.has(soort)) {
          let jpeg;
          try { jpeg = await naarJpeg(blob); } catch (_) {
            throw new Error(soort === "heic" ? S.redenNiet("heic") : "kapotte foto");
          }
          Object.assign(w, { soort: "foto", blob: jpeg, paginas: 1, waarschuwing: "" });
        } else if (wordAan && globalThis.KrijtjeWord && globalThis.KrijtjeWord.isDocx(new Uint8Array(await blob.slice(0, 4).arrayBuffer()), w.bestand || w.naam)) {
          let pdf;
          try { pdf = await globalThis.KrijtjeWord.naarPdf(PDFLib, new Uint8Array(await blob.arrayBuffer())); } catch (e) {
            throw new Error("Word-document, omzetten lukte niet: " + (e.message || e));
          }
          const { paginas } = await S.bekijkPdf(PDFLib, pdf);
          Object.assign(w, { soort: "pdf", blob: new Blob([pdf], { type: "application/pdf" }), paginas, waarschuwing: "omgezet uit Word, de opmaak kan wat afwijken" });
        } else throw new Error(S.redenNiet(soort, w.bestand || w.naam));
      });
      w.staat = "goed";
    } catch (e) {
      w.staat = "fout";
      w.reden = e.message || String(e);
    }
  }

  // ---------- het venster ----------

  function venster(titel) {
    const achter = el("div", "kv-achter");
    const v = el("div", "kv-venster");
    v.setAttribute("role", "dialog");
    v.setAttribute("aria-modal", "true");
    v.setAttribute("aria-label", titel);
    v.tabIndex = -1;
    const kop = el("div", "kv-kop");
    const x = knop("btn btn--close", "×");
    x.setAttribute("aria-label", "Sluiten");
    kop.append(el("h2", "smsc-title--1", titel), x);
    const lijf = el("div", "kv-lijf");
    const voet = el("div", "kv-voet");
    v.append(kop, lijf, voet);
    achter.append(v);
    document.body.append(achter);
    const af = new AbortController();
    const sluit = () => { af.abort(); achter.remove(); };
    x.addEventListener("click", sluit);
    // Een klik ernaast sluit niet: dan ben je al het ophalen kwijt.
    achter.addEventListener("keydown", (e) => {
      e.stopPropagation(); // de sneltoetsen van de pagina zwijgen
      if (e.key === "Escape") sluit();
    });
    v.focus();
    return { lijf, voet, sluit, signal: af.signal };
  }

  const onthoud = (sleutel, stand) => { try { localStorage.setItem(sleutel, stand); } catch (_) { /* leeg */ } };
  const wist = (sleutel, anders) => { try { return localStorage.getItem(sleutel) || anders; } catch (_) { return anders; } };

  function open(doel) {
    const plek = bron.plek();
    if (!plek) return;
    const naarDruk = doel === "druk";
    const { lijf, voet, sluit, signal } = venster(naarDruk ? "Verstuur naar afdrukdienst" : "Download alles als één PDF");

    const mapNaam = el("div", "kp-map");
    const balk = el("progress", "kv-voortgang");
    balk.max = 1;
    balk.value = 0;
    const stand = el("div", "kp-stand");
    stand.setAttribute("aria-live", "polite");
    const mis = el("div", "kp-mis");
    mis.hidden = true;
    const lijst = el("div", "kv-lijst");
    const leeg = el("details", "kp-leeg");
    leeg.hidden = true;

    const opties = el("div", "kp-opties");
    const vinkje = (tekst, aan) => {
      const l = el("label", "kv-optie");
      const i = el("input");
      i.type = "checkbox";
      i.checked = aan;
      l.append(i, el("span", "", tekst));
      opties.append(l);
      return { l, i, t: l.lastChild };
    };
    const nieuwBlad = vinkje(`${uploadzone ? "Elke leerling" : "Elk bestand"} begint op een nieuw blad (voor dubbelzijdig afdrukken)`, wist("kp-nieuwblad", "1") === "1");
    const sub = vinkje("", false);
    sub.l.hidden = true;
    const volg = el("label", "kv-optie");
    const kies = el("select");
    for (const [w, t] of [["naam", uploadzone ? "naam van de leerling" : "naam"], ["map", "zoals in Smartschool"]]) {
      const o = el("option", "", t);
      o.value = w;
      kies.append(o);
    }
    const volgSleutel = "kp-volgorde-" + (uploadzone ? "uz" : "doc");
    kies.value = wist(volgSleutel, "naam") === "map" ? "map" : "naam";
    volg.append(el("span", "", "Volgorde:"), kies);
    opties.append(volg);

    lijf.append(mapNaam, balk, stand, mis, lijst, leeg, opties);
    const annuleer = knop("btn btn--neutral", "Annuleren");
    const ga = knop("btn btn--primary", "Even geduld...");
    ga.disabled = true;
    voet.append(annuleer, ga);
    annuleer.addEventListener("click", sluit);

    let alles = null;   // wat bron.lijst gaf
    let klaar = false;  // alles opgehaald en nagekeken
    let bezig = false;  // aan het samenvoegen
    let ronde = 0;
    const oud = new Map(); // url -> werk, zodat submappen erbij niet alles opnieuw ophaalt

    const gekozen = () => S.sorteer(alles.werken.filter((w) => w.staat === "goed" && !w.uit), kies.value);
    const samen = (w) => (uploadzone ? w.groep : ""); // werk van één leerling loopt door
    const toonNaam = (w) => (w.groep ? w.groep + ": " : "") + w.naam;

    function tekenKnop() {
      for (const i of opties.querySelectorAll("input, select")) i.disabled = bezig;
      if (!klaar) sub.i.disabled = true;
      const g = klaar ? gekozen() : [];
      ga.disabled = !klaar || bezig || !g.length;
      if (!klaar) ga.textContent = "Even geduld...";
      if (!klaar || bezig) return;
      const fout = alles.werken.filter((w) => w.staat === "fout").length;
      const wat = naarDruk ? "Verder naar afdrukdienst" : "Download PDF";
      ga.textContent = fout && g.length ? `${wat} zonder ${fout === 1 ? "dat bestand" : `die ${fout}`}` : wat;
      const uitgevinkt = alles.werken.filter((w) => w.uit).length;
      stand.classList.remove("kv-fout");
      stand.textContent = !alles.werken.length ? "Hier staan geen bestanden."
        : `${bestanden(g.length)} in de pdf, samen ${bladz(S.totaal(g.map((w) => w.paginas), nieuwBlad.i.checked, g.map(samen)))}.` +
          (uitgevinkt ? ` ${uitgevinkt} uitgevinkt.` : "");
    }

    function tekenMis() {
      const fout = alles.werken.filter((w) => w.staat === "fout");
      mis.hidden = !fout.length;
      mis.replaceChildren();
      if (!fout.length) return;
      mis.append(el("h3", "smsc-title--3", fout.length === 1 ? "1 bestand kan niet mee in de pdf" : `${fout.length} bestanden kunnen niet mee in de pdf`));
      const ul = el("ul");
      for (const w of S.sorteer(fout, "naam")) {
        const li = el("li");
        li.append(el("span", "kp-mis__naam", toonNaam(w)), el("span", "kp-mis__reden", w.reden));
        if (w.url) {
          const a = el("a", "kv-link", "apart downloaden");
          a.href = w.url;
          a.target = "_blank";
          a.rel = "noopener";
          li.append(a);
        }
        ul.append(li);
      }
      mis.append(ul);
      if (klaar && !bezig && fout.some((w) => w.opnieuw)) {
        const o = knop("kv-link kp-opnieuw", "Opnieuw proberen");
        o.addEventListener("click", () => verwerk(fout.filter((w) => w.opnieuw)));
        mis.append(o);
      }
    }

    function tekenLijst() {
      const hoogte = lijst.scrollTop;
      lijst.replaceChildren();
      for (const w of S.sorteer(alles.werken.filter((x) => x.staat === "goed"), kies.value)) {
        const l = el("label", "kv-rij" + (w.uit ? " kv-rij--uit" : ""));
        const i = el("input");
        i.type = "checkbox";
        i.checked = !w.uit;
        i.disabled = bezig;
        i.addEventListener("change", () => { w.uit = !i.checked; l.classList.toggle("kv-rij--uit", w.uit); tekenKnop(); });
        const naam = el("span", "kv-rij__naam");
        if (w.groep) naam.append(el("b", "", w.groep), " ");
        naam.append(w.naam);
        l.append(i, naam);
        if (w.waarschuwing) l.append(el("span", "kv-rij__info", "let op: " + w.waarschuwing));
        l.append(el("span", "kv-rij__info", w.soort === "foto" ? "foto" : w.paginas + " blz."));
        lijst.append(l);
      }
      lijst.hidden = !lijst.children.length;
      lijst.scrollTop = hoogte;
    }

    function teken() { tekenMis(); tekenLijst(); tekenKnop(); }

    async function verwerk(werken) {
      const nr = ++ronde;
      klaar = false;
      balk.hidden = false;
      tekenKnop();
      let n = 0;
      const tel = () => {
        balk.value = werken.length ? n / werken.length : 1;
        stand.textContent = `Bestanden ophalen: ${n} van ${werken.length}`;
      };
      tel();
      await parallel(werken, 3, async (w) => {
        if (signal.aborted || nr !== ronde) return;
        await bereid(w, signal);
        n++;
        if (nr === ronde && !signal.aborted) { tel(); tekenMis(); tekenLijst(); }
      });
      if (signal.aborted || nr !== ronde) return;
      klaar = true;
      balk.hidden = true;
      teken();
    }

    async function begin() {
      const nr = ++ronde;
      klaar = false;
      alles = { werken: [], submappen: [], leeg: [] };
      teken();
      balk.hidden = false;
      balk.value = 0;
      stand.textContent = "Map lezen...";
      try {
        const l = await bron.lijst(plek, sub.i.checked, signal, (t) => { if (nr === ronde) stand.textContent = t; });
        if (signal.aborted || nr !== ronde) return;
        // Wat al opgehaald is, houden we.
        l.werken = l.werken.map((w) => (w.url && oud.get(w.url)) || w);
        for (const w of l.werken) { if (w.url) oud.set(w.url, w); else w.staat = "fout"; }
        alles = l;
      } catch (e) {
        if (signal.aborted || nr !== ronde) return;
        balk.hidden = true;
        stand.textContent = "Kon de map niet lezen: " + e.message;
        stand.classList.add("kv-fout");
        return;
      }
      mapNaam.textContent = alles.titel;
      if (alles.submappen.length) {
        sub.l.hidden = false;
        sub.t.textContent = `Ook de submappen (${alles.submappen.join(", ")}): die zitten er nu niet in`;
      } else if (sub.i.checked) sub.t.textContent = "Ook de submappen";
      leeg.hidden = !alles.leeg.length;
      leeg.replaceChildren(
        el("summary", "", `${aantal(alles.leeg.length, "leerling", "leerlingen")} zonder ingediend bestand`),
        el("div", "", alles.leeg.join(", ")));
      await verwerk(alles.werken.filter((w) => w.url && w.staat !== "goed"));
    }

    nieuwBlad.i.addEventListener("change", () => { onthoud("kp-nieuwblad", nieuwBlad.i.checked ? "1" : "0"); tekenKnop(); });
    kies.addEventListener("change", () => { onthoud(volgSleutel, kies.value); tekenLijst(); });
    sub.i.addEventListener("change", begin);

    ga.addEventListener("click", async () => {
      if (ga.disabled) return;
      const werken = gekozen();
      bezig = true;
      teken();
      ga.textContent = "Samenvoegen...";
      balk.hidden = false;
      let fout = null, naam = "";
      try {
        const bytes = await S.voegSamen(PDFLib, werken.map((w) => ({
          naam: toonNaam(w), soort: w.soort, paginas: w.paginas, samen: samen(w),
          bytes: async () => new Uint8Array(await w.blob.arrayBuffer()),
        })), {
          nieuwBlad: nieuwBlad.i.checked, titel: alles.titel,
          voortgang: async (i) => {
            if (signal.aborted) throw new Error("gestopt");
            balk.value = i / werken.length;
            stand.textContent = `Samenvoegen: ${i + 1} van ${werken.length}`;
            await adem();
          },
        });
        if (signal.aborted) return;
        naam = S.veiligeNaam(alles.titel) + ".pdf";
        const blob = new Blob([bytes], { type: "application/pdf" });
        if (naarDruk) {
          if (!globalThis.SdAfdruk) throw new Error("Stuur naar Afdrukdienst is niet geladen; herlaad de pagina");
          sluit();
          globalThis.SdAfdruk.open({ naam, blob });
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = el("a");
        a.href = url;
        a.download = naam;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (e) {
        if (signal.aborted) return;
        fout = e;
      }
      bezig = false;
      balk.hidden = true;
      teken();
      if (fout) {
        stand.textContent = "Samenvoegen mislukt, er is geen pdf gemaakt. " + (fout.message || fout);
        stand.classList.add("kv-fout");
      } else {
        stand.textContent = `Gedownload: ${naam}`;
        annuleer.textContent = "Sluiten";
      }
    });

    begin();
  }

  // ---------- de knoppen ----------
  //
  // In de Uploadzone als symbolen in Smartschools werkbalk (de middenbalk
  // naast de boom), achter Downloaden, zoals de gebruiker het wil. Die werkbalk
  // stijlt elk div erin zelf (.toolbar-buttons div, div div): 30 op 28, het
  // icoon in het midden. Elders (Documenten), of als die werkbalk er niet is,
  // als knoppen linksboven.

  const werkbalk = uploadzone ? document.getElementById("toolbarButtons") : null;
  const knoppen = [];

  const balkKnop = (titel, ico, doel) => {
    const b = el("div");
    b.title = titel;
    b.setAttribute("role", "button");
    b.setAttribute("aria-label", titel);
    b.tabIndex = 0;
    b.dataset.krijtje = doel;
    const i = el("div", "icon");
    i.style.backgroundImage = icoon(ico + "_24x24" + (ico.startsWith("svg/") ? ".svg" : ".png"));
    b.append(i);
    b.addEventListener("click", () => open(doel));
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(doel); } });
    const na = [...werkbalk.querySelectorAll("[data-krijtje]")].pop() || document.getElementById("toolbarDownload");
    if (na && na.parentElement === werkbalk) na.after(b); else werkbalk.append(b);
    return b;
  };

  const groep = el("div", "kv-knoppen");
  groep.id = "kp-balk";
  const startKnop = (tekst, ico, doel) => {
    const b = knop("btn btn--neutral", "");
    const i = el("span", "kv-ico");
    i.style.backgroundImage = icoon(ico + "_16x16" + (ico.startsWith("svg/") ? ".svg" : ".png"));
    b.append(i, el("span", "", tekst));
    b.addEventListener("click", () => open(doel));
    groep.append(b);
    return b;
  };

  const maak = werkbalk ? balkKnop : startKnop;
  knoppen.push(maak("Download alles als één PDF bestand", "img/mime_pdf/mime_pdf", "pdf"));
  if (afdrukken) knoppen.push(maak("Verstuur naar afdrukdienst", "svg/printer/printer", "druk"));

  if (!werkbalk) {
    // Staat de schakelaar van de verkenner er, dan ernaast; anders op die plek.
    const schakel = document.getElementById("dv-schakel");
    if (schakel) { schakel.classList.add("kp-naast"); schakel.append(groep); } else hoofd.prepend(groep);
  }

  if (uploadzone) {
    const kijk = () => {
      const uit = !uploadBron.plek();
      for (const b of knoppen) {
        // In de werkbalk zoals Smartschools eigen knoppen daar: alleen te zien als er iets gekozen is.
        if (werkbalk) b.style.display = uit ? "none" : "block";
        else { b.disabled = uit; b.title = uit ? "Klik eerst een uploadmap aan" : ""; }
      }
    };
    new MutationObserver(kijk).observe(document.getElementById("uploadzone"), { childList: true, subtree: true });
    kijk();
  }
})();
