// Krijtje: vakcommentaar in Skore, met alle punten ernaast.
//
// De editor van Skore toont een leerling tegelijk, in een venster dat bij
// inzoomen buiten het scherm loopt, en zonder de punten waarover je schrijft.
// Dit venster zet de hele klas onder elkaar: per leerling de toetsen en taken
// van de periodes van het rapport, het rapportcijfer, en het commentaar.
// Wat je typt, wordt vanzelf bewaard (zie "bewaren" hieronder).
//
// Alles loopt over de RPC van Skore zelf (/modules/Skore/backend/gradebook/),
// met dezelfde aanroepen als de pagina:
//   getNavigation(userID, 0)                      de puntenboeken
//   init(courseIDs, ownerIDs, userID, pathIds, 0, 0)   rapporten, periodes, namen
//   getEvaluations(periodID, userID, courseIDs, pathIds[1], pathIds[2], pathIds)
//   getReportsResults(pathIds, courseIDs, reportID, userID)
//   commenteditorRpc.saveComment(reportID, classID, pupilID, courseID, tekst, pathIds)
// Bij saveComment komen leerling en klas uit de rij (pupil_<id>_<klas>) en het
// vak uit de kolom (<vak>_info), precies zoals openCommentEditor in de bundel.
//
// Voorbeeldcommentaren komen uit het archief van Skore zelf (dezelfde lijst als
// "Eigen commentaren" en "Schoolcommentaren" in de editor van Skore):
//   getArchive(0, userID) en getArchive(0, 0)    eigen en school
//   saveTextToArchive(userID, tekst)             nieuw voorbeeld, geeft miniID
//   saveChanges(miniID, tekst, tags)             tekst of tags aanpassen
//   deleteArchive([String(miniID)])              verwijderen (zoals onDeleteMini
//                                                in de bundel; geeft {state: 1})
// De tags staan in het veld "Hints" van Skore, dus de filter daar werkt mee.
// Krijtje rangschikt op drie soorten tags: het soort rapport (dw, kr, t, ex),
// het semester (sem1, sem2) en het niveau van de leerling op het rapport
// (onvoldoende <50, krap 50-60, voldoende 60-70, goed 70-85, sterk vanaf 85).
// $voornaam$ (ook $naam$) en $familienaam$ worden bij het invoegen ingevuld.
// Een voorbeeld met de tag `slot` is een slotzin ("Veel succes met de
// examens!"): die komt achteraan, bij een leerling of bij de hele klas.
//
// `init` zet aan de serverkant welk boek open staat. Wie hier een ander boek
// kiest dan het puntenboek ernaast, verandert dat dus ook voor de pagina; bij
// het sluiten herladen we de pagina daarom als we een boek geopend hebben.

(async () => {
  if (window.top !== window || !document.querySelector("#smscMain")) return;
  if (!(await KrijtjeAan("skoreCommentaar"))) return;
  globalThis.KrijtjeNieuw?.("skoreCommentaar");

  const RPC = "/modules/Skore/backend/gradebook/rpc.php";
  const COMMENTAAR_RPC = "/modules/Skore/backend/gradebook/commenteditorRpc.php";

  const html = document.documentElement.innerHTML;
  const userID = Number((html.match(/"initialScope":\{"user":\{"id":"\d+_(\d+)_/) || html.match(/"userID"\s*:\s*"?(\d+)/) || [])[1]);

  function el(tag, cls, tekst) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  }

  async function rpc(methode, params, pad = RPC) {
    const body = new URLSearchParams({
      rpc_sessionobj: JSON.stringify({ requestSource: "skore-web", timelimit: null, client_epoch: Math.floor(Date.now() / 1000) }),
      rpc_requestType: "requestData",
      rpc_method: methode,
      rpc_params: JSON.stringify(params),
    });
    const r = await fetch(pad, { method: "POST", body, credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" } });
    if (!r.ok) throw new Error(`Skore antwoordde met HTTP ${r.status}`);
    const j = await r.json();
    if (j && typeof j === "object" && "result" in j) return j.result;
    throw new Error("Skore gaf een onverwacht antwoord" + (j && j.error ? ": " + (j.error.message || j.error) : ""));
  }

  const tekstVan = (h) => {
    const d = new DOMParser().parseFromString(`<body>${h || ""}</body>`, "text/html");
    return d.body.textContent.replace(/\s+/g, " ").trim();
  };
  const b64 = (s) => { try { return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))); } catch (_) { return ""; } };

  // Een commentaarcel is een div met de tekst in base64 in `tooltip` (leeg:
  // geen tooltip). `readonly` staat er altijd op, want Skore bewerkt hem in een
  // apart venster; `gbc_closed` betekent dat jij hem niet mag invullen.
  function commentaarUit(h) {
    const d = new DOMParser().parseFromString(`<body>${h || ""}</body>`, "text/html");
    const inp = d.querySelector("input, textarea");
    if (inp) return { tekst: inp.value || inp.getAttribute("value") || "", alleenLezen: inp.readOnly || inp.disabled, max: Number(inp.getAttribute("maxlength")) || 0 };
    const div = d.querySelector("[tooltip]");
    const ro = !!d.querySelector(".gbc_closed");
    if (div) return { tekst: b64(div.getAttribute("tooltip")), alleenLezen: ro, max: 0 };
    return { tekst: d.body.textContent.trim(), alleenLezen: ro, max: 0 };
  }

  // Een tabel van Skore komt als `stream` (een lijst cellen {r, c, v}) of als
  // `data` (per kolom {id, rows: [{id, value}]}). Een stream die geen lijst is
  // ("Maybe Stream comes later", zegt Skore zelf) betekent: geen cellen.
  const alsLijst = (x) => (Array.isArray(x) ? x : []);
  function cellenVan(tabel) {
    if (!tabel || typeof tabel !== "object") return [];
    if (Array.isArray(tabel.stream)) return tabel.stream;
    return alsLijst(tabel.data).flatMap((k) => alsLijst(k && k.rows).map((r) => ({ c: k.id, r: r.id, v: r.value })));
  }

  // Een punt: het ruwe getal staat in `raw`, anders de tekst (AFW, Z, ...).
  function puntUit(h) {
    const d = new DOMParser().parseFromString(`<body>${h || ""}</body>`, "text/html");
    const g = d.querySelector(".gbc");
    if (!g) return null;
    const raw = g.getAttribute("raw");
    const tekst = g.textContent.replace(/ /g, " ").trim();
    if (raw != null && raw !== "" && !isNaN(Number(raw))) return { getal: Number(raw), tekst: tekst || raw };
    return tekst ? { getal: null, tekst } : null;
  }

  // ---------- de boeken ----------

  async function boeken() {
    const nav = await rpc("getNavigation", [userID, 0]);
    const uit = [];
    const loop = (knopen) => {
      for (const k of alsLijst(knopen)) {
        const ids = (k.crum && k.crum.ids) || [];
        if (ids.length === 3) {
          for (const d of alsLijst(k.data)) {
            const i = (d && d.data) || {};
            if (String(i.userID) !== String(userID)) continue;
            uit.push({
              naam: tekstVan(k.raw || ""), vak: tekstVan(d.coursename || d.content || ""),
              lesgroep: String(ids[1]) === "-1", pad: ids, course: String(i.courseID), owner: String(i.ownerID),
            });
          }
        }
        loop(k.children);
      }
    };
    loop(nav.navigation);
    uit.sort((a, b) => (b.lesgroep - a.lesgroep) || a.naam.localeCompare(b.naam));
    return uit;
  }

  // ---------- het venster ----------

  let venster = null;
  let boekGeopend = false;
  const staat = { boeken: [], boek: null, init: null, rapport: null, rijen: [], vuil: new Set(), archief: null, actief: null, namenCache: new Map() };

  // ---------- tags ----------

  const SOORTEN = ["dw", "kr", "t", "ex"];
  const SEMESTERS = ["sem1", "sem2"];
  const NIVEAUS = ["onvoldoende", "krap", "voldoende", "goed", "sterk"];
  const tagsVan = (s) => String(s || "").toLowerCase().split(/[\s,;#]+/).filter(Boolean);
  function soortVan(rapport) {
    const n = String(rapport.name || rapport.title || "").toUpperCase();
    if (/EX/.test(n)) return "ex";
    if (/^KR|[-\s]KR/.test(n)) return "kr";
    if (/DW/.test(n)) return "dw";
    if (/(^|[-\s])T\d*$|^T\d/.test(n)) return "t";
    return "";
  }
  function semesterVan(rapport) {
    const d = new Date(rapport.timestamp || Date.now());
    // Tot eind januari hoort een rapport bij het eerste semester (kerstexamens).
    return d.getMonth() >= 1 && d.getMonth() <= 7 ? "sem2" : "sem1";
  }
  function niveauVan(pct) {
    if (pct == null || isNaN(pct)) return "";
    return pct < 50 ? "onvoldoende" : pct < 60 ? "krap" : pct < 70 ? "voldoende" : pct < 85 ? "goed" : "sterk";
  }
  // Hoe goed een voorbeeld past: een tag uit dezelfde soort die klopt telt
  // mee, een die tegenspreekt telt zwaar tegen, geen tag is neutraal.
  function score(item, ctx) {
    const t = new Set(tagsVan(item.tags));
    let sc = 0;
    for (const [lijst, waarde, gewicht] of [[NIVEAUS, ctx.niveau, 3], [SOORTEN, ctx.soort, 2], [SEMESTERS, ctx.sem, 1]]) {
      if (!waarde) continue;
      const heeft = lijst.filter((x) => t.has(x));
      if (!heeft.length) continue;
      sc += heeft.includes(waarde) ? gewicht : -gewicht * 2;
    }
    return sc;
  }

  function sleutelBoek(b) { return b.pad.join("|") + "|" + b.course; }

  async function open() {
    if (venster) { venster.hidden = false; return; }
    venster = el("div", "kr-sk");
    venster.setAttribute("role", "dialog");
    venster.setAttribute("aria-label", "Vakcommentaar");
    venster.innerHTML = `
      <div class="kr-sk__kader">
        <div class="kr-sk__kop">
          <h2>Vakcommentaar</h2>
          <label>Puntenboek <select class="kr-sk__boek"></select></label>
          <label>Rapport <select class="kr-sk__rapport"></select></label>
          <span class="kr-sk__status" aria-live="polite"></span>
          <button type="button" class="kr-sk__alles" hidden title="Bewaar alle rijen die niet vanzelf bewaard konden worden">Alles bewaren</button>
          <button type="button" class="kr-sk__beheerknop">Voorbeelden beheren</button>
          <button type="button" class="kr-sk__sluit" title="Sluiten (Esc)">×</button>
        </div>
        <div class="kr-sk__uitleg"></div>
        <div class="kr-sk__lijf">
          <div class="kr-sk__tabel"></div>
          <aside class="kr-sk__vb" hidden aria-label="Voorbeeldcommentaren"></aside>
        </div>
        <div class="kr-sk__beheer" hidden></div>
      </div>`;
    document.body.append(venster);
    venster.querySelector(".kr-sk__sluit").addEventListener("click", sluit);
    venster.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); sluit(); } });
    venster.querySelector(".kr-sk__boek").addEventListener("change", (e) => kiesBoek(staat.boeken[Number(e.target.value)]));
    venster.querySelector(".kr-sk__rapport").addEventListener("change", async (e) => {
      const id = e.target.value;
      await kiesRapport(id);
      // Onthouden voor de volgende klas, ook na het herladen bij het sluiten.
      if (staat.rapport && String(staat.rapport.id) === id) {
        try { sessionStorage.setItem("kr-sk-rapport", JSON.stringify(KrijtjeSkore.keuze(staat.rapport))); } catch (_) { /* leeg */ }
      }
    });
    venster.querySelector(".kr-sk__alles").addEventListener("click", () => allesBewaren());
    venster.querySelector(".kr-sk__beheerknop").addEventListener("click", () => toonBeheer(venster.querySelector(".kr-sk__beheer").hidden));

    zetStatus("Puntenboeken ophalen...");
    laadArchief();
    try {
      staat.boeken = await boeken();
    } catch (e) { zetStatus("Kon de puntenboeken niet ophalen: " + e.message, true); return; }
    const sel = venster.querySelector(".kr-sk__boek");
    sel.replaceChildren(...staat.boeken.map((b, i) => {
      const o = el("option", "", b.naam + (b.lesgroep ? "" : " · " + b.vak));
      o.value = String(i);
      return o;
    }));
    let vorig = "";
    try { vorig = localStorage.getItem("kr-sk-boek") || ""; } catch (_) { /* leeg */ }
    const i = Math.max(0, staat.boeken.findIndex((b) => sleutelBoek(b) === vorig));
    sel.value = String(i);
    if (staat.boeken.length) kiesBoek(staat.boeken[i]); else zetStatus("Geen puntenboeken gevonden.", true);
  }

  async function sluit() {
    // Wat nog op de pauze wacht, eerst bewaren.
    if (staat.vuil.size) await allesBewaren(true);
    if (!venster) return;
    if (staat.vuil.size && !confirm(`${staat.vuil.size} commentaar ${staat.vuil.size === 1 ? "is" : "zijn"} nog niet bewaard. Toch sluiten?`)) return;
    stopRijen();
    venster.remove();
    venster = null;
    // Het puntenboek ernaast rekent op het boek dat Skore open denkt te hebben.
    if (boekGeopend) location.reload();
  }

  function zetStatus(t, fout) {
    if (!venster) return;
    const s = venster.querySelector(".kr-sk__status");
    s.textContent = t || "";
    s.classList.toggle("kr-sk__status--fout", !!fout);
  }

  async function kiesBoek(b) {
    if (staat.vuil.size) await allesBewaren(true);
    if (staat.vuil.size && !confirm("Er is commentaar dat nog niet bewaard is. Toch van puntenboek wisselen?")) {
      venster.querySelector(".kr-sk__boek").value = String(staat.boeken.indexOf(staat.boek));
      return;
    }
    stopRijen();
    staat.boek = b;
    try { localStorage.setItem("kr-sk-boek", sleutelBoek(b)); } catch (_) { /* leeg */ }
    zetStatus("Puntenboek openen...");
    venster.querySelector(".kr-sk__tabel").replaceChildren();
    try {
      boekGeopend = true;
      staat.init = await rpc("init", [[b.course], [b.owner], userID, b.pad, 0, 0]);
    } catch (e) { zetStatus("Kon het puntenboek niet openen: " + e.message, true); return; }
    const rapporten = alsLijst(staat.init.reports);
    const sel = venster.querySelector(".kr-sk__rapport");
    sel.replaceChildren(...rapporten.map((r) => {
      const o = el("option", "", (r.name || r.title || r.id) + (Number(r.open) ? "" : " (gesloten)"));
      o.value = String(r.id);
      return o;
    }));
    // Het eerste open rapport waar jij commentaar mag schrijven. Een
    // klassenraadrapport staat open maar is niet van de vakleerkracht; dan
    // het volgende open rapport.
    if (!rapporten.length) { zetStatus("Dit puntenboek heeft geen rapporten.", true); return; }
    const open = rapporten.filter((r) => Number(r.open));
    const kandidaten = open.length ? open : [rapporten[rapporten.length - 1]];
    // Koos je in een vorige klas zelf een rapport, dan dat.
    let gekozen = null;
    try { gekozen = JSON.parse(sessionStorage.getItem("kr-sk-rapport")); } catch (_) { /* leeg */ }
    const zelfde = rapporten[KrijtjeSkore.plaats(rapporten, gekozen)];
    if (zelfde) kandidaten.splice(0, kandidaten.length, zelfde);
    for (const r of kandidaten) {
      sel.value = String(r.id);
      await kiesRapport(String(r.id));
      if (staat.rijen.some((x) => !x.veld.readOnly)) break;
    }
  }

  async function kiesRapport(id) {
    if (staat.vuil.size) await allesBewaren(true);
    if (staat.vuil.size && !confirm("Er is commentaar dat nog niet bewaard is. Toch van rapport wisselen?")) {
      venster.querySelector(".kr-sk__rapport").value = String(staat.rapport.id);
      return;
    }
    stopRijen();
    const b = staat.boek;
    const rapport = alsLijst(staat.init.reports).find((r) => String(r.id) === String(id));
    staat.rapport = rapport;
    zetStatus("Punten en commentaar ophalen...");
    venster.querySelector(".kr-sk__tabel").replaceChildren();
    try {
      const res = await rpc("getReportsResults", [b.pad, [b.course], String(id), userID]);
      // Welke periodes het rapport omvat, staat in de kolomkoppen ("DW1", "EX1").
      const koppen = new Map(cellenVan(res && res.comps).map((c) => [String(c.c), tekstVan(c.v)]));
      const periodes = alsLijst(staat.init.periods).filter((p) => [...koppen.values()].some((k) => k.includes(p.name)));
      const evals = [];
      for (const p of periodes.length ? periodes : alsLijst(staat.init.periods)) {
        zetStatus(`Punten van ${p.fullname || p.name} ophalen...`);
        const ev = await rpc("getEvaluations", [String(p.id), userID, [b.course], String(b.pad[1]), String(b.pad[2]), b.pad]);
        evals.push({ periode: p, ev });
      }
      bouw(res, koppen, evals);
    } catch (e) {
      console.error("Krijtje, Vakcommentaar:", e);
      zetStatus("Kon het rapport niet ophalen: " + e.message, true);
    }
  }

  function bouw(res, koppen, evals) {
    const rapportOpen = !!Number(staat.rapport.open);
    const max = Number(res.length) || 0;

    // Leerlingen in de volgorde van het puntenboek. Een rij clavg_<klas> is
    // de kop van een klas; de eerste is het gemiddelde van het hele boek. In
    // een lesgroep dragen alle leerlingrijen de klas van de lesgroep, dus de
    // klas volgt uit die volgorde en niet uit de rij.
    const namen = new Map();
    const volgorde = [];
    let eersteGemiddelde = true;
    for (const c of cellenVan(staat.init.left_0)) {
      if (typeof c.r !== "string") continue;
      if (c.r.startsWith("clavg_")) {
        if (eersteGemiddelde) { eersteGemiddelde = false; continue; }
        volgorde.push({ kop: tekstVan(c.v) });
      } else if (c.r.startsWith("pupil_")) {
        namen.set(c.r, tekstVan(c.v).replace(/^\d+\.\s*/, ""));
        volgorde.push(c.r);
      }
    }
    // Een kop zonder leerlingen eronder (de volgorde is niet wat we denken) weg.
    for (let i = volgorde.length - 1; i >= 0; i--) {
      if (typeof volgorde[i] === "object" && (i === volgorde.length - 1 || typeof volgorde[i + 1] === "object")) volgorde.splice(i, 1);
    }

    // Toetsen en taken: per periode de koppen, per leerling de punten.
    const kolommen = [];
    const punten = new Map();
    for (const { periode, ev } of evals) {
      for (const h of alsLijst(ev && ev.head)) {
        kolommen.push({ id: String(h.refID || h.evaluationID), alt: String(h.evaluationID), titel: h.title || "", datum: h.date || "", max: Number(h.max) || 0, periode: periode.name, soort: h.component || "" });
      }
      for (const c of cellenVan(ev && ev.details)) {
        if (typeof c.r === "string" && c.r.startsWith("pupil_")) punten.set(c.r + "|" + c.c, puntUit(c.v));
      }
    }
    kolommen.sort((a, b) => (a.periode.localeCompare(b.periode)) || a.datum.localeCompare(b.datum));

    // Het rapport: cijferkolommen en de commentaarkolom per vak.
    const rapportKolommen = [...koppen.keys()].filter((c) => !c.endsWith("_info"));
    const cellen = new Map();
    for (const c of cellenVan(res && res.results)) {
      if (typeof c.r === "string" && c.r.startsWith("pupil_")) cellen.set(c.r + "|" + c.c, c.v);
    }
    const infoKol = [...koppen.keys()].find((c) => c.endsWith("_info"));

    const uitleg = venster.querySelector(".kr-sk__uitleg");
    uitleg.textContent = (rapportOpen ? "Rapport open" : "Rapport gesloten: alleen lezen")
      + (staat.rapport.timestamp ? ` · sluit ${new Date(staat.rapport.timestamp).toLocaleString("nl-BE", { dateStyle: "medium", timeStyle: "short" })}` : "")
      + (max ? ` · hoogstens ${max} tekens` : "")
      + (rapportOpen ? " · wat je typt, wordt vanzelf bewaard" : "") + " · klik op een kolomkop voor de volledige titel";

    const tabel = el("table", "kr-sk__t");
    const thead = el("thead");
    const kop = el("tr");
    kop.append(el("th", "kr-sk__naam", "Leerling"));
    for (const c of rapportKolommen) kop.append(el("th", "kr-sk__rap", koppen.get(c) || c));
    for (const k of kolommen) {
      const th = el("th", "kr-sk__toets");
      th.title = `${k.titel} · ${k.datum} · op ${k.max} · ${k.periode}${k.soort ? " · " + k.soort : ""}`;
      th.append(el("span", "kr-sk__toetstitel", k.titel), el("span", "kr-sk__toetsmax", `/${k.max} · ${k.datum.slice(5).split("-").reverse().join("/")}`));
      kop.append(th);
    }
    kop.append(el("th", "kr-sk__comm", "Commentaar"));
    thead.append(kop);
    tabel.append(thead);

    const tbody = el("tbody");
    staat.rijen = [];
    const span = 2 + kolommen.length + rapportKolommen.length;
    for (const r of volgorde) {
      if (typeof r === "object") {
        const tr = el("tr", "kr-sk__klas");
        const td = el("td", "", r.kop);
        td.colSpan = span;
        tr.append(td);
        tbody.append(tr);
        continue;
      }
      const [, pupilID, classID] = r.split("_");
      const tr = el("tr");
      tr.append(el("td", "kr-sk__naam", namen.get(r) || r));
      for (const c of rapportKolommen) {
        const td = el("td", "kr-sk__rapcel", tekstVan(cellen.get(r + "|" + c) || ""));
        const getal = parseFloat(td.textContent.replace(",", "."));
        if (!isNaN(getal) && getal < 50) td.classList.add("kr-sk__punt--onder");
        tr.append(td);
      }
      for (const k of kolommen) {
        const p = punten.get(r + "|" + k.id) || punten.get(r + "|" + k.alt);
        const td = el("td", "kr-sk__punt");
        if (p) {
          td.textContent = p.tekst;
          if (p.getal != null && k.max) {
            const pct = p.getal / k.max;
            td.classList.add(pct < 0.5 ? "kr-sk__punt--onder" : pct >= 0.85 ? "kr-sk__punt--hoog" : "kr-sk__punt--ok");
          }
        }
        tr.append(td);
      }
      const td = el("td", "kr-sk__comm");
      if (infoKol) {
        const cel = commentaarUit(cellen.get(r + "|" + infoKol));
        const courseID = infoKol.split("_")[0];
        const pcts = rapportKolommen.map((c) => parseFloat(tekstVan(cellen.get(r + "|" + c) || "").replace(",", "."))).filter((x) => !isNaN(x));
        const pct = pcts.length ? pcts[pcts.length - 1] : null;
        // Rapport en boek horen bij de rij: een bewaring die nog loopt als je
        // van rapport wisselt, gaat zo toch naar het juiste rapport.
        const rij = { pupilID, classID, courseID, origineel: cel.tekst, tr, naam: namen.get(r) || "", sleutel: r + "|" + infoKol,
          boek: staat.boek, rapportID: String(staat.rapport.id), levend: true, timer: null, bezig: null, wachtend: null, geweigerd: null,
          ctx: { soort: soortVan(staat.rapport), sem: semesterVan(staat.rapport), niveau: niveauVan(pct), pct } };
        const veld = el("textarea", "kr-sk__veld");
        veld.value = cel.tekst;
        veld.rows = 1;
        const lengte = cel.max || max;
        if (lengte) veld.maxLength = lengte;
        veld.readOnly = !rapportOpen || cel.alleenLezen;
        veld.setAttribute("aria-label", "Commentaar voor " + (namen.get(r) || "leerling"));
        const onder = el("div", "kr-sk__onder");
        const teller = el("span", "kr-sk__teller");
        // De knop staat er alleen als vanzelf bewaren niet lukte of niet mocht.
        const knop = el("button", "kr-sk__bewaar", "Bewaren");
        knop.type = "button";
        knop.hidden = true;
        const melding = el("span", "kr-sk__melding");
        onder.append(teller, melding, knop);
        rij.veld = veld; rij.knop = knop; rij.melding = melding;
        const tel = () => {
          teller.textContent = lengte ? `${veld.value.length} / ${lengte}` : `${veld.value.length}`;
          teller.classList.toggle("kr-sk__teller--vol", lengte && veld.value.length > lengte * 0.9);
        };
        const groei = () => { veld.style.height = "auto"; veld.style.height = Math.min(veld.scrollHeight + 2, 400) + "px"; };
        veld.addEventListener("focus", () => { groei(); toonVoorbeelden(rij); });
        veld.addEventListener("input", () => {
          tel(); groei();
          zetRij(rij, "");
          plan(rij);
        });
        // Het vak verlaten: meteen bewaren, niet op de pauze wachten.
        veld.addEventListener("blur", () => { if (rij.timer || veld.value !== rij.origineel) plan(rij, true); });
        veld.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); clearTimeout(rij.timer); rij.timer = null; bewaar(rij); } });
        knop.addEventListener("click", () => { clearTimeout(rij.timer); rij.timer = null; bewaar(rij); });
        const vak = el("div", "kr-sk__commvak");
        vak.append(veld, onder);
        td.append(vak);
        // Ergens in de cel klikken zet de cursor achteraan in het commentaar.
        td.addEventListener("click", (e) => {
          if (veld.readOnly || e.target === veld || e.target.closest("button")) return;
          veld.focus();
          veld.setSelectionRange(veld.value.length, veld.value.length);
        });
        tel();
        requestAnimationFrame(groei);
        staat.rijen.push(rij);
      } else {
        td.textContent = "Geen commentaarkolom in dit rapport.";
      }
      tr.append(td);
      tbody.append(tr);
    }
    tabel.append(tbody);
    venster.querySelector(".kr-sk__tabel").replaceChildren(tabel);
    staat.actief = null;
    const vb = venster.querySelector(".kr-sk__vb");
    if (vb) vb.hidden = true;
    venster.querySelector(".kr-sk__alles").hidden = true;
    zetStatus(`${staat.rijen.length} leerlingen · ${kolommen.length} toetsen en taken`);
  }

  // ---------- bewaren ----------
  //
  // Wat je typt, wordt vanzelf bewaard: na een pauze van PAUZE ms, of zodra je
  // het vak verlaat. Per rij loopt er nooit meer dan één bewaring tegelijk;
  // wat intussen nog gevraagd wordt, wacht en komt daarna (één keer).
  // Vanzelf bewaren doet nooit iets wat je niet bedoelde:
  //  - een leeg vak wist het bewaarde commentaar pas als je op Wissen klikt;
  //  - veranderde een collega het intussen, dan vragen we het eerst. Zeg je
  //    nee, dan vragen we het niet bij elke pauze opnieuw: pas bij een klik op
  //    Bewaren, of als het in Skore nog eens verandert.
  const PAUZE = 1500;

  // Het commentaar zoals het nu in Skore staat, per rij (pupil_..|vak_info).
  // Vlak voor het bewaren: heeft iemand (een collega, of jij in Skore zelf)
  // het intussen veranderd, dan overschrijven we het niet zonder te vragen.
  async function huidigCommentaar(b, rapportID) {
    const res = await rpc("getReportsResults", [b.pad, [b.course], String(rapportID), userID]);
    return new Map(cellenVan(res && res.results).map((c) => [String(c.r) + "|" + String(c.c), commentaarUit(c.v).tekst]));
  }

  // De melding en de knop van een rij, en of hij nog niet bewaard is (geel).
  function zetRij(rij, tekst, soort, knopTekst) {
    rij.melding.textContent = tekst || "";
    rij.melding.className = "kr-sk__melding" + (soort ? " kr-sk__melding--" + soort : "");
    rij.knop.hidden = !knopTekst;
    if (knopTekst) rij.knop.textContent = knopTekst;
    const vuil = rij.veld.value !== rij.origineel;
    rij.tr.classList.toggle("kr-sk__rij--vuil", vuil);
    if (vuil && rij.levend) staat.vuil.add(rij); else staat.vuil.delete(rij);
    if (venster) venster.querySelector(".kr-sk__alles").hidden = !staat.rijen.some((x) => x.levend && !x.knop.hidden);
  }

  function plan(rij, meteen) {
    clearTimeout(rij.timer);
    rij.timer = null;
    if (meteen) bewaar(rij, { vanzelf: true });
    else rij.timer = setTimeout(() => { rij.timer = null; bewaar(rij, { vanzelf: true }); }, PAUZE);
  }

  // Ander rapport, ander boek of venster dicht: de rijen doen niets meer.
  function stopRijen() {
    for (const r of staat.rijen) { r.levend = false; clearTimeout(r.timer); r.timer = null; }
    staat.vuil.clear();
  }

  // Een bewaring in de rij zetten. Loopt er al een, dan wacht deze erop; staat
  // er al een te wachten, dan doet die het (een klik maakt er een "hand" van).
  function bewaar(rij, opties = {}) {
    const w = rij.wachtend;
    if (w) {
      if (!opties.vanzelf) w.hand = true;
      if (opties.nu) w.nu = opties.nu;
      return w.p;
    }
    const nieuw = { hand: !opties.vanzelf, nu: opties.nu };
    nieuw.p = (rij.bezig || Promise.resolve()).then(() => {
      rij.wachtend = null;
      const p = probeer(rij, nieuw);
      rij.bezig = p;
      return p.finally(() => { if (rij.bezig === p) rij.bezig = null; });
    });
    rij.wachtend = nieuw;
    return nieuw.p;
  }

  async function probeer(rij, w) {
    if (!rij.levend) return;
    const tekst = rij.veld.value;
    if (tekst === rij.origineel) {
      if (rij.melding.classList.contains("kr-sk__melding--fout")) zetRij(rij, "");
      return;
    }
    if (!tekst.trim()) {
      if (!rij.origineel.trim()) return zetRij(rij, "");
      if (!w.hand) return zetRij(rij, "Leeg: het bewaarde commentaar blijft staan tot je op Wissen klikt.", "fout", "Wissen");
    }
    zetRij(rij, "Bewaren...");
    try {
      const nu = w.nu || await huidigCommentaar(rij.boek, rij.rapportID);
      const daar = nu.get(rij.sleutel);
      if (daar !== undefined && daar !== rij.origineel && daar !== tekst) {
        if (!w.hand && daar === rij.geweigerd) throw new Error("intussen veranderd in Skore; jouw tekst staat nog in het vak. Klik Bewaren om toch te vervangen.");
        if (!confirm(`Het commentaar van ${rij.naam || "deze leerling"} is intussen veranderd in Skore (door een collega, of door jou in een ander venster). Daar staat nu:\n\n${daar || "(leeg)"}\n\nToch vervangen door jouw tekst?`)) {
          rij.geweigerd = daar;
          throw new Error("intussen veranderd in Skore; jouw tekst staat nog in het vak. Klik Bewaren om toch te vervangen.");
        }
      }
      const res = await rpc("saveComment", [rij.rapportID, rij.classID, rij.pupilID, rij.courseID, tekst, rij.boek.pad], COMMENTAAR_RPC);
      if (!res || Number(res.savedState) !== 1) throw new Error("Skore bevestigde het niet");
      rij.origineel = tekst;
      rij.geweigerd = null;
      // Typte je intussen verder, dan staat de volgende bewaring al klaar.
      zetRij(rij, rij.veld.value === tekst ? (tekst.trim() ? "Bewaard" : "Gewist") : "", "ok");
    } catch (e) {
      zetRij(rij, "Niet bewaard: " + e.message, "fout", "Bewaren");
    }
  }

  // Alle rijen die nog niet bewaard zijn, met één keer nakijken wat er nu in
  // Skore staat. `vanzelf`: zoals na een pauze (bij sluiten of wisselen), dus
  // geen lege vakken wissen en een geweigerde vraag niet opnieuw stellen.
  async function allesBewaren(vanzelf = false) {
    const te = [...staat.vuil];
    if (!te.length) return;
    for (const r of te) { clearTimeout(r.timer); r.timer = null; }
    zetStatus("Nakijken of er intussen iets veranderde...");
    let nu;
    try { nu = await huidigCommentaar(staat.boek, staat.rapport.id); } catch (e) { zetStatus("Niets bewaard: kon niet nakijken wat er nu in Skore staat (" + e.message + ").", true); return; }
    let n = 0;
    for (const rij of te) { zetStatus(`Bewaren: ${++n} van ${te.length}...`); await bewaar(rij, { nu, vanzelf }); }
    zetStatus(staat.vuil.size ? `${staat.vuil.size} niet bewaard, zie de rijen in het geel.` : `${te.length} bewaard.`, !!staat.vuil.size);
  }

  window.addEventListener("beforeunload", (e) => { if (venster && staat.vuil.size) { e.preventDefault(); e.returnValue = ""; } });

  // ---------- voorbeeldcommentaren ----------

  async function laadArchief() {
    try {
      const [eigen, school] = await Promise.all([
        rpc("getArchive", [0, userID], COMMENTAAR_RPC),
        rpc("getArchive", [0, 0], COMMENTAAR_RPC).catch(() => null),
      ]);
      const lijst = (r, bron) => alsLijst(r && r.items).filter((x) => x && String(x.content || "").trim())
        .map((x) => ({ id: Number(x.miniID), tekst: String(x.content || ""), tags: String(x.tags || ""), bron }));
      staat.archief = [...lijst(eigen, "eigen"), ...lijst(school, "school")];
    } catch (e) {
      staat.archief = [];
      staat.archiefFout = e.message;
    }
    if (staat.actief) toonVoorbeelden(staat.actief);
    if (venster && !venster.querySelector(".kr-sk__beheer").hidden) tekenBeheer();
  }

  // Voornaam en familienaam, voor $naam$ en $familienaam$. Skore kent ze apart
  // in getProperties; de naam in de lijst is een weergave.
  async function naamDelen(rij) {
    const k = rij.pupilID + "_" + rij.classID;
    if (staat.namenCache.has(k)) return staat.namenCache.get(k);
    let delen = null;
    try {
      const p = await rpc("getProperties", [rij.classID, String(staat.rapport.id), rij.courseID, rij.pupilID, false, staat.boek.pad], COMMENTAAR_RPC);
      if (p && (p.name || p.surname)) delen = { naam: String(p.name || "").trim(), familienaam: String(p.surname || "").trim() };
    } catch (_) { /* terugval hieronder */ }
    if (!delen) {
      const [a, b] = rij.naam.includes(",") ? rij.naam.split(",").map((x) => x.trim()) : [rij.naam, ""];
      delen = b ? { naam: b, familienaam: a } : { naam: rij.naam, familienaam: "" };
    }
    staat.namenCache.set(k, delen);
    return delen;
  }

  function invullen(tekst, d) {
    return tekst.replace(/\$(voornaam|naam)\$/gi, d.naam).replace(/\$(familienaam|achternaam)\$/gi, d.familienaam);
  }

  function toonVoorbeelden(rij) {
    staat.actief = rij;
    staat.rijen.forEach((x) => x.tr.classList.toggle("kr-sk__rij--actief", x === rij));
    const vb = venster && venster.querySelector(".kr-sk__vb");
    if (!vb) return;
    vb.hidden = false;
    const filterOud = vb.querySelector(".kr-sk__vbzoek");
    const zoekTerm = filterOud ? filterOud.value : "";
    const bronOud = vb.dataset.bron || "eigen";
    vb.replaceChildren();

    const kop = el("div", "kr-sk__vbkop");
    kop.append(el("h3", "", "Voorbeelden"));
    const sluitKnop = el("button", "kr-sk__vbsluit", "×");
    sluitKnop.type = "button"; sluitKnop.title = "Voorbeelden verbergen";
    sluitKnop.addEventListener("click", () => { vb.hidden = true; });
    kop.append(sluitKnop);
    vb.append(kop);

    const c = rij.ctx;
    const wie = el("div", "kr-sk__vbwie");
    wie.append(el("strong", "", rij.naam || "Leerling"));
    const chips = el("div", "kr-sk__chips");
    for (const t of [c.soort, c.sem, c.niveau].filter(Boolean)) chips.append(el("span", "kr-sk__chip kr-sk__chip--" + t, t));
    if (c.pct != null) chips.append(el("span", "kr-sk__vbpct", `${String(c.pct).replace(".", ",")}%`));
    wie.append(chips);
    vb.append(wie);

    const tabs = el("div", "kr-sk__vbtabs");
    for (const [b, label] of [["eigen", "Eigen"], ["school", "School"]]) {
      const t = el("button", "kr-sk__vbtab" + (b === bronOud ? " kr-sk__vbtab--aan" : ""), label);
      t.type = "button";
      t.addEventListener("click", () => { vb.dataset.bron = b; toonVoorbeelden(rij); });
      tabs.append(t);
    }
    const zoek = el("input", "kr-sk__vbzoek");
    zoek.type = "search"; zoek.placeholder = "Zoek in tekst of tags"; zoek.value = zoekTerm;
    tabs.append(zoek);
    vb.append(tabs);
    vb.dataset.bron = bronOud;

    const lijstEl = el("div", "kr-sk__vblijst");
    vb.append(lijstEl);
    const teken = () => {
      lijstEl.replaceChildren();
      if (!staat.archief) { lijstEl.append(el("p", "kr-sk__vbleeg", "Voorbeelden laden...")); return; }
      if (staat.archiefFout) { lijstEl.append(el("p", "kr-sk__vbleeg", "Kon de voorbeelden niet ophalen: " + staat.archiefFout)); return; }
      const termen = zoek.value.toLowerCase().split(/\s+/).filter(Boolean);
      const isSlot = (x) => tagsVan(x.tags).includes("slot");
      const slots = staat.archief.filter((x) => x.bron === vb.dataset.bron && isSlot(x))
        .map((x) => ({ x, sc: score(x, c) })).sort((a, b) => b.sc - a.sc);
      if (slots.length) {
        const blok = el("div", "kr-sk__vbslots");
        blok.append(el("div", "kr-sk__vbsub", "Slotzinnen"));
        for (const { x, sc } of slots) {
          const rijEl = el("div", "kr-sk__vbslot" + (sc < 0 ? " kr-sk__vbitem--past-niet" : ""));
          rijEl.append(el("span", "kr-sk__vbslottekst", x.tekst));
          const een = el("button", "kr-sk__vbtagknop", "achteraan");
          een.type = "button"; een.title = "Achteraan dit commentaar toevoegen";
          een.addEventListener("mousedown", (e) => e.preventDefault());
          een.addEventListener("click", () => voegSlotToe([rij], x));
          const alle = el("button", "kr-sk__vbtagknop", "bij iedereen");
          alle.type = "button"; alle.title = "Achteraan bij elke leerling in deze lijst toevoegen en bewaren";
          alle.addEventListener("click", () => voegSlotToe(staat.rijen, x));
          rijEl.append(een, alle);
          blok.append(rijEl);
        }
        lijstEl.append(blok);
      }
      const items = staat.archief.filter((x) => x.bron === vb.dataset.bron && !isSlot(x))
        .filter((x) => termen.every((t) => (x.tekst + " " + x.tags).toLowerCase().includes(t)))
        .map((x) => ({ x, sc: score(x, c) }))
        .sort((a, b) => b.sc - a.sc);
      if (!items.length && !slots.length) {
        lijstEl.append(el("p", "kr-sk__vbleeg", vb.dataset.bron === "school" ? "De school heeft geen voorbeelden in Skore." : "Geen voorbeelden gevonden."));
        return;
      }
      for (const { x, sc } of items) lijstEl.append(voorbeeldKaart(x, sc, rij));
    };
    zoek.addEventListener("input", teken);
    teken();

    // Het huidige commentaar als voorbeeld bewaren, met de tags van deze leerling.
    const nieuw = el("div", "kr-sk__vbnieuw");
    const knop = el("button", "kr-sk__vbbewaar", "Huidige tekst als voorbeeld bewaren");
    knop.type = "button";
    const tagsVeld = el("input", "kr-sk__vbtags");
    tagsVeld.value = [c.soort, c.sem, c.niveau].filter(Boolean).join(" ");
    tagsVeld.placeholder = "tags, bv. dw sem1 goed";
    tagsVeld.setAttribute("aria-label", "Tags voor het nieuwe voorbeeld");
    const melding = el("span", "kr-sk__vbmelding");
    knop.addEventListener("click", async () => {
      let tekst = rij.veld.value.trim();
      if (!tekst) { melding.textContent = "Het tekstvak is leeg."; return; }
      // Net als Skore: de naam van de leerling wordt weer $voornaam$.
      const d = await naamDelen(rij);
      const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (d.naam) tekst = tekst.replace(new RegExp("\\b" + esc(d.naam) + "\\b", "g"), "$voornaam$");
      if (d.familienaam) tekst = tekst.replace(new RegExp("\\b" + esc(d.familienaam) + "\\b", "g"), "$familienaam$");
      if (!confirm("Dit voorbeeld bewaren in je archief in Skore?\n\n" + tekst + "\n\nTags: " + tagsVeld.value)) return;
      knop.disabled = true; melding.textContent = "Bewaren...";
      try {
        const res = await rpc("saveTextToArchive", [userID, tekst], COMMENTAAR_RPC);
        const id = Number(res && res.miniID);
        if (!id) throw new Error("Skore gaf geen nummer terug");
        if (tagsVeld.value.trim()) await rpc("saveChanges", [id, tekst, tagsVeld.value.trim()], COMMENTAAR_RPC);
        staat.archief.push({ id, tekst, tags: tagsVeld.value.trim(), bron: "eigen" });
        melding.textContent = "Bewaard.";
        teken();
      } catch (e) { melding.textContent = "Niet bewaard: " + e.message; }
      knop.disabled = false;
    });
    nieuw.append(tagsVeld, knop, melding);
    vb.append(nieuw);
  }

  // Een slotzin achteraan, tenzij hij er al staat. Bij één leerling wordt hij
  // bewaard zoals typen; bij de hele lijst vragen we het eerst en bewaren we
  // alles samen, met één keer nakijken wat er nu in Skore staat.
  async function voegSlotToe(rijen, x) {
    const meer = rijen.length > 1;
    if (meer && !confirm(`Deze slotzin achteraan bij elke leerling in de lijst zetten en bewaren in Skore?\n\n${x.tekst}`)) return;
    let n = 0, te = 0;
    for (const rij of rijen) {
      const v = rij.veld;
      if (!v || v.readOnly) continue;
      const zin = invullen(x.tekst, await naamDelen(rij)).trim();
      if (v.value.includes(zin)) continue;
      const nieuw = (v.value.trimEnd() ? v.value.trimEnd() + " " : "") + zin;
      if (v.maxLength > 0 && nieuw.length > v.maxLength) { te++; continue; }
      v.value = nieuw;
      v.dispatchEvent(new Event("input"));
      // Bij de hele lijst niet elk op zijn pauze laten wachten: hieronder samen.
      if (meer) { clearTimeout(rij.timer); rij.timer = null; }
      n++;
    }
    if (!meer) return;
    await allesBewaren(true);
    const nog = staat.vuil.size;
    zetStatus(`Slotzin toegevoegd bij ${n} ${n === 1 ? "leerling" : "leerlingen"}` + (te ? `, ${te} keer niet omdat het commentaar dan te lang wordt` : "")
      + (nog ? `. ${nog} niet bewaard, zie de rijen in het geel.` : n ? " en bewaard." : "."), !!(te || nog));
  }

  function voorbeeldKaart(x, sc, rij) {
    const k = el("div", "kr-sk__vbitem" + (sc > 0 ? " kr-sk__vbitem--past" : sc < 0 ? " kr-sk__vbitem--past-niet" : ""));
    const tekst = el("div", "kr-sk__vbtekst", x.tekst);
    tekst.title = "Klik om in te voegen";
    tekst.tabIndex = 0;
    const voegIn = async () => {
      const d = await naamDelen(rij);
      const ins = invullen(x.tekst, d);
      const v = rij.veld;
      if (v.readOnly) return;
      const [a, b] = [v.selectionStart ?? v.value.length, v.selectionEnd ?? v.value.length];
      const voor = v.value.slice(0, a), na = v.value.slice(b);
      const tussen = voor && !/\s$/.test(voor) ? " " : "";
      v.value = (voor + tussen + ins + na).slice(0, v.maxLength > 0 ? v.maxLength : undefined);
      const pos = Math.min(v.value.length, (voor + tussen + ins).length);
      v.focus(); v.setSelectionRange(pos, pos);
      v.dispatchEvent(new Event("input"));
    };
    tekst.addEventListener("click", voegIn);
    tekst.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); voegIn(); } });
    // Klikken op een voorbeeld mag het tekstvak niet laten blurren voor we de cursor kennen.
    tekst.addEventListener("mousedown", (e) => e.preventDefault());
    k.append(tekst);

    const onder = el("div", "kr-sk__vbonder");
    const chips = el("div", "kr-sk__chips");
    for (const t of tagsVan(x.tags)) chips.append(el("span", "kr-sk__chip kr-sk__chip--" + t, t));
    onder.append(chips);
    if (x.bron === "eigen") {
      const bewerk = el("button", "kr-sk__vbtagknop", x.tags ? "tags" : "+ tags");
      bewerk.type = "button";
      bewerk.title = "Tags aanpassen";
      bewerk.addEventListener("click", () => {
        const inp = el("input", "kr-sk__vbtags");
        inp.value = x.tags;
        inp.placeholder = "dw kr t ex · sem1 sem2 · onvoldoende krap voldoende goed sterk · slot";
        const ok = el("button", "kr-sk__vbbewaar", "Opslaan");
        ok.type = "button";
        const bewaar = async () => {
          ok.disabled = true;
          try {
            await rpc("saveChanges", [x.id, x.tekst, inp.value.trim()], COMMENTAAR_RPC);
            x.tags = inp.value.trim();
            toonVoorbeelden(rij);
          } catch (e) { ok.disabled = false; ok.textContent = "Mislukt, opnieuw"; }
        };
        ok.addEventListener("click", bewaar);
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); bewaar(); } if (e.key === "Escape") { e.stopPropagation(); toonVoorbeelden(rij); } });
        onder.replaceChildren(inp, ok);
        inp.focus();
      });
      onder.append(bewerk);
    }
    k.append(onder);
    return k;
  }

  // ---------- voorbeelden beheren ----------
  //
  // Een overzicht van al je eigen voorbeelden: de tekst pas je in het vak aan,
  // de tags zet je aan en uit met een klik (soort, semester, niveau, slot), en
  // bovenaan filter je op tags en tekst. Wat je verandert, wordt net als het
  // commentaar vanzelf bewaard (saveChanges), per voorbeeld nooit twee keer
  // tegelijk. Voorbeelden van de school toon je alleen.
  const TAGGROEPEN = [["Soort", SOORTEN], ["Semester", SEMESTERS], ["Niveau", NIVEAUS], ["", ["slot"]]];
  const beheer = { filter: new Set(), zoek: "", bron: "eigen" };

  function toonBeheer(aan) {
    const lijf = venster.querySelector(".kr-sk__lijf");
    const vak = venster.querySelector(".kr-sk__beheer");
    lijf.hidden = aan;
    vak.hidden = !aan;
    venster.querySelector(".kr-sk__beheerknop").textContent = aan ? "Terug naar de klas" : "Voorbeelden beheren";
    if (aan) tekenBeheer();
  }

  function tekenBeheer() {
    const vak = venster.querySelector(".kr-sk__beheer");
    vak.replaceChildren();
    const kop = el("div", "kr-sk__bhkop");
    kop.append(el("h3", "", "Voorbeeldcommentaren"));
    const uitleg = el("p", "kr-sk__bhuitleg", "Pas de tekst aan in het vak en klik op een tag om hem aan of uit te zetten; alles wordt vanzelf bewaard in je archief in Skore. $voornaam$ en $familienaam$ worden bij het invoegen ingevuld.");
    kop.append(uitleg);
    vak.append(kop);

    const balk = el("div", "kr-sk__bhbalk");
    for (const [b, label] of [["eigen", "Eigen"], ["school", "School"]]) {
      const t = el("button", "kr-sk__vbtab" + (b === beheer.bron ? " kr-sk__vbtab--aan" : ""), label);
      t.type = "button";
      t.addEventListener("click", () => { beheer.bron = b; tekenBeheer(); });
      balk.append(t);
    }
    const zoek = el("input", "kr-sk__vbzoek");
    zoek.type = "search"; zoek.placeholder = "Zoek in de tekst"; zoek.value = beheer.zoek;
    zoek.setAttribute("aria-label", "Zoek in de voorbeelden");
    balk.append(zoek);
    const filters = el("div", "kr-sk__chips kr-sk__bhfilter");
    filters.append(el("span", "kr-sk__bhsub", "Toon met tag:"));
    for (const [, lijst] of TAGGROEPEN) {
      for (const tag of lijst) {
        const c = el("button", "kr-sk__chip kr-sk__chip--" + tag + " kr-sk__tagknop" + (beheer.filter.has(tag) ? " kr-sk__tagknop--aan" : ""), tag);
        c.type = "button";
        c.setAttribute("aria-pressed", String(beheer.filter.has(tag)));
        c.addEventListener("click", () => { beheer.filter.has(tag) ? beheer.filter.delete(tag) : beheer.filter.add(tag); tekenBeheer(); });
        filters.append(c);
      }
    }
    balk.append(filters);
    vak.append(balk);

    const lijst = el("div", "kr-sk__bhlijst");
    vak.append(lijst);
    const teken = () => {
      lijst.replaceChildren();
      if (!staat.archief) { lijst.append(el("p", "kr-sk__vbleeg", "Voorbeelden laden...")); return; }
      if (staat.archiefFout) { lijst.append(el("p", "kr-sk__vbleeg", "Kon de voorbeelden niet ophalen: " + staat.archiefFout)); return; }
      const termen = beheer.zoek.toLowerCase().split(/\s+/).filter(Boolean);
      const items = staat.archief.filter((x) => x.bron === beheer.bron)
        .filter((x) => { const t = tagsVan(x.tags); return [...beheer.filter].every((f) => t.includes(f)); })
        .filter((x) => termen.every((t) => x.tekst.toLowerCase().includes(t)));
      if (beheer.bron === "eigen") lijst.append(nieuwVoorbeeld());
      if (!items.length) lijst.append(el("p", "kr-sk__vbleeg", beheer.filter.size || termen.length ? "Geen voorbeelden met deze tags of tekst." : beheer.bron === "school" ? "De school heeft geen voorbeelden in Skore." : "Nog geen eigen voorbeelden."));
      for (const x of items) lijst.append(beheerKaart(x));
      const teller = el("p", "kr-sk__bhteller", `${items.length} ${items.length === 1 ? "voorbeeld" : "voorbeelden"}`);
      if (beheer.weg) {
        teller.append(" · Verwijderd. ");
        const terug = el("button", "kr-sk__vbtagknop kr-sk__bhterug", "Ongedaan maken");
        terug.type = "button";
        terug.addEventListener("click", zetTerug);
        teller.append(terug);
      }
      lijst.prepend(teller);
    };
    zoek.addEventListener("input", () => { beheer.zoek = zoek.value; teken(); });
    teken();
  }

  // De tagknoppen van een voorbeeld. Tags die Krijtje niet kent (eigen
  // woorden in Hints) blijven staan en zie je in het veld "Andere tags".
  function tagKiezer(huidig, alleenLezen, bijWissel) {
    const doos = el("div", "kr-sk__bhtags");
    const bekend = new Set(TAGGROEPEN.flatMap(([, l]) => l));
    for (const [naam, lijst] of TAGGROEPEN) {
      const groep = el("div", "kr-sk__bhgroep");
      if (naam) groep.append(el("span", "kr-sk__bhsub", naam));
      for (const tag of lijst) {
        const aan = tagsVan(huidig).includes(tag);
        const c = el("button", "kr-sk__chip kr-sk__chip--" + tag + " kr-sk__tagknop" + (aan ? " kr-sk__tagknop--aan" : ""), tag);
        c.type = "button";
        c.setAttribute("aria-pressed", String(aan));
        c.title = tag === "slot" ? "Slotzin: komt achteraan, bij een leerling of bij iedereen" : (aan ? "Tag weghalen" : "Tag toevoegen");
        if (alleenLezen) c.disabled = true;
        c.addEventListener("click", () => {
          const t = tagsVan(huidig);
          bijWissel((t.includes(tag) ? t.filter((y) => y !== tag) : [...t, tag]).join(" "));
        });
        groep.append(c);
      }
      doos.append(groep);
    }
    const ander = el("input", "kr-sk__vbtags kr-sk__bhander");
    ander.placeholder = "Andere tags";
    ander.setAttribute("aria-label", "Andere tags");
    ander.value = tagsVan(huidig).filter((t) => !bekend.has(t)).join(" ");
    ander.readOnly = alleenLezen;
    ander.addEventListener("change", () => {
      const vast = tagsVan(huidig).filter((t) => bekend.has(t));
      bijWissel([...vast, ...tagsVan(ander.value)].join(" "));
    });
    doos.append(ander);
    return doos;
  }

  function beheerKaart(x) {
    const k = el("div", "kr-sk__bhitem");
    k.dataset.id = String(x.id);
    const veld = el("textarea", "kr-sk__veld kr-sk__bhtekst");
    veld.value = x.tekst;
    veld.rows = 2;
    veld.readOnly = x.bron !== "eigen";
    veld.setAttribute("aria-label", "Tekst van het voorbeeld");
    const groei = () => { veld.style.height = "auto"; veld.style.height = Math.min(veld.scrollHeight + 2, 300) + "px"; };
    const melding = el("span", "kr-sk__melding");
    const onder = el("div", "kr-sk__bhonder");
    const zet = (t, soort) => { melding.textContent = t; melding.className = "kr-sk__melding" + (soort ? " kr-sk__melding--" + soort : ""); };
    const item = { x, veld, zet, timer: null, bezig: null, wachtend: false };
    const tekenTags = () => { const nieuw = tagKiezer(item.tags ?? x.tags, x.bron !== "eigen", (tags) => { item.tags = tags; bewaarVoorbeeld(item); tekenTags(); }); (item.tagsEl ? item.tagsEl.replaceWith(nieuw) : onder.prepend(nieuw)); item.tagsEl = nieuw; };
    tekenTags();
    onder.append(melding);
    if (x.bron === "eigen") {
      const weg = el("button", "kr-sk__vbtagknop kr-sk__bhweg", "Verwijderen");
      weg.type = "button";
      weg.title = "Dit voorbeeld uit je archief in Skore verwijderen";
      weg.addEventListener("click", () => verwijderVoorbeeld(item, weg));
      onder.append(weg);
      veld.addEventListener("input", () => {
        groei(); zet("");
        clearTimeout(item.timer);
        item.timer = setTimeout(() => { item.timer = null; bewaarVoorbeeld(item); }, PAUZE);
      });
      veld.addEventListener("blur", () => { if (item.timer) { clearTimeout(item.timer); item.timer = null; bewaarVoorbeeld(item); } });
    }
    k.append(veld, onder);
    requestAnimationFrame(groei);
    return k;
  }

  // Een voorbeeld bewaren: tekst en tags samen, zoals saveChanges ze wil.
  // Loopt er al een bewaring, dan komt er daarna nog één, met wat er dan staat.
  async function bewaarVoorbeeld(item) {
    if (item.bezig) { item.wachtend = true; return item.bezig; }
    const x = item.x;
    const tekst = item.veld.value.trim();
    const tags = item.tags ?? x.tags;
    if (tekst === x.tekst && tags === x.tags) return;
    if (!tekst) { item.zet("Een voorbeeld zonder tekst bewaart Skore niet.", "fout"); return; }
    item.zet("Bewaren...");
    item.bezig = (async () => {
      try {
        await rpc("saveChanges", [x.id, tekst, tags], COMMENTAAR_RPC);
        x.tekst = tekst;
        x.tags = tags;
        item.zet("Bewaard", "ok");
      } catch (e) { item.zet("Niet bewaard: " + e.message, "fout"); }
    })();
    await item.bezig;
    item.bezig = null;
    if (item.wachtend) { item.wachtend = false; return bewaarVoorbeeld(item); }
  }

  // Verwijderen vraagt eerst. Daarna kan het nog terug: "Ongedaan maken" zet
  // het opnieuw in je archief (met een nieuw nummer, dezelfde tekst en tags).
  async function verwijderVoorbeeld(item, knop) {
    const x = item.x;
    clearTimeout(item.timer); item.timer = null;
    if (!confirm("Dit voorbeeld verwijderen uit je archief in Skore?\n\n" + x.tekst)) return;
    knop.disabled = true;
    item.zet("Verwijderen...");
    try {
      if (item.bezig) await item.bezig;
      const res = await rpc("deleteArchive", [[String(x.id)]], COMMENTAAR_RPC);
      if (!res || Number(res.state) !== 1) throw new Error("Skore bevestigde het niet");
      staat.archief = staat.archief.filter((y) => y !== x);
      beheer.weg = { tekst: x.tekst, tags: x.tags };
      tekenBeheer();
    } catch (e) { knop.disabled = false; item.zet("Niet verwijderd: " + e.message, "fout"); }
  }

  async function zetTerug() {
    const w = beheer.weg;
    if (!w) return;
    beheer.weg = null;
    try {
      const res = await rpc("saveTextToArchive", [userID, w.tekst], COMMENTAAR_RPC);
      const id = Number(res && res.miniID);
      if (!id) throw new Error("Skore gaf geen nummer terug");
      if (w.tags) await rpc("saveChanges", [id, w.tekst, w.tags], COMMENTAAR_RPC);
      staat.archief.unshift({ id, tekst: w.tekst, tags: w.tags, bron: "eigen" });
      tekenBeheer();
    } catch (e) { beheer.weg = w; tekenBeheer(); zetStatus("Niet teruggezet: " + e.message, true); }
  }

  // Bovenaan de lijst: een nieuw voorbeeld, met de tags die je nu filtert.
  function nieuwVoorbeeld() {
    const k = el("div", "kr-sk__bhitem kr-sk__bhnieuw");
    const veld = el("textarea", "kr-sk__veld kr-sk__bhtekst");
    veld.rows = 2;
    veld.placeholder = "Nieuw voorbeeld, bv. $voornaam$ werkt zeer nauwkeurig.";
    veld.setAttribute("aria-label", "Nieuw voorbeeld");
    const x = { tekst: "", tags: [...beheer.filter].join(" "), bron: "eigen" };
    const onder = el("div", "kr-sk__bhonder");
    let tagsEl = null;
    const tekenTags = () => { const n = tagKiezer(x.tags, false, (tags) => { x.tags = tags; tekenTags(); }); tagsEl ? tagsEl.replaceWith(n) : onder.prepend(n); tagsEl = n; };
    tekenTags();
    const knop = el("button", "kr-sk__vbbewaar", "Toevoegen");
    knop.type = "button";
    const melding = el("span", "kr-sk__melding");
    knop.addEventListener("click", async () => {
      const tekst = veld.value.trim();
      if (!tekst) { melding.textContent = "Typ eerst een tekst."; return; }
      knop.disabled = true; melding.textContent = "Bewaren...";
      try {
        const res = await rpc("saveTextToArchive", [userID, tekst], COMMENTAAR_RPC);
        const id = Number(res && res.miniID);
        if (!id) throw new Error("Skore gaf geen nummer terug");
        if (x.tags.trim()) await rpc("saveChanges", [id, tekst, x.tags.trim()], COMMENTAAR_RPC);
        staat.archief.unshift({ id, tekst, tags: x.tags.trim(), bron: "eigen" });
        tekenBeheer();
      } catch (e) { knop.disabled = false; melding.textContent = "Niet bewaard: " + e.message; }
    });
    onder.append(knop, melding);
    k.append(veld, onder);
    return k;
  }

  // ---------- de knop ----------

  // Linksboven in de kolom met de klassenboom, zoals de schakelaar Gesprekken
  // in je berichten: daar kijk je eerst. Staat die kolom er (nog) niet, dan
  // onderaan de werkbalk.
  function knop() {
    const links = document.querySelector("#smsc_gradebook_navigator");
    const balk = document.querySelector(".smscToolbar");
    const plek = links || balk;
    if (!plek || plek.querySelector(".kr-sk-knop")) return;
    document.querySelectorAll(".kr-sk-knop").forEach((k) => k.remove());
    const k = el("button", "kr-sk-knop" + (links ? " kr-sk-knop--links" : ""));
    k.type = "button";
    k.title = "Vakcommentaar met alle punten (Krijtje)";
    k.setAttribute("aria-label", k.title);
    k.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 4h16v11H9l-5 4z" fill="#278dd7"/><path d="M7 8h10M7 11h7" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    if (links) k.append(el("span", "kr-sk-knop__tekst", "Vakcommentaar"));
    k.addEventListener("click", open);
    if (links) links.prepend(k); else balk.append(k);
  }

  // Skore zet de werkbalk en de linkerkolom eerst leeg neer en vult ze pas
  // later, met een nieuwe inhoud die onze knop kan wegvegen. Daarom kijken we
  // ook dieper in #smscMain; het puntenboek zelf zit in een iframe, dus dat
  // geeft hier weinig meldingen.
  knop();
  new MutationObserver(knop).observe(document.querySelector("#smscMain"), { childList: true, subtree: true });
})();
