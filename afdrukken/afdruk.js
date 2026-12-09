// Stuur naar Afdrukdienst: een document uit een vak, uit Mijn documenten of
// een bijlage van een bericht rechtstreeks naar het afdrukcentrum.
//
// Dezelfde drie stappen als het afdrukcentrum zelf: een uploadmap aanvragen, het
// bestand erin zetten, en de opdracht plaatsen met de instellingen van een
// van je voorkeuren. Er vertrekt pas iets na de knop Bestellen in het venster:
// dit is een echte bestelling bij de kopiedienst.
//
// De opdracht staat op jouw naam. Ontvangers zijn jijzelf en, als je dat
// kiest, een of meer groepen (een klas, een vakgroep), elk met een eigen
// `numberOfCopies`. Zo stuurt het afdrukcentrum het zelf ook door: een groep is
// `{type: "group", identifier: "<platform>_<id>"}`, met het aantal als totaal
// voor die groep. Groepen zoeken gaat over dezelfde zoekvraag als bij de
// deelnemers van een vak.
(async () => {
  "use strict";
  if (window.top !== window || globalThis.SdAfdruk) return;
  if (!(await KrijtjeAan("afdrukken"))) return;

  const PC = "/printing-center/api/v1";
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

  // Wie ben ik? Elke pagina van Smartschool draagt het in een inline script.
  function mijnId() {
    const h = document.documentElement.innerHTML;
    const m = h.match(/"initialScope":\{"user":\{"id":"([^"]+)"/) ||
      h.match(/authenticatedUser\\u0022\\u003A\\u007B\\u0022id\\u0022\\u003A\\u0022([^\\]+)\\u0022/);
    return m ? m[1] : null;
  }

  // ---------- het bestand ophalen ----------

  function naamUit(kop) {
    if (!kop) return null;
    const ster = kop.match(/filename\*=UTF-8''([^;]+)/i);
    if (ster) { try { return decodeURIComponent(ster[1].trim()); } catch (_) { /* verder */ } }
    const gewoon = kop.match(/filename="?([^";]+)"?/i);
    return gewoon ? gewoon[1].trim() : null;
  }

  // Een vakdocument zonder toegang geeft geen fout maar een foutpagina met
  // HTTP 200. Een echt bestand draagt een Content-Disposition; een html-pagina
  // zonder die kop is dus geen document.
  async function haalBestand(url, naam) {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) throw new Error(`downloaden gaf HTTP ${r.status}`);
    const cd = r.headers.get("Content-Disposition");
    const soort = (r.headers.get("Content-Type") || "").split(";")[0];
    if (!cd && soort === "text/html") throw new Error("Smartschool gaf een pagina terug in plaats van het bestand (geen toegang?)");
    const blob = await r.blob();
    return { blob, naam: naamUit(cd) || naam || "document" };
  }

  // ---------- bestellen ----------

  async function zoekGroepen(term) {
    const r = await json(`/course/api/v1/course-management/groups/search?term=${encodeURIComponent(term)}`);
    return Array.isArray(r) ? r.filter((g) => g && g.id && g.name) : [];
  }

  async function bestel({ blob, naam, voorkeur, aantal, groepen = [], levering, opmerking }) {
    const ik = mijnId();
    if (!ik) throw new Error("kon je gebruikers-id niet uit de pagina lezen");

    const { uploadDir } = await json("/upload/api/v1/get-upload-directory");
    const fd = new FormData();
    fd.append("file", blob, naam);
    fd.append("uploadDir", uploadDir);
    // Geen Content-Type zetten: de browser kiest zelf de multipart-grens.
    const up = await fetch("/Upload/Upload/index", {
      method: "POST", body: fd, credentials: "same-origin",
      headers: { "X-Requested-With": "XMLHttpRequest" },
    });
    if (!up.ok) throw new Error(`uploaden gaf HTTP ${up.status}`);
    const aanwezig = await json(`/upload/api/v1/files/${uploadDir}`);
    if (!Array.isArray(aanwezig) || !aanwezig.length) throw new Error("het bestand kwam niet aan bij Smartschool");

    return json(`${PC}/print-jobs/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        printSettings: voorkeur.printSettings,
        comment: opmerking,
        uploadDir,
        deliveryDate: levering,
        persons: {
          includeCopyForMyself: false,
          recipients: [
            ...(aantal > 0 ? [{ type: "user", identifier: ik, numberOfCopies: aantal }] : []),
            ...groepen.map((g) => ({ type: "group", identifier: g.id, numberOfCopies: g.aantal })),
          ],
          extraCopies: [],
        },
      }),
    });
  }

  // ---------- het venster ----------

  let voorkeurenBelofte = null;
  const voorkeuren = () => (voorkeurenBelofte ||= json(`${PC}/print-presets/`).catch((e) => { voorkeurenBelofte = null; throw e; }));

  // Wat een voorkeur betekent, in een regel: dat zie je in het afdrukcentrum
  // ook niet zonder ze open te klappen.
  function samenvatting(v) {
    const w = Object.fromEntries((v.printSettings || []).map((s) => [s.id, s.value]));
    const delen = [w["paper-format"]];
    if (w.color) delen.push(w.color === "color" ? "kleur" : "zwart-wit");
    if (w["double-sided"]) delen.push(w["double-sided"] === "yes" ? "recto-verso" : "enkelzijdig");
    if (w.booklet === "yes") delen.push("boekje");
    if (w.staples && w.staples !== "no") delen.push("nieten");
    if (w.perforation === "yes") delen.push("perforeren");
    if (w.responsibility) delen.push(w.responsibility === "school" ? "kosten school" : "kosten zelf");
    return delen.filter(Boolean).join(", ");
  }

  // Standaard: de eerstvolgende werkdag na vandaag, om 8 u.
  function standaardLevering() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T08:00`;
  }

  // Zoals de opdrachten in het afdrukcentrum er zelf staan: lokale tijd met
  // de verschuiving erbij (2026-12-14T08:00:00+01:00), niet in UTC.
  function isoLokaal(d) {
    const p = (n) => String(Math.abs(n)).padStart(2, "0");
    const v = -d.getTimezoneOffset();
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00` +
      (v >= 0 ? "+" : "-") + p(Math.trunc(v / 60)) + ":" + p(v % 60);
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

  // `bron`: {naam, url} om op te halen, of {naam, blob} als je hem al hebt.
  function open(bron) {
    const { venster, sluit } = nieuwVenster("Stuur naar Afdrukdienst");
    const lijf = el("div", "sa-lijf");
    venster.append(lijf);

    const bestandRij = el("div", "sa-bestand");
    const bestandNaam = el("div", "sa-bestand__naam", bron.naam || "document");
    const bestandInfo = el("div", "sa-bestand__info", "Bestand ophalen...");
    bestandRij.style.backgroundImage = icoonUrl("printer/printer_24x24.svg");
    bestandRij.append(bestandNaam, bestandInfo);
    lijf.append(bestandRij);

    const vorm = el("form", "sa-vorm");
    vorm.innerHTML = `
      <label class="sa-veld"><span>Voorkeur</span><select name="voorkeur" disabled><option>Laden...</option></select></label>
      <div class="sa-uitleg sa-voorkeur-uitleg"></div>
      <div class="sa-twee">
        <label class="sa-veld"><span>Exemplaren voor jou</span><input name="aantal" type="number" min="0" max="999" value="1" required></label>
        <label class="sa-veld"><span>Leveren op</span><input name="levering" type="datetime-local" required></label>
      </div>
      <div class="sa-veld sa-groep">
        <span>Voor een groep <small>(klas, vakgroep; mag leeg)</small></span>
        <input name="groepzoek" type="search" autocomplete="off" placeholder="Zoek een groep, bv. 4B" aria-label="Zoek een groep">
        <ul class="sa-groep__treffers" role="listbox" hidden></ul>
        <div class="sa-groep__gekozen"></div>
      </div>
      <label class="sa-veld"><span>Opmerking voor de kopiedienst</span><textarea name="opmerking" rows="2" placeholder="bv. klas, of iets dat ze moeten weten"></textarea></label>
      <p class="sa-uitleg">Een echte bestelling, op jouw naam. Bij een groep is het aantal het totaal voor die groep. Annuleren kan daarna nog in het afdrukcentrum.</p>
      <div class="sa-fout" role="alert"></div>
      <div class="sa-knoppen">
        <button type="button" class="sa-knop sa-annuleer">Annuleren</button>
        <button type="submit" class="sa-knop sa-knop--hoofd" disabled>Bestellen</button>
      </div>`;
    lijf.append(vorm);
    const veld = (n) => vorm.elements[n];
    veld("levering").value = standaardLevering();
    vorm.querySelector(".sa-annuleer").addEventListener("click", sluit);
    const fout = vorm.querySelector(".sa-fout");
    const bestelKnop = vorm.querySelector(".sa-knop--hoofd");
    const uitleg = vorm.querySelector(".sa-voorkeur-uitleg");

    // ---- groepen kiezen ----
    const gekozen = [];
    const zoek = veld("groepzoek");
    const treffers = vorm.querySelector(".sa-groep__treffers");
    const gekozenEl = vorm.querySelector(".sa-groep__gekozen");
    const tekenGekozen = () => {
      gekozenEl.replaceChildren(...gekozen.map((g) => {
        const rij = el("div", "sa-groep__rij");
        rij.append(el("span", "sa-groep__naam", g.name));
        const n = el("input");
        n.type = "number"; n.min = "1"; n.max = "999"; n.value = String(g.aantal);
        n.setAttribute("aria-label", "Exemplaren voor " + g.name);
        n.addEventListener("input", () => { g.aantal = parseInt(n.value, 10); });
        const x = el("button", "sa-groep__weg", "×");
        x.type = "button"; x.title = "Weghalen";
        x.addEventListener("click", () => { gekozen.splice(gekozen.indexOf(g), 1); tekenGekozen(); });
        rij.append(n, el("span", "sa-groep__eenheid", "ex."), x);
        return rij;
      }));
    };
    let zoekTimer = null, zoekNr = 0;
    const kiesGroep = (g) => {
      if (!gekozen.some((x) => x.id === g.id)) gekozen.push({ id: g.id, name: g.name, aantal: 1 });
      zoek.value = ""; treffers.hidden = true; tekenGekozen();
      const n = gekozenEl.querySelector(".sa-groep__rij:last-child input");
      if (n) { n.focus(); n.select(); }
    };
    zoek.addEventListener("input", () => {
      clearTimeout(zoekTimer);
      const term = zoek.value.trim();
      if (!term) { treffers.hidden = true; return; }
      zoekTimer = setTimeout(async () => {
        const nr = ++zoekNr;
        let lijstG = [];
        try { lijstG = await zoekGroepen(term); } catch (_) { /* leeg */ }
        if (nr !== zoekNr) return;
        treffers.replaceChildren(...(lijstG.length ? lijstG.slice(0, 12).map((g) => {
          const li = el("li", "sa-groep__treffer", g.name);
          li.setAttribute("role", "option");
          li.tabIndex = -1;
          li._groep = g;
          li.addEventListener("mousedown", (e) => { e.preventDefault(); kiesGroep(g); });
          li.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); kiesGroep(g); } });
          return li;
        }) : [el("li", "sa-groep__leeg", "Geen groep gevonden")]));
        treffers.hidden = false;
      }, 250);
    });
    zoek.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { const f = treffers.querySelector(".sa-groep__treffer"); if (f) { e.preventDefault(); f.focus(); } }
      if (e.key === "Enter") { e.preventDefault(); const f = treffers.querySelector(".sa-groep__treffer"); if (f && !treffers.hidden) kiesGroep(f._groep); }
      if (e.key === "Escape" && !treffers.hidden) { e.stopPropagation(); treffers.hidden = true; }
    });
    treffers.addEventListener("keydown", (e) => {
      const lis = [...treffers.querySelectorAll(".sa-groep__treffer")];
      const i = lis.indexOf(document.activeElement);
      if (e.key === "ArrowDown" && lis[i + 1]) { e.preventDefault(); lis[i + 1].focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); (lis[i - 1] || zoek).focus(); }
    });
    zoek.addEventListener("blur", () => setTimeout(() => { if (!treffers.contains(document.activeElement)) treffers.hidden = true; }, 150));

    let lijst = [];
    let bestand = bron.blob ? { blob: bron.blob, naam: bron.naam } : null;
    const klaar = () => { bestelKnop.disabled = !(bestand && lijst.length); };

    voorkeuren().then((v) => {
      lijst = v || [];
      const sel = veld("voorkeur");
      sel.replaceChildren(...lijst.map((p, i) => {
        const o = el("option", "", p.name + (p.isDefault ? " (standaard)" : ""));
        o.value = String(i);
        o.selected = !!p.isDefault;
        return o;
      }));
      sel.disabled = !lijst.length;
      const toon = () => { uitleg.textContent = lijst[sel.value] ? samenvatting(lijst[sel.value]) : ""; };
      sel.addEventListener("change", toon);
      toon();
      if (!lijst.length) fout.textContent = "Je hebt geen voorkeuren in het afdrukcentrum. Maak er daar eerst een.";
      klaar();
    }, (e) => { fout.textContent = "Kon je voorkeuren niet ophalen: " + e.message; });

    const bestandKlaar = (b) => {
      bestand = b;
      bestandNaam.textContent = b.naam;
      bestandInfo.textContent = grootte(b.blob.size) + (b.blob.type ? " · " + b.blob.type : "");
      klaar();
    };
    if (bestand) bestandKlaar(bestand);
    else haalBestand(bron.url, bron.naam).then(bestandKlaar, (e) => {
      bestandInfo.textContent = "";
      fout.textContent = "Kon het bestand niet ophalen: " + e.message;
    });

    vorm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (bestelKnop.disabled) return;
      const aantal = parseInt(veld("aantal").value, 10);
      const levering = new Date(veld("levering").value);
      if (!(aantal >= 0)) { fout.textContent = "Geef een aantal exemplaren voor jou (0 mag, als er een groep is)."; return; }
      if (gekozen.some((g) => !(g.aantal >= 1))) { fout.textContent = "Geef per groep minstens een exemplaar."; return; }
      if (!aantal && !gekozen.length) { fout.textContent = "Geen enkele ontvanger: zet een aantal voor jou of kies een groep."; return; }
      if (isNaN(levering) || levering < new Date()) { fout.textContent = "De leverdatum ligt in het verleden."; return; }
      fout.textContent = "";
      bestelKnop.disabled = true;
      bestelKnop.textContent = "Bezig...";
      vorm.querySelectorAll("input, select, textarea").forEach((x) => { x.disabled = true; });
      try {
        await bestel({
          blob: bestand.blob, naam: bestand.naam,
          voorkeur: lijst[veld("voorkeur").value],
          aantal, groepen: gekozen.map((g) => ({ ...g })), levering: isoLokaal(levering),
          opmerking: veld("opmerking").value.trim(),
        });
        lijf.replaceChildren();
        const ok = el("div", "sa-gelukt");
        ok.append(el("p", "sa-gelukt__titel", "Besteld."));
        const wanneer = levering.toLocaleString("nl-BE", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
        const delen = [];
        if (aantal) delen.push(`${aantal} voor jou`);
        for (const g of gekozen) delen.push(`${g.aantal} voor ${g.name}`);
        const totaal = aantal + gekozen.reduce((t, g) => t + g.aantal, 0);
        ok.append(el("p", "", `${totaal} ${totaal === 1 ? "exemplaar" : "exemplaren"} van ${bestand.naam} (${delen.join(", ")}), te leveren ${wanneer}.`));
        const a = el("a", "sa-link", "Bekijk in het afdrukcentrum");
        a.href = "/printing-center";
        a.target = "_blank";
        ok.append(a);
        const knoppen = el("div", "sa-knoppen");
        const k = el("button", "sa-knop sa-knop--hoofd", "Sluiten");
        k.type = "button";
        k.addEventListener("click", sluit);
        knoppen.append(k);
        ok.append(knoppen);
        lijf.append(ok);
        k.focus();
      } catch (err) {
        fout.textContent = "Bestellen mislukt: " + err.message + ". Er is niets besteld, tenzij het afdrukcentrum het anders zegt.";
        bestelKnop.disabled = false;
        bestelKnop.textContent = "Opnieuw proberen";
        vorm.querySelectorAll("input, select, textarea").forEach((x) => { x.disabled = false; });
      }
    });
    setTimeout(() => veld("aantal").focus(), 0);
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
