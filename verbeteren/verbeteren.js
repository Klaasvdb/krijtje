// Krijtje, Verbeteren: in de Uploadzone een map met verbeterde pdf's in één
// keer opladen. Elke pdf gaat als verbetering naar het ingediende bestand van
// de juiste leerling, zoals met Smartschools eigen knop "Verbeteren".
//
// Eerst staat alles in beeld: welke pdf bij welke leerling en welk bestand
// hoort (aan te passen), het commentaar en de optie voor een nieuw bestand.
// Er gaat pas iets naar Smartschool na een klik op Opladen. Hoe Smartschool
// een verbetering opslaat, staat in logica.js.
(async () => {
  "use strict";
  if (window.top !== window) return;
  if (!(await KrijtjeAan("verbeteren"))) return;
  const V = globalThis.KrijtjeVerbeteren;
  const S = globalThis.KrijtjeSamenvoegen; // de boom en de pagina's van de Uploadzone lezen
  if (!V || !S) return;
  const hoofd = document.getElementById("smscMain");
  const zone = document.getElementById("uploadzone");
  if (!hoofd || !zone) return;
  // Alleen voor wie de uploadmappen beheert: de leerkracht.
  if (!document.querySelector('a[href*="editUploadMap"]')) return;
  if (document.querySelector('[data-krijtje="verbeteren"]') || document.getElementById("kb-start")) return;

  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };
  const knop = (cls, tekst) => { const b = el("button", cls, tekst); b.type = "button"; return b; };
  const aantal = (n, een, meer) => `${n} ${n === 1 ? een : meer}`;
  const verbeteringen = (n) => aantal(n, "verbetering", "verbeteringen");

  // ---------- Smartschool ----------

  const FORM = { "X-Requested-With": "XMLHttpRequest", "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" };
  const DISPATCHER = "/?module=Uploadzone&file=dispatcher&function=dispatcher";

  async function haal(url, opties = {}) {
    const r = await fetch(url, { credentials: "same-origin", ...opties });
    if (r.status === 401) throw new Error("je sessie is verlopen; meld je opnieuw aan");
    if (!r.ok) throw new Error(`Smartschool gaf HTTP ${r.status}`);
    return r;
  }
  const stuur = async (xml, signal) => (await haal(DISPATCHER, {
    method: "POST", headers: FORM, body: new URLSearchParams({ command: xml }), signal,
  })).text();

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

  // Alle leerlingen onder de uploadmap (ook in groepen), met wat ze indienden
  // en de verbeterknop bij elk bestand.
  async function leerlingen(p, signal, stap) {
    const wie = [];
    const loop = async (id, diepte) => {
      for (const k of await boom(p, id, signal)) {
        if (k.soort === "user") wie.push(k);
        else if (k.soort === "group" && diepte < 4) await loop(k.id, diepte + 1);
      }
    };
    await loop("uploadmap_" + p.map, 0);
    const uit = [];
    let n = 0, i = 0;
    const werker = async () => {
      while (i < wie.length) {
        const k = wie[i++];
        const html = S.laadpagina(await stuur(S.paginaCommando(k.klik, k.id), signal));
        if (html == null) throw new Error("onverwacht antwoord van de Uploadzone");
        const knoppen = V.verbeterKnoppen(html);
        const werken = S.ingediend(html).werken.map((w) => ({ id: w.id, naam: w.naam, dir: knoppen.get(w.id) || "" }));
        uit.push({ sleutel: k.id, naam: k.naam, werken });
        stap(`Leerlingen opzoeken: ${++n} van ${wie.length}`);
      }
    };
    await Promise.all([werker(), werker(), werker()]);
    // in de volgorde van de boom
    return wie.map((k) => uit.find((l) => l.sleutel === k.id)).filter(Boolean);
  }

  // Eén verbetering: het venster openen, de pdf's in zijn map zetten, de
  // lijst verversen en opslaan. Precies wat de knop Verbeteren doet.
  async function laadOp(p, groep, commentaar, nieuw, signal) {
    const { werk, pdfs } = groep;
    if (!werk.dir) throw new Error("Krijtje vond de knop Verbeteren bij dit bestand niet");
    const basis = { courseID: p.course, ssID: p.ss, mapID: p.map, fileID: werk.id };
    const dir = V.correctieMap(await stuur(V.commando("correctuploadfile", { ...basis, randomDir: werk.dir }), signal));
    if (!dir) throw new Error("Smartschool opende het venster Verbeteren niet");
    for (const f of pdfs) {
      const fd = new FormData();
      fd.append("file", f.bestand, f.naam);
      fd.append("uploadDir", dir);
      await haal("/Upload/Upload/index", { method: "POST", body: fd, headers: { "X-Requested-With": "XMLHttpRequest" }, signal });
    }
    // Nakijken dat de bestanden aankwamen, zoals het afdrukcentrum doet.
    try {
      const r = await fetch(`/upload/api/v1/files/${encodeURIComponent(dir)}`, { credentials: "same-origin", headers: { Accept: "application/json" } });
      if (r.ok) {
        const lijst = await r.json();
        if (Array.isArray(lijst) && lijst.length < pdfs.length) throw new Error("de pdf kwam niet aan bij Smartschool");
      }
    } catch (e) { if (/kwam niet aan/.test(e.message)) throw e; }
    const n = V.aantalNaUpload(await stuur(V.commando("enduploadrefresh", { ...basis, randomDir: dir }), signal));
    if (signal.aborted) throw new Error("gestopt");
    const klaar = await stuur(V.commando("savecorrectuploadfile", {
      ...basis, randomDir: dir, aantal: n == null ? pdfs.length : n,
      commentaar: V.alsHtml(commentaar), current: nieuw ? "keepandnew" : "keep", wopi: "false",
    }), signal);
    if (!V.opgeslagen(klaar)) throw new Error("Smartschool bevestigde de verbetering niet; kijk ze na in de Uploadzone");
  }

  // ---------- het venster ----------

  function venster(titel) {
    const achter = el("div", "kv-achter");
    const v = el("div", "kv-venster kb-venster");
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
    let vast = false;
    const sluit = () => {
      if (vast && !confirm("Stoppen met opladen? Wat al opgeladen is, blijft staan.")) return;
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
    const { lijf, voet, sluit, signal, zetVast } = venster("Verbeteringen uploaden");
    const link = document.querySelector(`#uploadmap_${CSS.escape(p.map)} > a`);
    const naam = el("div", "kb-map", (link && link.textContent.trim()) || "Uploadmap");
    const balk = el("progress", "kv-voortgang");
    const stand = el("div", "kb-stand", "Leerlingen opzoeken...");
    stand.setAttribute("aria-live", "polite");

    const kiesVak = el("div", "kb-kies");
    kiesVak.append(el("p", "kv-uitleg",
      "Kies de map met je verbeterde pdf's. Krijtje zoekt bij elke pdf de leerling: aan de naam van de leerling in de bestandsnaam of mapnaam, of aan de naam van het bestand dat de leerling indiende."));
    const invoer = el("input");
    invoer.type = "file";
    invoer.webkitdirectory = true;
    invoer.multiple = true;
    invoer.hidden = true;
    const kies = knop("btn btn--neutral", "Map kiezen...");
    kies.disabled = true;
    kies.addEventListener("click", () => invoer.click());
    kiesVak.append(kies, invoer);

    const wieVak = el("div", "kb-wie");
    wieVak.hidden = true;
    const lijst = el("div", "kv-lijst");
    const watVak = el("div", "kb-wat");
    watVak.hidden = true;
    const commentaar = el("textarea");
    commentaar.rows = 3;
    commentaar.placeholder = "Niet verplicht. Elke leerling krijgt hetzelfde commentaar.";
    const cl = el("label", "kv-veld");
    cl.append(el("span", "", "Commentaar"), commentaar);
    const opties = el("div", "kb-opties");
    const optie = (tekst, waarde, aan) => {
      const l = el("label", "kv-optie");
      const i = el("input");
      i.type = "radio";
      i.name = "kb-current";
      i.value = waarde;
      i.checked = aan;
      l.append(i, el("span", "", tekst));
      opties.append(l);
      return i;
    };
    opties.append(el("h3", "smsc-title--3", "Opties"));
    optie("Het huidige bestand behouden, maar geen nieuwe bestanden laten uploaden.", "keep", true);
    const nieuw = optie("Het huidige bestand behouden en de leerling mag één nieuw bestand uploaden.", "keepandnew", false);
    watVak.append(cl, opties, el("p", "kv-uitleg", "Elke leerling ziet zijn verbetering bij zijn ingediende bestand, zoals bij Smartschools eigen knop Verbeteren. Er gaat pas iets naar Smartschool als je op Opladen klikt."));
    const fouten = el("div", "kb-fouten");
    fouten.hidden = true;
    lijf.append(naam, balk, stand, kiesVak, wieVak, watVak, fouten);

    const annuleer = knop("btn btn--neutral", "Annuleren");
    const ga = knop("btn btn--primary", "Opladen");
    ga.disabled = true;
    voet.append(annuleer, ga);
    annuleer.addEventListener("click", sluit);

    let wie = [];        // leerlingen met hun werken
    let rijen = [];      // { pdf, werk|null, leerling|null, hoe, twijfel, aan }
    let overgeslagen = 0;
    const klaar = new Set(); // werk-id's die al opgeladen zijn
    let bezig = false;

    const keuzes = () => wie.flatMap((l) => l.werken.map((w) => ({ l, w })));
    const groepen = () => V.perWerk(rijen.filter((r) => r.aan && r.werk && !klaar.has(r.werk.id)));

    function tekenKnop() {
      const n = groepen().length;
      ga.disabled = bezig || !n;
      if (!bezig) ga.textContent = n ? `${verbeteringen(n)} opladen` : "Opladen";
      for (const i of watVak.querySelectorAll("input, textarea")) i.disabled = bezig;
      kies.disabled = bezig || !wie.length;
    }

    function tekenWie() {
      const hoogte = lijst.scrollTop;
      lijst.replaceChildren();
      // Wat Krijtje niet kon koppelen, eerst: daar moet de leerkracht kiezen.
      const volgorde = [...rijen].sort((a, b) => (a.werk ? 1 : 0) - (b.werk ? 1 : 0));
      for (const r of volgorde) {
        const rij = el("div", "kv-rij kb-rij" + (r.aan ? "" : " kv-rij--uit"));
        const vink = el("input");
        vink.type = "checkbox";
        vink.checked = r.aan && !!r.werk;
        vink.disabled = bezig || !r.werk || (r.werk && klaar.has(r.werk.id));
        vink.setAttribute("aria-label", r.pdf.pad);
        vink.addEventListener("change", () => { r.aan = vink.checked; tekenWie(); tekenKnop(); });
        const kiesWie = el("select", "kb-kiesw");
        kiesWie.setAttribute("aria-label", `Leerling voor ${r.pdf.naam}`);
        kiesWie.append(new Option("Kies een leerling...", ""));
        for (const { l, w } of keuzes()) {
          const o = new Option(l.werken.length > 1 ? `${l.naam}: ${w.naam}` : l.naam, `${l.sleutel}|${w.id}`);
          o.selected = !!r.werk && r.leerling === l && r.werk.id === w.id;
          kiesWie.append(o);
        }
        kiesWie.disabled = bezig || (r.werk && klaar.has(r.werk.id));
        kiesWie.addEventListener("change", () => {
          const [s, id] = kiesWie.value.split("|");
          const l = wie.find((x) => x.sleutel === s);
          r.leerling = l || null;
          r.werk = l ? l.werken.find((w) => w.id === id) || null : null;
          r.hoe = r.werk ? "zelf" : "";
          r.twijfel = false;
          r.aan = !!r.werk;
          tekenWie(); tekenKnop();
        });
        const info = r.werk && klaar.has(r.werk.id) ? "opgeladen"
          : !r.werk ? "niet gevonden" : r.twijfel ? "kijk na: meer bestanden" : "";
        rij.append(vink, el("span", "kv-rij__naam", r.pdf.pad.replace(/^[^/]*\//, "")), kiesWie);
        if (info) rij.append(el("span", "kv-rij__info", info));
        lijst.append(rij);
      }
      const n = groepen().length;
      wieVak.replaceChildren(el("h3", "smsc-title--3", `Verbeteringen (${n})`));
      if (rijen.length) wieVak.append(lijst);
      else wieVak.append(el("p", "kv-uitleg", "Er staan geen pdf's in deze map."));
      if (overgeslagen) wieVak.append(el("p", "kv-uitleg", `${aantal(overgeslagen, "bestand", "bestanden")} overgeslagen: geen pdf.`));
      const dubbel = V.perWerk(rijen.filter((r) => r.aan && r.werk)).filter((g) => g.pdfs.length > 1);
      for (const g of dubbel) wieVak.append(el("p", "kv-uitleg", `${g.leerling.naam} krijgt ${g.pdfs.length} pdf's bij één bestand.`));
      wieVak.hidden = false;
      lijst.scrollTop = hoogte;
    }

    invoer.addEventListener("change", () => {
      const alle = [...invoer.files];
      const pdfs = alle.filter((f) => /\.pdf$/i.test(f.name) && !/^\./.test(f.name));
      overgeslagen = alle.filter((f) => !/^\./.test(f.name) && !/^(thumbs\.db|desktop\.ini)$/i.test(f.name)).length - pdfs.length;
      const gekoppeld = V.koppel(pdfs.map((f) => ({ pad: f.webkitRelativePath || f.name, naam: f.name, bestand: f })), wie);
      rijen = gekoppeld.map((k) => ({ ...k, aan: !!k.werk }));
      klaar.clear();
      fouten.hidden = true;
      const goed = rijen.filter((r) => r.werk).length;
      stand.textContent = !pdfs.length ? "Geen pdf's gevonden in die map."
        : `${goed} van ${pdfs.length} pdf's gekoppeld aan een leerling.` + (goed < pdfs.length ? " Kies bij de andere zelf een leerling." : "");
      invoer.value = "";
      tekenWie();
      watVak.hidden = !rijen.length;
      tekenKnop();
    });

    async function begin() {
      balk.removeAttribute("value");
      try {
        wie = await leerlingen(p, signal, (t) => { stand.textContent = t; });
      } catch (e) {
        if (signal.aborted) return;
        stand.textContent = "Kon de ingediende bestanden niet opvragen: " + e.message;
        stand.classList.add("kv-fout");
        balk.hidden = true;
        return;
      }
      if (signal.aborted) return;
      balk.hidden = true;
      const n = wie.filter((l) => l.werken.length).length;
      wie = wie.filter((l) => l.werken.length);
      stand.textContent = n ? `${aantal(n, "leerling diende", "leerlingen dienden")} iets in.` : "Nog niemand diende iets in voor deze uploadmap.";
      tekenKnop();
      if (n) kies.focus();
    }

    ga.addEventListener("click", async () => {
      if (ga.disabled) return;
      const lijstGroepen = groepen();
      bezig = true;
      zetVast(true);
      tekenKnop();
      tekenWie();
      fouten.hidden = true;
      balk.hidden = false;
      balk.max = lijstGroepen.length;
      balk.value = 0;
      let mis = null, n = 0;
      for (const [i, g] of lijstGroepen.entries()) {
        if (signal.aborted) return;
        stand.textContent = `Opladen: ${i + 1} van ${lijstGroepen.length}`;
        ga.textContent = "Opladen...";
        try {
          await laadOp(p, { werk: g.werk, pdfs: g.pdfs.map((x) => ({ bestand: x.bestand, naam: x.naam })) }, commentaar.value, nieuw.checked, signal);
        } catch (e) {
          if (signal.aborted) return;
          mis = { g, e };
          break; // na een fout niet blind verder
        }
        klaar.add(g.werk.id);
        n++;
        balk.value = i + 1;
        tekenWie();
      }
      bezig = false;
      zetVast(false);
      balk.hidden = true;
      if (mis) {
        stand.textContent = `${verbeteringen(n)} opgeladen. Bij ${mis.g.leerling.naam} liep het mis, daarna is Krijtje gestopt.`;
        fouten.replaceChildren(el("div", "kv-fout", mis.e.message || String(mis.e)));
        fouten.hidden = false;
      } else {
        stand.textContent = `${verbeteringen(n)} opgeladen. De leerlingen zien ze in de Uploadzone.`;
        annuleer.textContent = "Sluiten";
      }
      tekenWie();
      tekenKnop();
    });

    begin();
  }

  // ---------- het symbool ----------
  //
  // In Smartschools werkbalk (de middenbalk naast de boom), achter de andere
  // symbolen van Krijtje, met Smartschools eigen icoon voor Verbeteren. Is
  // die werkbalk er niet, dan als knop linksboven, naast die van Krijtje.

  const wacht = (vind) => new Promise((klaar) => {
    const nu = vind();
    if (nu) return klaar(nu);
    const kijk = new MutationObserver(() => { const x = vind(); if (x) { kijk.disconnect(); klaar(x); } });
    kijk.observe(hoofd, { childList: true, subtree: true });
    setTimeout(() => { kijk.disconnect(); klaar(vind()); }, 2000);
  });

  const ICOON = "/modules/Uploadzone/themes/default/images/toolbarCorrectfile.png";
  const titel = "Verbeteringen uploaden";
  const werkbalk = document.getElementById("toolbarButtons");
  let b;
  if (werkbalk) {
    await wacht(() => werkbalk.querySelector('[data-krijtje="herinnering"]'));
    if (document.querySelector('[data-krijtje="verbeteren"]')) return;
    b = el("div");
    b.title = titel;
    b.setAttribute("role", "button");
    b.setAttribute("aria-label", titel);
    b.tabIndex = 0;
    b.dataset.krijtje = "verbeteren";
    const i = el("div", "icon");
    i.style.backgroundImage = `url("${location.origin}${ICOON}")`;
    b.append(i);
    b.addEventListener("click", open);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    const na = [...werkbalk.querySelectorAll("[data-krijtje]")].pop() || document.getElementById("toolbarDownload");
    if (na && na.parentElement === werkbalk) na.after(b); else werkbalk.append(b);
  } else {
    b = knop("btn btn--neutral", "");
    b.id = "kb-start";
    const ico = el("span", "kv-ico");
    ico.style.backgroundImage = `url("${location.origin}${ICOON}")`;
    ico.style.backgroundSize = "16px";
    b.append(ico, el("span", "", titel));
    b.addEventListener("click", open);
    const rij = await wacht(() => document.getElementById("kp-balk"));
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
