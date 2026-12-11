// Krijtje, Herinnering: in de Uploadzone iedereen die nog niets indiende een
// Smartschool-bericht sturen.
//
// Eerst staat alles in beeld: de klassen, de ontvangers met naam en de tekst,
// die je kan aanpassen. Er vertrekt pas iets na een klik op Versturen. Elke
// leerling krijgt een eigen bericht, via Smartschools eigen opstelvenster
// (zie logica.js), van jouw account; voor elk bericht telt Krijtje na dat er
// precies één ontvanger is.
(async () => {
  "use strict";
  if (window.top !== window) return;
  if (!(await KrijtjeAan("herinnering"))) return;
  const L = globalThis.KrijtjeHerinnering;
  const S = globalThis.KrijtjeSamenvoegen; // de boom van de Uploadzone lezen
  if (!L || !S) return;
  const hoofd = document.getElementById("smscMain");
  const zone = document.getElementById("uploadzone");
  if (!hoofd || !zone) return;
  // Alleen voor wie de uploadmappen beheert: de leerkracht.
  if (!document.querySelector('a[href*="editUploadMap"]')) return;
  if (document.getElementById("kh-start") || document.querySelector('[data-krijtje="herinnering"]')) return;

  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };
  const knop = (cls, tekst) => { const b = el("button", cls, tekst); b.type = "button"; return b; };
  const aantal = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
  const leerlingen = (n) => aantal(n, "leerling", "leerlingen");
  const berichten = (n) => aantal(n, "bericht", "berichten");

  // ---------- Smartschool lezen ----------

  const FORM = { "X-Requested-With": "XMLHttpRequest", "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" };

  async function haal(url, opties = {}) {
    const r = await fetch(url, { credentials: "same-origin", ...opties });
    if (r.status === 401) throw new Error("je sessie is verlopen; meld je opnieuw aan");
    if (!r.ok) throw new Error(`Smartschool gaf HTTP ${r.status}`);
    return r;
  }

  const plek = () => {
    const v = (n) => (document.getElementById("formval_" + n) || {}).value || "";
    return v("mapID") ? { map: v("mapID"), course: v("courseID"), ss: v("ssID") } : null;
  };

  async function boom(p, knoop, signal) {
    const t = await (await haal(`/?module=Uploadzone&file=tree&ssID=${p.ss}&courseID=${p.course}`, {
      method: "POST", headers: FORM, body: new URLSearchParams({ id: knoop }), signal,
    })).text();
    const k = S.knopen(t);
    if (!k) throw new Error("kon de boom van de Uploadzone niet lezen (sessie verlopen?)");
    return k;
  }

  async function aantalBestanden(k, signal) {
    const t = await (await haal("/?module=Uploadzone&file=dispatcher&function=dispatcher", {
      method: "POST", headers: FORM, body: new URLSearchParams({ command: S.paginaCommando(k.klik, k.id) }), signal,
    })).text();
    const html = S.laadpagina(t);
    if (html == null) throw new Error("onverwacht antwoord van de Uploadzone");
    const a = S.ingediend(html).aantal;
    if (a == null) throw new Error("Krijtje herkende de pagina van een leerling niet");
    return a;
  }

  // Wie in de boom minstens één bestand heeft. Een leerling met bestanden
  // heeft een vierkantje in zijn icoon (blauw of rood, rood is nieuw); wie de
  // boom zonder vierkantje toont, kijken we na op zijn pagina. Zo opent
  // Krijtje geen pagina's met nieuwe bestanden, en blijven die rood.
  async function indieners(p, signal, stap) {
    const ja = new Set();
    const nakijken = [];
    const loop = async (id, diepte) => {
      for (const k of await boom(p, id, signal)) {
        const wie = L.boomLeerling(k.id);
        if (k.soort === "user" && wie) {
          if (L.heeftBestanden(k.icoon) === true) ja.add(wie.sleutel);
          else nakijken.push({ k, wie });
        } else if (k.soort === "group" && diepte < 4) await loop(k.id, diepte + 1);
      }
    };
    await loop("uploadmap_" + p.map, 0);
    let n = 0;
    for (const { k, wie } of nakijken) {
      stap(`Uploadzone nakijken: ${++n} van ${nakijken.length}`);
      if ((await aantalBestanden(k, signal)) > 0) ja.add(wie.sleutel);
    }
    return ja;
  }

  async function ledenVanHetVak(p, signal) {
    const r = await haal(`/classmates/api/v1/courses/${p.ss}/${p.course}/overview`, { signal, headers: { Accept: "application/json" } });
    let j;
    try { j = await r.json(); } catch (_) { throw new Error("kon de leerlingen van het vak niet lezen"); }
    return L.leden(j);
  }

  // ---------- één bericht, via Smartschools eigen opstelvenster ----------

  const OPSTEL = "/?module=Messages&file=composeMessage&boxType=inbox&composeType=0";

  async function verstuur(l, onderwerp, tekst, signal) {
    const html = await (await haal(OPSTEL, { signal })).text();
    const verborgen = L.verborgenVelden(html);
    const velden = L.verstuurVelden(verborgen, onderwerp, tekst); // gooit als het geen nieuw bericht is
    const zoek = "/?module=Messages&file=searchUsers&function=";
    const URLF = { "Content-Type": "application/x-www-form-urlencoded" };
    await haal(zoek + "addUserToSelected", { method: "POST", headers: URLF, body: L.ontvanger(l, verborgen.uniqueUsc), signal });
    const t = L.telling(await (await haal(zoek + "countUsers", {
      method: "POST", headers: URLF, body: new URLSearchParams({ uniqueUsc: verborgen.uniqueUsc }), signal,
    })).text());
    if (!L.preciesEen(t)) throw new Error("het opstelvenster heeft niet precies één ontvanger; er is niets verstuurd");
    if (signal.aborted) throw new Error("gestopt");
    const fd = new FormData();
    for (const [k, v] of Object.entries(velden)) fd.append(k, v);
    const terug = await (await haal(OPSTEL, { method: "POST", body: fd })).text();
    if (!L.verstuurd(terug)) throw new Error("Smartschool gaf het formulier terug; het bericht is misschien niet verstuurd");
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
    let vast = false; // tijdens het versturen sluit het niet zomaar
    const sluit = () => {
      if (vast && !confirm("Stoppen met versturen? Wat al weg is, blijft verstuurd.")) return;
      af.abort();
      achter.remove();
    };
    x.addEventListener("click", sluit);
    achter.addEventListener("keydown", (e) => {
      e.stopPropagation(); // de sneltoetsen van de pagina zwijgen
      if (e.key === "Escape") sluit();
    });
    v.focus();
    return { lijf, voet, sluit, signal: af.signal, zetVast: (j) => { vast = j; } };
  }

  function open() {
    const p = plek();
    if (!p) return;
    const { lijf, voet, sluit, signal, zetVast } = venster("Herinnering sturen");
    const link = document.querySelector(`#uploadmap_${CSS.escape(p.map)} > a`);
    const mapNaam = (link && link.textContent.trim()) || "Uploadmap";

    const naam = el("div", "kh-map", mapNaam);
    const balk = el("progress", "kv-voortgang");
    const stand = el("div", "kh-stand");
    stand.setAttribute("aria-live", "polite");
    const klasVak = el("div", "kh-klassen");
    klasVak.hidden = true;
    const wieVak = el("div", "kh-wie");
    wieVak.hidden = true;
    const lijst = el("div", "kv-lijst");
    const watVak = el("div", "kh-wat");
    watVak.hidden = true;
    const voorstel = L.voorstel(mapNaam);
    const veld = (label, invoer) => { const l = el("label", "kv-veld"); l.append(el("span", "", label), invoer); watVak.append(l); return invoer; };
    const onderwerp = veld("Onderwerp", el("input"));
    onderwerp.type = "text";
    onderwerp.value = voorstel.onderwerp;
    const tekst = veld("Bericht", el("textarea"));
    tekst.rows = 7;
    tekst.value = voorstel.tekst;
    watVak.append(el("p", "kv-uitleg", "Elke leerling krijgt een eigen Smartschool-bericht van jou; niemand ziet wie nog een herinnering kreeg. Er vertrekt pas iets als je op Versturen klikt."));
    const fouten = el("div", "kh-fouten");
    fouten.hidden = true;
    lijf.append(naam, balk, stand, klasVak, wieVak, watVak, fouten);

    const annuleer = knop("btn btn--neutral", "Annuleren");
    const ga = knop("btn btn--primary", "Even geduld...");
    ga.disabled = true;
    voet.append(annuleer, ga);
    annuleer.addEventListener("click", sluit);

    let alles = [];          // klassen, uit logica.klassen
    const uit = new Set();   // sleutels die je uitvinkte
    const weg = new Set();   // sleutels die al een bericht kregen
    let bezig = false;

    const gekozen = () => alles.filter((k) => k.aan).flatMap((k) => k.ontbreekt)
      .filter((l) => !uit.has(l.sleutel) && !weg.has(l.sleutel));

    function tekenKnop() {
      const n = gekozen().length;
      const leeg = !onderwerp.value.trim() || !tekst.value.trim();
      ga.disabled = bezig || !n || leeg;
      if (!bezig) ga.textContent = n ? `Verstuur ${berichten(n)}` : "Versturen";
      for (const i of lijf.querySelectorAll("input, textarea")) i.disabled = bezig;
    }

    function tekenKlassen() {
      klasVak.replaceChildren(el("h3", "smsc-title--3", "Klassen"));
      for (const k of alles) {
        const l = el("label", "kv-optie");
        const i = el("input");
        i.type = "checkbox";
        i.checked = k.aan;
        i.disabled = !k.ontbreekt.length;
        i.addEventListener("change", () => { k.aan = i.checked; tekenWie(); tekenKnop(); });
        const info = k.ontbreekt.length ? `${k.ontbreekt.length} van ${k.leden} nog niets ingediend` : "iedereen heeft ingediend";
        l.append(i, el("span", "", `${k.klas}: ${info}`));
        klasVak.append(l);
      }
      klasVak.hidden = !alles.length;
    }

    function tekenWie() {
      const toon = alles.filter((k) => k.aan).flatMap((k) => k.ontbreekt.map((l) => ({ l, klas: k.klas })));
      const n = toon.filter(({ l }) => !uit.has(l.sleutel) && !weg.has(l.sleutel)).length;
      const hoogte = lijst.scrollTop;
      lijst.replaceChildren();
      for (const { l, klas } of toon) {
        const rij = el("label", "kv-rij" + (uit.has(l.sleutel) ? " kv-rij--uit" : ""));
        const i = el("input");
        i.type = "checkbox";
        i.checked = !uit.has(l.sleutel) && !weg.has(l.sleutel);
        i.disabled = bezig || weg.has(l.sleutel);
        i.addEventListener("change", () => {
          if (i.checked) uit.delete(l.sleutel); else uit.add(l.sleutel);
          rij.classList.toggle("kv-rij--uit", !i.checked);
          tekenWie(); tekenKnop();
        });
        rij.append(i, el("span", "kv-rij__naam", l.naam), el("span", "kv-rij__info", weg.has(l.sleutel) ? "verstuurd" : klas));
        lijst.append(rij);
      }
      wieVak.replaceChildren(el("h3", "smsc-title--3", `Ontvangers (${n})`), toon.length ? lijst : el("p", "kv-uitleg", "Kies een klas met leerlingen die nog niets indienden."));
      wieVak.hidden = false;
      lijst.scrollTop = hoogte;
    }

    onderwerp.addEventListener("input", tekenKnop);
    tekst.addEventListener("input", tekenKnop);

    async function begin() {
      balk.removeAttribute("value"); // onbepaald
      stand.textContent = "Leerlingen opzoeken...";
      try {
        const [lid, ja] = await Promise.all([
          ledenVanHetVak(p, signal),
          indieners(p, signal, (t) => { stand.textContent = t; }),
        ]);
        if (signal.aborted) return;
        alles = L.klassen(lid, ja);
        const n = alles.reduce((t, k) => t + k.ontbreekt.length, 0);
        stand.textContent = !lid.length ? "Krijtje vond geen leerlingen in dit vak."
          : !n ? "Iedereen in dit vak heeft al iets ingediend."
          : `${leerlingen(n)} van ${lid.length} ${n === 1 ? "heeft" : "hebben"} nog niets ingediend.`;
      } catch (e) {
        if (signal.aborted) return;
        stand.textContent = "Kon niet nagaan wie nog niets indiende: " + e.message;
        stand.classList.add("kv-fout");
        balk.hidden = true;
        return;
      }
      balk.hidden = true;
      tekenKlassen();
      if (alles.some((k) => k.ontbreekt.length)) { tekenWie(); watVak.hidden = false; }
      tekenKnop();
    }

    ga.addEventListener("click", async () => {
      if (ga.disabled) return;
      const wie = gekozen();
      const ond = onderwerp.value.trim(), txt = tekst.value.trim();
      bezig = true;
      zetVast(true);
      tekenKnop();
      tekenWie();
      fouten.hidden = true;
      balk.hidden = false;
      balk.max = wie.length;
      balk.value = 0;
      let mis = null;
      for (const [i, l] of wie.entries()) {
        if (signal.aborted) return;
        stand.textContent = `Versturen: ${i + 1} van ${wie.length}`;
        ga.textContent = "Versturen...";
        try { await verstuur(l, ond, txt, signal); } catch (e) {
          if (signal.aborted) return;
          mis = { l, e };
          break; // na een fout niet blind verder
        }
        weg.add(l.sleutel);
        balk.value = i + 1;
        tekenWie();
      }
      bezig = false;
      zetVast(false);
      balk.hidden = true;
      const n = wie.filter((l) => weg.has(l.sleutel)).length;
      if (mis) {
        stand.textContent = `${berichten(n)} verstuurd. Bij ${mis.l.naam} liep het mis, daarna is Krijtje gestopt.`;
        fouten.replaceChildren(el("div", "kv-fout", mis.e.message || String(mis.e)));
        fouten.hidden = false;
      } else {
        stand.textContent = `${berichten(n)} verstuurd. Je vindt ze in Verzonden.`;
        annuleer.textContent = "Sluiten";
      }
      tekenWie();
      tekenKnop();
    });

    begin();
  }

  // ---------- de knop ----------
  //
  // Als envelop in Smartschools werkbalk (de middenbalk naast de boom), achter
  // de symbolen van Alles als één PDF, of anders achter Downloaden. Is die
  // werkbalk er niet, dan als knop linksboven, naast die van Alles als één PDF.

  // Wacht even tot er iets staat (Alles als één PDF zet het zijne eerst).
  const wacht = (vind) => new Promise((klaar) => {
    const nu = vind();
    if (nu) return klaar(nu);
    const kijk = new MutationObserver(() => { const x = vind(); if (x) { kijk.disconnect(); klaar(x); } });
    kijk.observe(hoofd, { childList: true, subtree: true });
    setTimeout(() => { kijk.disconnect(); klaar(vind()); }, 2000);
  });

  const werkbalk = document.getElementById("toolbarButtons");
  let b;
  if (werkbalk) {
    await wacht(() => werkbalk.querySelector('[data-krijtje="druk"], [data-krijtje="pdf"]'));
    if (document.querySelector('[data-krijtje="herinnering"]')) return;
    const titel = "Herinnering sturen";
    b = el("div");
    b.title = titel;
    b.setAttribute("role", "button");
    b.setAttribute("aria-label", titel);
    b.tabIndex = 0;
    b.dataset.krijtje = "herinnering";
    const i = el("div", "icon");
    i.style.backgroundImage = `url("${location.origin}/smsc/svg/mail/mail_24x24.svg")`;
    b.append(i);
    b.addEventListener("click", open);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    const na = [...werkbalk.querySelectorAll("[data-krijtje]")].pop() || document.getElementById("toolbarDownload");
    if (na && na.parentElement === werkbalk) na.after(b); else werkbalk.append(b);
  } else {
    b = knop("btn btn--neutral", "");
    b.id = "kh-start";
    const ico = el("span", "kv-ico");
    ico.style.backgroundImage = `url("${location.origin}/smsc/svg/mail/mail_16x16.svg")`;
    b.append(ico, el("span", "", "Herinnering sturen"));
    b.addEventListener("click", open);
    const rij = await wacht(() => document.getElementById("kp-balk"));
    if (document.getElementById("kh-start") !== null && document.getElementById("kh-start") !== b) return;
    if (rij) rij.append(b);
    else {
      const eigen = el("div", "kv-knoppen");
      eigen.append(b);
      hoofd.prepend(eigen);
    }
  }

  const kijk = () => {
    const leeg = !plek();
    if (werkbalk) b.style.display = leeg ? "none" : "block"; // zoals Smartschools eigen knoppen daar
    else { b.disabled = leeg; b.title = leeg ? "Klik eerst een uploadmap aan" : ""; }
  };
  new MutationObserver(kijk).observe(zone, { childList: true, subtree: true });
  kijk();
})();
