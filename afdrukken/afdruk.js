// Stuur naar Afdrukdienst: een printerknop naast een document uit een vak,
// een bijlage van een bericht, en een kiezer in Mijn documenten. De knop opent
// het venster "Nieuwe afdrukopdracht" van afdrukdienst/venster.js, met het
// bestand al gekozen: dat haalt het op, uploadt het meteen, en bestelt pas na
// de knop Bestellen (een echte bestelling bij de kopiedienst).
(async () => {
  "use strict";
  if (window.top !== window || globalThis.SdAfdruk) return;
  if (!(await KrijtjeAan("afdrukken"))) return;

  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };
  const icoonUrl = (pad) => `url("${location.origin}/smsc/svg/${pad}")`;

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

  const grootte = (n) => n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " kB";

  function sluitbaar(achter, venster, sluit) {
    achter.addEventListener("mousedown", (e) => { if (e.target === achter) sluit(); });
    venster.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); sluit(); } });
  }

  function nieuwVenster(titel) {
    const achter = el("div", "sa-achter");
    const venster = el("div", "sa-venster");
    venster.setAttribute("role", "dialog");
    venster.setAttribute("aria-modal", "true");
    venster.setAttribute("aria-label", titel);
    const kop = el("div", "sa-kop");
    kop.append(el("h2", "sa-titel", titel));
    const x = el("button", "sa-sluit", "×");
    x.type = "button";
    x.setAttribute("aria-label", "Sluiten");
    kop.append(x);
    venster.append(kop);
    achter.append(venster);
    document.body.append(achter);
    const sluit = () => achter.remove();
    x.addEventListener("click", sluit);
    sluitbaar(achter, venster, sluit);
    return { achter, venster, sluit };
  }

  // Het venster zelf is dat van het afdrukcentrum op één scherm
  // (afdrukdienst/venster.js): voor jezelf, je Mijn groepen, je
  // printinstelling. `bron`: {naam, url} om op te halen, of {naam, blob}.
  function open(bron) {
    if (!globalThis.KrijtjeAfdrukVenster) throw new Error("het venster van de afdrukdienst is niet geladen");
    globalThis.KrijtjeAfdrukVenster.open(bron);
  }

  // Een kleine printerknop, om naast een downloadlink te zetten.
  function knop(bron, extraKlasse) {
    const k = el("button", "sa-printknop" + (extraKlasse ? " " + extraKlasse : ""));
    k.type = "button";
    k.title = "Stuur naar Afdrukdienst";
    k.setAttribute("aria-label", "Stuur naar Afdrukdienst: " + (bron.naam || "document"));
    k.style.backgroundImage = icoonUrl("printer/printer_16x16.svg");
    k.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); open(bron); });
    return k;
  }

  globalThis.SdAfdruk = { open, knop };

  // ---------- documenten van een vak ----------
  //
  // Elk bestand heeft een downloadlink /Documents/Download/Index/...; in de
  // gewone weergave en onder Beheer. Daarnaast komt de printerknop.

  function vakDocumenten() {
    for (const a of document.querySelectorAll('a[href*="/Documents/Download/Index/"]')) {
      if (a.dataset.saKlaar) continue;
      a.dataset.saKlaar = "1";
      const titel = a.closest(".name")?.querySelector("a.smsc_cm_link");
      const naam = (titel && (titel.getAttribute("title") || titel.firstChild?.textContent) || "").replace(/ /g, " ").trim();
      a.after(knop({ naam, url: a.getAttribute("href") }, "sa-printknop--vak"));
    }
  }

  // ---------- Mijn documenten ----------
  //
  // Die app bouwt zijn lijst zelf op; daar tussenin knoeien breekt bij de
  // eerste update. Daarom een eigen knop rechtsonder, met een kiezer die
  // dezelfde mappen leest via de api van de app (/mydoc/api/v1/).

  function kiezer() {
    const { venster, sluit } = nieuwVenster("Afdrukken uit Mijn documenten");
    const pad = el("div", "sa-pad");
    const lijstEl = el("div", "sa-kieslijst");
    lijstEl.setAttribute("role", "list");
    venster.append(pad, lijstEl);
    const spoor = [{ id: "", naam: "Mijn documenten" }];

    async function toon() {
      pad.replaceChildren();
      spoor.forEach((s, i) => {
        if (i) pad.append(el("span", "sa-pad__sep", "›"));
        const b = el("button", "sa-pad__stap", s.naam);
        b.type = "button";
        b.disabled = i === spoor.length - 1;
        b.addEventListener("click", () => { spoor.length = i + 1; toon(); });
        pad.append(b);
      });
      lijstEl.replaceChildren(el("div", "sa-uitleg", "Laden..."));
      try {
        const hier = spoor[spoor.length - 1].id;
        const data = await json("/mydoc/api/v1/directory-listing" + (hier ? "/" + hier : ""));
        lijstEl.replaceChildren();
        const naam = (x) => x.name.toLocaleLowerCase("nl");
        for (const m of [...(data.folders || [])].sort((a, b) => naam(a).localeCompare(naam(b), "nl"))) {
          const r = el("button", "sa-kies sa-kies--map", m.name);
          r.type = "button";
          r.style.backgroundImage = icoonUrl("folder/folder_24x24.svg");
          r.addEventListener("click", () => { spoor.push({ id: m.id, naam: m.name }); toon(); });
          lijstEl.append(r);
        }
        for (const f of [...(data.files || [])].sort((a, b) => naam(a).localeCompare(naam(b), "nl"))) {
          const r = el("button", "sa-kies");
          r.type = "button";
          r.append(el("span", "sa-kies__naam", f.name));
          const n = f.currentRevision && f.currentRevision.fileSize;
          if (n) r.append(el("span", "sa-kies__info", grootte(n)));
          r.style.backgroundImage = icoonUrl("printer/printer_24x24.svg");
          r.addEventListener("click", () => {
            sluit();
            // Dezelfde url als de downloadknop van de app (`file.download`).
            open({ naam: f.name, url: `/mydoc/api/v1/files/${encodeURIComponent(f.id)}/download` });
          });
          lijstEl.append(r);
        }
        if (!lijstEl.children.length) lijstEl.append(el("div", "sa-uitleg", "Deze map is leeg."));
      } catch (e) {
        lijstEl.replaceChildren(el("div", "sa-fout", "Kon de map niet lezen: " + e.message));
      }
    }
    toon();
  }

  function mijnDocumenten() {
    if (document.getElementById("sa-mydoc")) return;
    const b = el("button", "sa-zweef");
    b.id = "sa-mydoc";
    b.type = "button";
    b.append(el("span", "sa-zweef__ico"), el("span", "", "Stuur naar Afdrukdienst"));
    b.querySelector(".sa-zweef__ico").style.backgroundImage = icoonUrl("printer/printer_24x24.svg");
    b.addEventListener("click", kiezer);
    document.body.append(b);
  }

  const pad = location.pathname;
  if (pad.startsWith("/Documents/")) {
    vakDocumenten();
    new MutationObserver(vakDocumenten).observe(document.body, { childList: true, subtree: true });
  } else if (pad === "/mydoc" || pad.startsWith("/mydoc/")) {
    mijnDocumenten();
  }
})();
