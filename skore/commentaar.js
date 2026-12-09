// Krijtje: vakcommentaar in Skore, met alle punten ernaast.
//
// De editor van Skore toont een leerling tegelijk, in een venster dat bij
// inzoomen buiten het scherm loopt, en zonder de punten waarover je schrijft.
// Dit venster zet de hele klas onder elkaar: per leerling de toetsen en taken
// van de periodes van het rapport, het rapportcijfer, en het commentaar.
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
// `init` zet aan de serverkant welk boek open staat. Wie hier een ander boek
// kiest dan het puntenboek ernaast, verandert dat dus ook voor de pagina; bij
// het sluiten herladen we de pagina daarom als we een boek geopend hebben.

(() => {
  if (window.top !== window || !document.querySelector("#smscMain")) return;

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
      for (const k of knopen || []) {
        const ids = (k.crum && k.crum.ids) || [];
        if (ids.length === 3 && k.data) {
          for (const d of k.data) {
            const i = d.data || {};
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
  const staat = { boeken: [], boek: null, init: null, rapport: null, rijen: [], vuil: new Set() };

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
          <button type="button" class="kr-sk__alles" disabled>Alles bewaren</button>
          <button type="button" class="kr-sk__sluit" title="Sluiten (Esc)">×</button>
        </div>
        <div class="kr-sk__uitleg"></div>
        <div class="kr-sk__tabel"></div>
      </div>`;
    document.body.append(venster);
    venster.querySelector(".kr-sk__sluit").addEventListener("click", sluit);
    venster.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); sluit(); } });
    venster.querySelector(".kr-sk__boek").addEventListener("change", (e) => kiesBoek(staat.boeken[Number(e.target.value)]));
    venster.querySelector(".kr-sk__rapport").addEventListener("change", (e) => kiesRapport(e.target.value));
    venster.querySelector(".kr-sk__alles").addEventListener("click", allesBewaren);

    zetStatus("Puntenboeken ophalen...");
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

  function sluit() {
    if (staat.vuil.size && !confirm(`${staat.vuil.size} commentaar ${staat.vuil.size === 1 ? "is" : "zijn"} nog niet bewaard. Toch sluiten?`)) return;
    venster.remove();
    venster = null;
    staat.vuil.clear();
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
    if (staat.vuil.size && !confirm("Er is commentaar dat nog niet bewaard is. Toch van puntenboek wisselen?")) {
      venster.querySelector(".kr-sk__boek").value = String(staat.boeken.indexOf(staat.boek));
      return;
    }
    staat.vuil.clear();
    staat.boek = b;
    try { localStorage.setItem("kr-sk-boek", sleutelBoek(b)); } catch (_) { /* leeg */ }
    zetStatus("Puntenboek openen...");
    venster.querySelector(".kr-sk__tabel").replaceChildren();
    try {
      boekGeopend = true;
      staat.init = await rpc("init", [[b.course], [b.owner], userID, b.pad, 0, 0]);
    } catch (e) { zetStatus("Kon het puntenboek niet openen: " + e.message, true); return; }
    const rapporten = staat.init.reports || [];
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
    for (const r of kandidaten) {
      sel.value = String(r.id);
      await kiesRapport(String(r.id));
      if (staat.rijen.some((x) => !x.veld.readOnly)) break;
    }
  }

  async function kiesRapport(id) {
    if (staat.vuil.size && !confirm("Er is commentaar dat nog niet bewaard is. Toch van rapport wisselen?")) {
      venster.querySelector(".kr-sk__rapport").value = String(staat.rapport.id);
      return;
    }
    staat.vuil.clear();
    const b = staat.boek;
    const rapport = (staat.init.reports || []).find((r) => String(r.id) === String(id));
    staat.rapport = rapport;
    zetStatus("Punten en commentaar ophalen...");
    venster.querySelector(".kr-sk__tabel").replaceChildren();
    try {
      const res = await rpc("getReportsResults", [b.pad, [b.course], String(id), userID]);
      // Welke periodes het rapport omvat, staat in de kolomkoppen ("DW1", "EX1").
      const koppen = new Map((res.comps && res.comps.stream || []).map((c) => [c.c, tekstVan(c.v)]));
      const periodes = (staat.init.periods || []).filter((p) => [...koppen.values()].some((k) => k.includes(p.name)));
      const evals = [];
      for (const p of periodes.length ? periodes : staat.init.periods || []) {
        zetStatus(`Punten van ${p.fullname || p.name} ophalen...`);
        const ev = await rpc("getEvaluations", [String(p.id), userID, [b.course], String(b.pad[1]), String(b.pad[2]), b.pad]);
        evals.push({ periode: p, ev });
      }
      bouw(res, koppen, evals);
    } catch (e) {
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
    for (const c of (staat.init.left_0 && staat.init.left_0.stream) || []) {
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
      const head = Array.isArray(ev.head) ? ev.head : [];
      for (const h of head) {
        kolommen.push({ id: String(h.refID || h.evaluationID), alt: String(h.evaluationID), titel: h.title || "", datum: h.date || "", max: Number(h.max) || 0, periode: periode.name, soort: h.component || "" });
      }
      for (const c of (ev.details && ev.details.stream) || []) {
        if (typeof c.r === "string" && c.r.startsWith("pupil_")) punten.set(c.r + "|" + c.c, puntUit(c.v));
      }
    }
    kolommen.sort((a, b) => (a.periode.localeCompare(b.periode)) || a.datum.localeCompare(b.datum));

    // Het rapport: cijferkolommen en de commentaarkolom per vak.
    const rapportKolommen = [...koppen.keys()].filter((c) => !c.endsWith("_info"));
    const cellen = new Map();
    for (const c of (res.results && res.results.stream) || []) {
      if (typeof c.r === "string" && c.r.startsWith("pupil_")) cellen.set(c.r + "|" + c.c, c.v);
    }
    const infoKol = [...koppen.keys()].find((c) => c.endsWith("_info"));

    const uitleg = venster.querySelector(".kr-sk__uitleg");
    uitleg.textContent = (rapportOpen ? "Rapport open" : "Rapport gesloten: alleen lezen")
      + (staat.rapport.timestamp ? ` · sluit ${new Date(staat.rapport.timestamp).toLocaleString("nl-BE", { dateStyle: "medium", timeStyle: "short" })}` : "")
      + (max ? ` · hoogstens ${max} tekens` : "")
      + " · Ctrl+Enter bewaart · klik op een kolomkop voor de volledige titel";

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
        const rij = { pupilID, classID, courseID, origineel: cel.tekst, tr };
        const veld = el("textarea", "kr-sk__veld");
        veld.value = cel.tekst;
        veld.rows = 1;
        const lengte = cel.max || max;
        if (lengte) veld.maxLength = lengte;
        veld.readOnly = !rapportOpen || cel.alleenLezen;
        veld.setAttribute("aria-label", "Commentaar voor " + (namen.get(r) || "leerling"));
        const onder = el("div", "kr-sk__onder");
        const teller = el("span", "kr-sk__teller");
        const knop = el("button", "kr-sk__bewaar", "Bewaren");
        knop.type = "button";
        knop.disabled = true;
        const melding = el("span", "kr-sk__melding");
        onder.append(teller, melding, knop);
        rij.veld = veld; rij.knop = knop; rij.melding = melding;
        const tel = () => {
          teller.textContent = lengte ? `${veld.value.length} / ${lengte}` : `${veld.value.length}`;
          teller.classList.toggle("kr-sk__teller--vol", lengte && veld.value.length > lengte * 0.9);
        };
        const groei = () => { veld.style.height = "auto"; veld.style.height = Math.min(veld.scrollHeight + 2, 400) + "px"; };
        veld.addEventListener("input", () => {
          tel(); groei();
          const vuil = veld.value !== rij.origineel;
          knop.disabled = !vuil;
          tr.classList.toggle("kr-sk__rij--vuil", vuil);
          if (vuil) staat.vuil.add(rij); else staat.vuil.delete(rij);
          melding.textContent = "";
          venster.querySelector(".kr-sk__alles").disabled = !staat.vuil.size;
        });
        veld.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!knop.disabled) bewaar(rij); } });
        knop.addEventListener("click", () => bewaar(rij));
        const vak = el("div", "kr-sk__commvak");
        vak.append(veld, onder);
        td.append(vak);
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
    venster.querySelector(".kr-sk__alles").disabled = true;
    zetStatus(`${staat.rijen.length} leerlingen · ${kolommen.length} toetsen en taken`);
  }

  async function bewaar(rij) {
    const tekst = rij.veld.value;
    rij.knop.disabled = true;
    rij.melding.textContent = "Bewaren...";
    rij.melding.className = "kr-sk__melding";
    try {
      const res = await rpc("saveComment", [String(staat.rapport.id), rij.classID, rij.pupilID, rij.courseID, tekst, staat.boek.pad], COMMENTAAR_RPC);
      if (!res || Number(res.savedState) !== 1) throw new Error("Skore bevestigde het niet");
      rij.origineel = tekst;
      staat.vuil.delete(rij);
      rij.tr.classList.remove("kr-sk__rij--vuil");
      rij.melding.textContent = "Bewaard";
      rij.melding.classList.add("kr-sk__melding--ok");
    } catch (e) {
      rij.knop.disabled = false;
      rij.melding.textContent = "Niet bewaard: " + e.message;
      rij.melding.classList.add("kr-sk__melding--fout");
    }
    if (venster) venster.querySelector(".kr-sk__alles").disabled = !staat.vuil.size;
  }

  async function allesBewaren() {
    const te = [...staat.vuil];
    let n = 0;
    for (const rij of te) { zetStatus(`Bewaren: ${++n} van ${te.length}...`); await bewaar(rij); }
    zetStatus(staat.vuil.size ? `${staat.vuil.size} niet bewaard, zie de rijen in het rood.` : `${te.length} bewaard.`, !!staat.vuil.size);
  }

  window.addEventListener("beforeunload", (e) => { if (venster && staat.vuil.size) { e.preventDefault(); e.returnValue = ""; } });

  // ---------- de knop ----------

  function knop() {
    const balk = document.querySelector(".smscToolbar");
    if (!balk || balk.querySelector(".kr-sk-knop")) return;
    const k = el("button", "kr-sk-knop");
    k.type = "button";
    k.title = "Vakcommentaar met alle punten (Krijtje)";
    k.setAttribute("aria-label", k.title);
    k.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 4h16v11H9l-5 4z" fill="#278dd7"/><path d="M7 8h10M7 11h7" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    k.addEventListener("click", open);
    balk.append(k);
  }
  knop();
  new MutationObserver(knop).observe(document.querySelector("#smscMain"), { childList: true, subtree: false });
})();
