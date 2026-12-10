// Krijtje, Reserveren: het scherm "Nieuwe reservering" van Smartschool,
// gedraaid. De items staan in de kolommen, de lesuren in de rijen, en de
// dagen staan onder elkaar: verder scrollen is verder in de tijd.
//
// Lezen gaat met dezelfde aanroepen als de module zelf (loadcalendar,
// createnew, showitemdayusage, loadreservationlist). Geschreven wordt er
// alleen na een klik op Reserveer of Annuleer reservering.
(async () => {
  const vraag = new URLSearchParams(location.search);
  const bestand = vraag.get("file");
  if (vraag.get("module") !== "Reservation" || (bestand && bestand !== "index")) return;
  if (!(await KrijtjeAan("reserveren"))) return;
  const L = globalThis.KrijtjeReserveren;
  const thuis = document.getElementById("smscMain");
  if (!L || !thuis || document.getElementById("kr-res")) return;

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
  const standaard = { reserverenDicht: [], reserverenFavorieten: [], reserverenVooraan: true };
  const opslag = await new Promise((k) => {
    try { chrome.storage.local.get(standaard, k); } catch (_) { k(standaard); }
  });
  const onthoud = (x) => { try { chrome.storage.local.set(x); } catch (_) { /* geen opslag */ } };
  const dicht = new Set(opslag.reserverenDicht);
  const favorieten = new Set(opslag.reserverenFavorieten); // "ssID_itemID"
  let vooraan = opslag.reserverenVooraan;
  // Verplicht deze school een toelichting? Dat staat in een script in de pagina.
  const moetToelichting = [...document.scripts].some((s) => /FORCEDESCRIPTION\s*=\s*['"]?(true|1)\b/.test(s.src ? "" : s.textContent));
  const ding = (i) => `${i.ssID}_${i.itemID}`;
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
  const favknop = el("button", { className: "kr-kn kr-fav", title: "Je favorieten links zetten. Een favoriet kies je met de ster boven een kolom.", onclick: () => {
    vooraan = !vooraan;
    onthoud({ reserverenVooraan: vooraan });
    tekenAlles();
  } });
  const legende = el("span", { className: "kr-res-leg" });
  for (const [k, t] of [["vrij", "vrij"], ["gekozen", "gekozen"], ["mijn", "van jou"], ["ander", "bezet"], ["dicht", "kan niet"]]) {
    legende.append(el("i", { className: "kr-" + k }), t);
  }
  const venster = el("div", { id: "kr-res" },
    el("div", { className: "kr-res-kop" },
      el("h1", {}, "Reserveren"),
      el("button", { className: "kr-kn", onclick: () => begin(new Date()) }, "Vandaag"),
      el("label", {}, "Ga naar ", kies),
      el("button", { className: "kr-kn", onclick: () => begin(dagBovenaan()) }, "Vernieuwen"),
      favknop,
      legende,
      el("button", { className: "kr-kn", onclick: () => toon(false) }, "Gewone weergave")),
    rol, balk, tip, melding, dialoog);
  thuis.append(venster, el("button", { id: "kr-res-terug", onclick: () => toon(true) }, "Weergave van Krijtje"));

  function plaats() {
    venster.style.top = `${Math.max(0, Math.round(thuis.getBoundingClientRect().top + scrollY))}px`;
  }
  function toon(aan) {
    document.documentElement.classList.toggle("kr-res-aan", aan);
    try { sessionStorage.setItem("kr-res", aan ? "1" : "0"); } catch (_) { /* geen opslag */ }
    // In de gewone weergave kan er iets gereserveerd zijn: daarna altijd opnieuw ophalen.
    if (aan) { plaats(); begin(dagen.length ? dagBovenaan() : new Date()); }
  }
  addEventListener("resize", () => { plaats(); vul(); });

  function dagBovenaan() {
    const rand = rol.getBoundingClientRect().top + kop.offsetHeight + 4;
    const x = dagen.find((y) => y.tbody.getBoundingClientRect().bottom > rand) || dagen[0];
    return x ? datum(x.d.iso) : new Date();
  }

  // ---------- dagen laden ----------
  function begin(dag) {
    ronde++;
    dagen.length = 0; gebruik.clear(); gekozen.clear();
    tabel.replaceChildren(kop);
    rol.scrollTop = 0;
    const vandaag = datum(nu().iso);
    volgende = new Date(dag.getFullYear(), dag.getMonth(), dag.getDate());
    if (volgende < vandaag) volgende = vandaag;
    kies.min = nu().iso;
    kies.value = L.iso(volgende);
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
            if (!kolommen().length) { volgende = null; voet.textContent = "Er is niets dat je kan reserveren."; return; }
          }
        }
      } catch (fout) {
        if (mijnRonde !== ronde) return;
        voet.replaceChildren(fout.message + " ", el("button", { className: "kr-kn", onclick: () => { voet.textContent = "Laden..."; vul(); } }, "Opnieuw proberen"));
      }
    })().finally(() => { if (bezig === werk) bezig = null; });
    bezig = werk;
  }
  rol.addEventListener("scroll", () => { verbergTip(); if (!voet.querySelector("button")) vul(); }, { passive: true });

  function voegToe(d) {
    if (!dagen.length) { cats = L.lijst(d.data.items); tekenKop(); }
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
  function kolommen() {
    return indeling().flatMap((c) =>
      dicht.has(c.sleutel) ? [{ toe: true }] : c.items.map((item, n) => ({ item, eerste: n === 0 })));
  }
  function tekenKop() {
    favknop.textContent = `${vooraan ? "★" : "☆"} Favorieten vooraan`;
    favknop.setAttribute("aria-pressed", String(vooraan));
    const rij1 = el("tr", {}, el("th", { className: "kr-hoek", rowSpan: 2 }));
    const rij2 = el("tr");
    for (const c of indeling()) {
      const toe = dicht.has(c.sleutel);
      rij1.append(el("th", { className: "kr-cat", colSpan: toe ? 1 : c.items.length },
        el("button", { onclick: () => klap(c.sleutel), ariaExpanded: String(!toe), title: `${c.naam}\nKlik om ${toe ? "open" : "dicht"} te klappen` }, (toe ? "▸ " : "▾ ") + c.naam)));
    }
    for (const k of kolommen()) {
      rij2.append(k.toe ? el("th", { className: "kr-item kr-toe kr-eerste" })
        : el("th", { className: "kr-item" + (k.eerste ? " kr-eerste" : ""), title: [k.item.name, platteTekst(k.item.description)].filter(Boolean).join("\n") }, ster(k.item), el("span", {}, k.item.name)));
    }
    kop.replaceChildren(rij1, rij2);
    requestAnimationFrame(() => venster.style.setProperty("--kr-kop", kop.offsetHeight + "px"));
  }
  function ster(item) {
    const is = favorieten.has(ding(item));
    return el("button", { className: "kr-ster", ariaPressed: String(is), ariaLabel: `${item.name} als favoriet`, title: is ? "Geen favoriet meer" : "Maak favoriet", onclick: () => {
      if (!favorieten.delete(ding(item))) favorieten.add(ding(item));
      onthoud({ reserverenFavorieten: [...favorieten] });
      tekenAlles();
    } }, is ? "★" : "☆");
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
    const { d, tbody } = x, kol = kolommen(), tijd = nu();
    const titel = lang(d.iso) + (d.iso === tijd.iso ? " (vandaag)" : "");
    const rijen = [el("tr", { className: "kr-dag" }, el("th", { colSpan: kol.length + 1 }, el("span", {}, titel)))];
    for (const uur of d.uren) {
      const rij = el("tr", {}, el("th", { className: "kr-uur", title: `${uur.startHour.slice(0, 5)} tot ${uur.endHour.slice(0, 5)}` }, uurnaam(uur)));
      for (const k of kol) {
        const td = el("td", { className: k.eerste || k.toe ? "kr-eerste" : "" });
        if (k.toe) td.classList.add("kr-toe");
        else {
          const t = L.toestand(d, k.item, uur, tijd);
          td.classList.add("kr-" + t.soort);
          if (t.rest && +k.item.classcapacity > 1) td.textContent = t.rest;
          if (t.soort === "vrij" && gekozen.has(`${d.iso}|${t.blok}`)) td.classList.add("kr-gekozen");
          td.krCel = { x, item: k.item, uur, ...t };
        }
        rij.append(td);
      }
      rijen.push(rij);
    }
    tbody.replaceChildren(...rijen);
  }

  // ---------- kiezen: klikken of slepen ----------
  let verf = null;
  const cel = (e) => { const td = e.target.closest && e.target.closest("#kr-res td"); return td && td.krCel ? td : null; };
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
      gekozen.set(s, { iso: d.iso, item: c.item, uur: c.uur, blok: c.blok, rest: c.rest });
    } else gekozen.delete(s);
    td.classList.toggle("kr-gekozen", aan);
    tekenBalk();
  }
  rol.addEventListener("pointerdown", (e) => {
    const td = cel(e);
    if (!td || e.button || bewaart || e.pointerType !== "mouse" || td.krCel.soort !== "vrij") return;
    e.preventDefault();
    verf = !td.classList.contains("kr-gekozen");
    zet(td, verf);
  });
  addEventListener("pointerup", () => { verf = null; });
  rol.addEventListener("click", (e) => {
    const td = cel(e);
    if (!td || bewaart) return;
    if (td.krCel.soort === "mijn") annuleer(td.krCel);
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
    if (!td || e.pointerType === "touch") return;
    if (verf !== null && (e.buttons & 1)) zet(td, verf);
    const c = td.krCel, beurt = tipBeurt;
    hier = kop.rows[1] && kop.rows[1].cells[td.cellIndex - 1];
    if (hier) hier.classList.add("kr-hier");
    tip.replaceChildren(el("b", {}, c.item.name), `${lang(c.x.d.iso)}, ${uurnaam(c.uur)}`);
    if (c.reden) tip.append(el("div", {}, c.reden));
    if (c.rest) tip.append(el("div", {}, `Nog ${c.rest} van ${c.item.classcapacity} vrij`));
    plaatsTip(td);
    if (c.soort !== "ander" && c.soort !== "mijn") return;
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
    balk.hidden = !gekozen.size;
    if (!gekozen.size) { toelichting.value = ""; aantallen.clear(); return; }
    const gr = groepen();
    const regels = el("div", { className: "kr-res-keuze" }, ...gr.map((x) =>
      el("span", {}, el("b", {}, x.item.name), ` ${lang(x.iso)}, ${L.opsomming(x.g.map((y) => uurnaam(y.uur)))}`)));
    // Van sommige dingen zijn er meer: vraag dan hoeveel.
    const velden = [];
    for (const [s, item] of new Map(gr.filter((x) => x.g.some((y) => y.rest)).map((x) => [ding(x.item), x.item]))) {
      const max = Math.min(...[...gekozen.values()].filter((g) => ding(g.item) === s).map((g) => g.rest || 1));
      aantallen.set(s, Math.min(aantallen.get(s) || 1, max));
      if (max > 1) velden.push(el("label", {}, `Aantal ${item.name} `, el("input", { type: "number", min: 1, max, value: aantallen.get(s),
        onchange: (e) => { const v = Math.max(1, Math.min(max, parseInt(e.target.value, 10) || 1)); e.target.value = v; aantallen.set(s, v); } })));
    }
    bewaarknop.textContent = `Reserveer ${aantalUren(gekozen.size)}`;
    balk.replaceChildren(regels, ...velden, toelichting, bewaarknop, wisknop);
  }

  async function bewaar() {
    if (bewaart || !gekozen.size) return;
    const tekst = toelichting.value.trim();
    if (moetToelichting && !tekst) { meld("Je school vraagt een toelichting."); toelichting.focus(); return; }
    const mijnRonde = ronde;
    bewaart = true; bewaarknop.disabled = wisknop.disabled = true;
    const perDag = new Map();
    for (const g of gekozen.values()) perDag.set(g.iso, [...(perDag.get(g.iso) || []), g]);
    const fouten = [];
    let gelukt = 0;
    // Een reservering hoort bij één dag: per dag één keer bewaren.
    for (const [iso, deel] of [...perDag].sort((a, b) => a[0].localeCompare(b[0]))) {
      const x = dagen.find((y) => y.d.iso === iso);
      if (mijnRonde !== ronde || !x) { fouten.push(`${lang(iso)}: niet gereserveerd`); continue; }
      const fout = (t) => fouten.push(`${lang(iso)}: ${t}`);
      const voor = fouten.length;
      try {
        const capa = {};
        for (const g of deel) if (g.rest) capa[ding(g.item)] = aantallen.get(ding(g.item)) || 1;
        for (const a of await commando("savenew", { date: x.d.unix, groupID: 0, mode: "new", selectedblocks: deel.map((g) => g.blok).join("|"), comments: tekst, resecapa: JSON.stringify(capa) })) {
          const d = a.data || {};
          if (a.naam !== "savenewdone" && a.naam !== "silent") fout(platteTekst(d.html || d.msg || d.txt || d.title || (typeof d === "string" ? d : "")) || "Smartschool weigerde de reservering");
        }
      } catch (f) { fout(f.message); }
      // Wat er echt staat, zegt alleen Smartschool: de dag opnieuw ophalen.
      try {
        await herlaadDag(iso);
        const mis = deel.filter((g) => !x.d.mijn.has(g.blok));
        gelukt += deel.length - mis.length;
        if (mis.length && fouten.length === voor) fout("niet alles is gereserveerd");
        // Wat gelukt is of intussen bezet is, kan je niet meer kiezen.
        for (const g of deel) if (L.toestand(x.d, g.item, g.uur, nu()).soort !== "vrij") gekozen.delete(`${iso}|${g.blok}`);
        if (mijnRonde === ronde) tekenDag(x);
      } catch (f) { fout("kon niet nakijken of de reservering bewaard is, herlaad de pagina"); }
    }
    bewaart = false; bewaarknop.disabled = wisknop.disabled = false;
    tekenBalk();
    meld([gelukt ? `${aantalUren(gelukt)} gereserveerd.` : "", ...fouten].filter(Boolean).join("\n"), fouten.length);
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
      const u = await wie(c.x, c.item);
      // infousageown is het merk van Smartschool voor een reservering van jezelf.
      const g = L.lijst((u.hoursInfo || {})[c.uur.hourID]).find((y) => /infousageown/.test(y.class));
      if (!g || !g.groupID) throw new Error("Smartschool zegt niet welke reservering dit is.");
      const lijst = await lees("loadreservationlist", "loadreservationlistdone", { startday: c.x.d.unix, getTotal: "true", continuedList: "false", needed: 25 });
      const inhoud = L.lijst((lijst.listdata || {})[g.groupID]);
      if (!inhoud.length) throw new Error("Deze reservering staat niet in je lijst.");
      const naamUur = (id) => { const y = c.x.d.uren.find((z) => String(z.hourID) === String(id)); return y ? uurnaam(y) : "?"; };
      const noot = platteTekst((u.groupNotesInfo || {})[g.groupID]);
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
})();
