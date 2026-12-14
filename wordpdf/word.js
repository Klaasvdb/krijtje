// Krijtje, Word naar pdf: een .docx omzetten naar een pdf, helemaal in de
// browser. Geen DOM; werkt ook in Node (voor de tests). Globaal KrijtjeWord.
//
// Smartschool kan zelf geen Word naar pdf omzetten, en Krijtje stuurt niets
// naar een andere server. Daarom leest Krijtje het Word-bestand zelf (een
// zip met xml) en zet het met pdf-lib op pagina's. Het resultaat benadert
// Word: tekst met vet, cursief, onderlijnd, grootte, kleur en lettertype
// (Helvetica, Times of Courier), uitlijning, inspringen, regelafstand,
// opsommingen en nummering, tabellen, afbeeldingen (png en jpeg),
// paginagrootte, marges en pagina-einden. Niet: kop- en voetteksten,
// tekstvakken, kolommen, formules als formule (hun tekst wel), en tekens
// buiten de westerse tekenset (die worden "?").
(() => {
  "use strict";

  // ---------- zip ----------

  const u16 = (b, i) => b[i] | (b[i + 1] << 8);
  const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

  function zip(b) {
    let e = b.length - 22;
    while (e >= 0 && u32(b, e) !== 0x06054b50) e--;
    if (e < 0) throw new Error("dit is geen Word-bestand (geen zip)");
    const n = u16(b, e + 10);
    let o = u32(b, e + 16);
    const uit = new Map();
    for (let i = 0; i < n && u32(b, o) === 0x02014b50; i++) {
      const methode = u16(b, o + 10), grootte = u32(b, o + 20);
      const ln = u16(b, o + 28), lx = u16(b, o + 30), lc = u16(b, o + 32), lokaal = u32(b, o + 42);
      const naam = new TextDecoder().decode(b.subarray(o + 46, o + 46 + ln));
      const start = lokaal + 30 + u16(b, lokaal + 26) + u16(b, lokaal + 28);
      uit.set(naam.replace(/\\/g, "/"), { methode, data: b.subarray(start, start + grootte) });
      o += 46 + ln + lx + lc;
    }
    return uit;
  }

  async function uitpakken(z, naam) {
    const d = z.get(naam);
    if (!d) return null;
    if (d.methode === 0) return d.data;
    if (d.methode !== 8) throw new Error("onbekende inpakking in het Word-bestand");
    const s = new Blob([d.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  const alsTekst = async (z, naam) => { const b = await uitpakken(z, naam); return b ? new TextDecoder().decode(b) : null; };

  // ---------- xml ----------
  //
  // Een kleine lezer: elementen met hun lokale naam (zonder w:, a: ...),
  // attributen ook zonder voorvoegsel, en tekst. Genoeg voor Word.

  const ENT = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
  const ontsnap = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m);
  const lokaal = (n) => n.slice(n.indexOf(":") + 1);

  function xml(tekst) {
    const wortel = { naam: "#", at: {}, kids: [] };
    const stapel = [wortel];
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!(?:[^>"']|"[^"]*"|'[^']*')*>|<(\/?)([\w.:-]+)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    let m;
    while ((m = re.exec(tekst))) {
      const top = stapel[stapel.length - 1];
      if (m[1] != null) top.kids.push({ tekst: m[1] });
      else if (m[3]) {
        if (m[2]) { if (stapel.length > 1) stapel.pop(); continue; }
        const at = {};
        for (const a of m[4].matchAll(/([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) at[lokaal(a[1])] = ontsnap(a[2] ?? a[3]);
        const knoop = { naam: lokaal(m[3]), at, kids: [] };
        top.kids.push(knoop);
        if (!m[5]) stapel.push(knoop);
      } else if (m[6] != null && top !== wortel) top.kids.push({ tekst: ontsnap(m[6]) });
    }
    return wortel;
  }
  const kids = (n, naam) => (n ? n.kids.filter((k) => k.naam === naam) : []);
  const kind = (n, naam) => (n ? n.kids.find((k) => k.naam === naam) || null : null);
  const pad = (n, ...namen) => namen.reduce((x, nm) => kind(x, nm), n);
  const val = (n, a = "val") => (n ? n.at[a] : undefined);
  function zoek(n, naam, uit = []) { for (const k of (n && n.kids) || []) { if (k.naam === naam) uit.push(k); else if (k.kids) zoek(k, naam, uit); } return uit; }

  // ---------- opmaak ----------

  const aanUit = (n) => (n ? !["false", "0", "off", "none"].includes(String(val(n) ?? "true")) : undefined);
  const getal = (x) => (x == null || x === "" || isNaN(Number(x)) ? undefined : Number(x));

  function letters(rPr) {
    if (!rPr) return {};
    const r = {};
    const zet = (k, v) => { if (v !== undefined) r[k] = v; };
    zet("vet", aanUit(kind(rPr, "b")));
    zet("schuin", aanUit(kind(rPr, "i")));
    const u = kind(rPr, "u");
    if (u) r.onder = val(u) !== "none";
    zet("door", aanUit(kind(rPr, "strike")));
    zet("hoofd", aanUit(kind(rPr, "caps")));
    zet("verborgen", aanUit(kind(rPr, "vanish")));
    zet("grootte", getal(val(kind(rPr, "sz"))) && getal(val(kind(rPr, "sz"))) / 2);
    const k = val(kind(rPr, "color"));
    if (k && /^[0-9a-f]{6}$/i.test(k)) r.kleur = k.toLowerCase();
    else if (k === "auto") r.kleur = "000000";
    const f = kind(rPr, "rFonts");
    if (f && (f.at.ascii || f.at.hAnsi)) r.font = f.at.ascii || f.at.hAnsi;
    const va = val(kind(rPr, "vertAlign"));
    if (va === "superscript" || va === "subscript") r.positie = va;
    else if (va === "baseline") r.positie = "";
    return r;
  }

  function alinea(pPr) {
    if (!pPr) return {};
    const r = {};
    const jc = val(kind(pPr, "jc"));
    if (jc) r.uitlijn = { start: "left", end: "right", distribute: "both" }[jc] || jc;
    const sp = kind(pPr, "spacing");
    if (sp) {
      if (getal(sp.at.before) !== undefined && sp.at.beforeAutospacing !== "1") r.voor = sp.at.before / 20;
      if (getal(sp.at.after) !== undefined && sp.at.afterAutospacing !== "1") r.na = sp.at.after / 20;
      if (getal(sp.at.line) !== undefined) { r.lijn = Number(sp.at.line); r.lijnSoort = sp.at.lineRule || "auto"; }
    }
    const ind = kind(pPr, "ind");
    if (ind) {
      const l = getal(ind.at.left ?? ind.at.start), rr = getal(ind.at.right ?? ind.at.end);
      if (l !== undefined) r.links = l / 20;
      if (rr !== undefined) r.rechts = rr / 20;
      if (getal(ind.at.hanging) !== undefined) r.eerste = -ind.at.hanging / 20;
      else if (getal(ind.at.firstLine) !== undefined) r.eerste = ind.at.firstLine / 20;
    }
    const num = kind(pPr, "numPr");
    if (num) {
      const id = val(kind(num, "numId"));
      if (id !== undefined) r.numId = id;
      const lv = val(kind(num, "ilvl"));
      if (lv !== undefined) r.niveau = Number(lv);
    }
    const pb = aanUit(kind(pPr, "pageBreakBefore"));
    if (pb !== undefined) r.nieuweBlad = pb;
    return r;
  }

  function stijlen(doc) {
    const per = new Map();
    let standaardP = {}, standaardR = {}, standaardTabel = null, standaardAlinea = null;
    if (doc) {
      const s = kind(doc, "styles");
      const dd = kind(s, "docDefaults");
      standaardR = letters(pad(dd, "rPrDefault", "rPr"));
      standaardP = alinea(pad(dd, "pPrDefault", "pPr"));
      for (const st of kids(s, "style")) {
        const id = st.at.styleId;
        per.set(id, {
          soort: st.at.type, op: val(kind(st, "basedOn")),
          p: alinea(kind(st, "pPr")), r: letters(kind(st, "rPr")),
          randen: tabelRanden(pad(st, "tblPr", "tblBorders")),
        });
        if (st.at.default === "1" && st.at.type === "table") standaardTabel = id;
        if (st.at.default === "1" && st.at.type === "paragraph") standaardAlinea = id;
      }
    }
    const keten = (id, veld, diepte = 0) => {
      const st = per.get(id);
      if (!st || diepte > 20) return {};
      return { ...keten(st.op, veld, diepte + 1), ...st[veld] };
    };
    return {
      standaardP, standaardR, standaardAlinea, standaardTabel,
      p: (id) => keten(id, "p"), r: (id) => keten(id, "r"),
      randen: (id) => { for (let s = per.get(id), d = 0; s && d < 20; s = per.get(s.op), d++) if (s.randen != null) return s.randen; return null; },
    };
  }

  function tabelRanden(n) {
    if (!n) return null;
    return n.kids.some((k) => k.at && k.at.val && !["nil", "none"].includes(k.at.val));
  }

  // ---------- nummering ----------

  function nummering(doc) {
    const abstract = new Map(), num = new Map();
    const n = kind(doc, "numbering");
    for (const a of kids(n, "abstractNum")) {
      const niveaus = [];
      for (const l of kids(a, "lvl")) {
        niveaus[Number(l.at.ilvl || 0)] = {
          formaat: val(kind(l, "numFmt")) || "decimal", tekst: val(kind(l, "lvlText")) ?? "",
          start: getal(val(kind(l, "start"))) ?? 1, p: alinea(kind(l, "pPr")), r: letters(kind(l, "rPr")),
        };
      }
      abstract.set(a.at.abstractNumId, niveaus);
    }
    for (const x of kids(n, "num")) {
      const starts = {};
      for (const o of kids(x, "lvlOverride")) { const s = getal(val(pad(o, "startOverride"))); if (s !== undefined) starts[o.at.ilvl] = s; }
      num.set(x.at.numId, { abstract: val(kind(x, "abstractNumId")), starts });
    }
    const tellers = new Map();
    return {
      niveau(id, lv) { const x = num.get(id); return x ? (abstract.get(x.abstract) || [])[lv] || null : null; },
      // Het label voor de volgende alinea in deze lijst ("3.", "b)", "•").
      label(id, lv) {
        const x = num.get(id);
        const niv = x ? abstract.get(x.abstract) || [] : [];
        if (!niv[lv]) return null;
        const t = tellers.get(id) || [];
        for (let i = 0; i < lv; i++) if (t[i] == null) t[i] = (x.starts[i] ?? (niv[i] ? niv[i].start : 1));
        t[lv] = t[lv] == null ? (x.starts[lv] ?? niv[lv].start) : t[lv] + 1;
        t.length = lv + 1;
        tellers.set(id, t);
        const l = niv[lv];
        if (l.formaat === "bullet") return ["•", "o", "-"][lv % 3];
        if (l.formaat === "none") return "";
        return l.tekst.replace(/%(\d)/g, (_, i) => formatteer(t[i - 1] ?? 1, (niv[i - 1] || l).formaat));
      },
    };
  }

  function romeins(n) {
    let s = "";
    for (const [w, r] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]]) while (n >= w) { s += r; n -= w; }
    return s;
  }
  function letter(n) { let s = ""; while (n > 0) { n--; s = String.fromCharCode(97 + (n % 26)) + s; n = Math.floor(n / 26); } return s; }
  function formatteer(n, f) {
    switch (f) {
      case "lowerLetter": return letter(n);
      case "upperLetter": return letter(n).toUpperCase();
      case "lowerRoman": return romeins(n);
      case "upperRoman": return romeins(n).toUpperCase();
      case "decimalZero": return String(n).padStart(2, "0");
      default: return String(n);
    }
  }

  // ---------- het document lezen ----------

  function sectie(s) {
    const sz = kind(s, "pgSz"), m = kind(s, "pgMar");
    const t = (x, d) => (getal(x) === undefined ? d : x / 20);
    return {
      breed: t(sz && sz.at.w, 595.3), hoog: t(sz && sz.at.h, 841.9),
      boven: Math.abs(t(m && m.at.top, 72)), onder: Math.abs(t(m && m.at.bottom, 72)),
      links: t(m && (m.at.left ?? m.at.start), 72), rechts: t(m && (m.at.right ?? m.at.end), 72),
      doorlopend: val(kind(s, "type")) === "continuous",
    };
  }

  // Leest de .docx: { secties, blokken, beelden: Map(rid -> bytes) }.
  async function lees(bytes) {
    const z = zip(bytes);
    const rels = xml((await alsTekst(z, "_rels/.rels")) || "");
    const hoofd = zoek(rels, "Relationship").find((r) => /officeDocument$/.test(r.at.Type || ""));
    const docPad = hoofd ? hoofd.at.Target.replace(/^\//, "") : "word/document.xml";
    const map = docPad.includes("/") ? docPad.slice(0, docPad.lastIndexOf("/") + 1) : "";
    const tekst = await alsTekst(z, docPad);
    if (tekst == null) throw new Error("dit is geen Word-document (geen document.xml)");
    const doc = xml(tekst);
    const relPad = map + "_rels/" + docPad.slice(map.length) + ".rels";
    const verwijzing = new Map();
    for (const r of zoek(xml((await alsTekst(z, relPad)) || ""), "Relationship")) {
      if (r.at.TargetMode === "External") continue;
      let doel = r.at.Target.startsWith("/") ? r.at.Target.slice(1) : map + r.at.Target;
      while (/[^/]+\/\.\.\//.test(doel)) doel = doel.replace(/[^/]+\/\.\.\//, "");
      verwijzing.set(r.at.Id, doel);
    }
    const S = stijlen(xml((await alsTekst(z, map + "styles.xml")) || ""));
    const N = nummering(xml((await alsTekst(z, map + "numbering.xml")) || ""));

    const body = pad(doc, "document", "body");
    if (!body) throw new Error("dit Word-document is leeg of onleesbaar");
    const secties = [];
    const blokken = [];
    const beeldIds = new Set();

    function runs(n, rStijl, uit) {
      for (const k of n.kids || []) {
        switch (k.naam) {
          case "r": {
            const r = { ...S.r(val(pad(k, "rPr", "rStyle"))), ...letters(kind(k, "rPr")) };
            const eigen = { ...rStijl, ...r };
            if (eigen.verborgen) break;
            for (const d of k.kids) {
              if (d.naam === "t") uit.push({ tekst: d.kids.map((x) => x.tekst || "").join(""), r: eigen });
              else if (d.naam === "tab" || d.naam === "ptab") uit.push({ tab: true, r: eigen });
              else if (d.naam === "br" || d.naam === "cr") uit.push(d.at.type === "page" ? { pagina: true } : { br: true, r: eigen });
              else if (d.naam === "noBreakHyphen") uit.push({ tekst: "-", r: eigen });
              else if (d.naam === "sym") uit.push({ tekst: "?", r: eigen });
              else if (d.naam === "drawing" || d.naam === "pict" || d.naam === "object") {
                const blip = zoek(d, "blip")[0], img = zoek(d, "imagedata")[0];
                const rid = blip ? blip.at.embed : img ? img.at.id : null;
                if (!rid) continue;
                const ext = zoek(d, "extent")[0];
                beeldIds.add(rid);
                uit.push({ beeld: rid, b: ext ? ext.at.cx / 12700 : 0, h: ext ? ext.at.cy / 12700 : 0, r: eigen });
              }
            }
            break;
          }
          case "hyperlink": case "ins": case "smartTag": case "customXml": case "fldSimple": case "moveTo": case "bdo": case "dir":
            runs(k, rStijl, uit); break;
          case "sdt": runs(kind(k, "sdtContent") || { kids: [] }, rStijl, uit); break;
          case "oMath": case "oMathPara":
            for (const t of zoek(k, "t")) uit.push({ tekst: t.kids.map((x) => x.tekst || "").join(""), r: { ...rStijl, schuin: true } });
            break;
          default: break;
        }
      }
      return uit;
    }

    function para(p, sectieNr) {
      const pPr = kind(p, "pPr");
      const stijl = val(kind(pPr, "pStyle")) || S.standaardAlinea;
      const eigenP = alinea(pPr);
      let a = { ...S.standaardP, ...S.p(stijl), ...eigenP };
      const rStijl = { ...S.standaardR, ...S.r(stijl) };
      let label = null, labelR = rStijl;
      if (a.numId && a.numId !== "0") {
        const lv = a.niveau || 0;
        const niv = N.niveau(a.numId, lv);
        if (niv) {
          // De inspringing van de lijst, tenzij de alinea zelf iets zegt.
          a = { ...S.standaardP, ...S.p(stijl), ...niv.p, ...eigenP };
          label = N.label(a.numId, lv);
          labelR = { ...rStijl, ...letters(pad(pPr, "rPr")), ...niv.r };
        }
      }
      const markR = { ...rStijl, ...letters(pad(pPr, "rPr")) };
      return { soort: "p", a, runs: runs(p, rStijl, []), label, labelR, markR, sectie: sectieNr };
    }

    function tabel(t, sectieNr) {
      const tblPr = kind(t, "tblPr");
      const stijl = val(kind(tblPr, "tblStyle")) || S.standaardTabel;
      let randen = tabelRanden(kind(tblPr, "tblBorders"));
      if (randen == null) randen = S.randen(stijl);
      const kolommen = kids(kind(t, "tblGrid"), "gridCol").map((g) => (getal(g.at.w) || 0) / 20);
      const rijen = [];
      for (const tr of kids(t, "tr")) {
        const cellen = [];
        for (const tc of tr.kids.filter((k) => k.naam === "tc" || k.naam === "sdt")) {
          const cel = tc.naam === "sdt" ? kind(kind(tc, "sdtContent"), "tc") : tc;
          if (!cel) continue;
          const tcPr = kind(cel, "tcPr");
          const vm = kind(tcPr, "vMerge");
          cellen.push({
            span: getal(val(kind(tcPr, "gridSpan"))) || 1,
            vervolg: !!vm && val(vm) !== "restart",
            blokken: inhoud(cel, sectieNr, []),
          });
        }
        rijen.push(cellen);
      }
      return { soort: "tbl", kolommen, rijen, randen: randen !== false, sectie: sectieNr };
    }

    function inhoud(n, sectieNr, uit) {
      for (const k of n.kids || []) {
        if (k.naam === "p") uit.push(para(k, sectieNr));
        else if (k.naam === "tbl") uit.push(tabel(k, sectieNr));
        else if (k.naam === "sdt") inhoud(kind(k, "sdtContent") || { kids: [] }, sectieNr, uit);
        else if (k.naam === "customXml") inhoud(k, sectieNr, uit);
      }
      return uit;
    }

    // De body, met de secties: een sectPr in een alinea sluit een sectie af.
    let nr = 0;
    const loop = (n) => {
      for (const k of n.kids || []) {
        if (k.naam === "p") {
          blokken.push(para(k, nr));
          const s = pad(k, "pPr", "sectPr");
          if (s) { secties[nr] = sectie(s); nr++; }
        } else if (k.naam === "tbl") blokken.push(tabel(k, nr));
        else if (k.naam === "sdt") loop(kind(k, "sdtContent") || { kids: [] });
        else if (k.naam === "customXml") loop(k);
        else if (k.naam === "sectPr") secties[nr] = sectie(k);
      }
    };
    loop(body);
    for (let i = 0; i <= nr; i++) if (!secties[i]) secties[i] = secties[i + 1] || secties[i - 1] || sectie(null);

    const beelden = new Map();
    for (const rid of beeldIds) {
      const p = verwijzing.get(rid);
      const b = p ? await uitpakken(z, p) : null;
      if (b) beelden.set(rid, b);
    }
    return { secties, blokken, beelden };
  }

  // ---------- opmaken ----------

  const FAMILIES = {
    Helvetica: ["Helvetica", "HelveticaBold", "HelveticaOblique", "HelveticaBoldOblique"],
    Times: ["TimesRoman", "TimesRomanBold", "TimesRomanItalic", "TimesRomanBoldItalic"],
    Courier: ["Courier", "CourierBold", "CourierOblique", "CourierBoldOblique"],
  };
  function familie(naam) {
    const n = String(naam || "").toLowerCase();
    if (/times|cambria|georgia|garamond|book|palatino|serif(?!.*sans)|minion|constantia|baskerville/.test(n)) return "Times";
    if (/courier|consolas|mono|lucida console|menlo/.test(n)) return "Courier";
    return "Helvetica";
  }

  const VERVANG = { " ": " ", " ": " ", " ": " ", "​": "", "­": "", "−": "-", "‐": "-", "‑": "-",
    "≤": "<=", "≥": ">=", "≠": "=/=", "→": "->", "←": "<-", "≈": "~", "√": "V", "…": "...", "": "•", "": "-" };

  // Maakt een pdf (Uint8Array) uit het gelezen document.
  async function maakPdf(PDFLib, model) {
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const pdf = await PDFDocument.create();
    const fonts = new Map();
    const font = (r) => {
      const f = FAMILIES[familie(r.font)][(r.vet ? 1 : 0) + (r.schuin ? 2 : 0)];
      if (!fonts.has(f)) fonts.set(f, pdf.embedStandardFont(StandardFonts[f]));
      return fonts.get(f);
    };
    // Tekens die de standaardletters niet kennen, worden "?".
    const goed = new Map();
    const veilig = (f, s) => {
      let uit = "";
      for (const ch of s) {
        const c = VERVANG[ch] ?? ch;
        for (const x of c) {
          let ok = goed.get(x);
          if (ok === undefined) { try { f.widthOfTextAtSize(x, 10); ok = true; } catch (_) { ok = false; } goed.set(x, ok); }
          uit += ok ? x : "?";
        }
      }
      return uit;
    };
    const beelden = new Map();
    for (const [rid, b] of model.beelden) {
      try {
        if (b[0] === 0x89 && b[1] === 0x50) beelden.set(rid, await pdf.embedPng(b));
        else if (b[0] === 0xff && b[1] === 0xd8) beelden.set(rid, await pdf.embedJpg(b));
      } catch (_) { /* een kapotte afbeelding laten we weg */ }
    }
    const kleur = (hex) => { const h = hex || "000000"; return rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255); };

    const grootte = (r) => r.grootte || 11;
    const effectief = (r) => (r.positie ? grootte(r) * 0.65 : grootte(r));
    const breedte = (f, s, g) => f.widthOfTextAtSize(s, g);

    // Een alinea in regels: [{ hoogte, ops }], ops relatief (x vanaf de linkerkant, y vanaf de bovenkant van de regel).
    function regels(p, ruimte) {
      const a = p.a;
      const links = Math.max(0, a.links || 0), rechts = Math.max(0, a.rechts || 0);
      const eerste = a.eerste || 0;
      // Stukjes: woorden, spaties, tabs, beelden, regeleinden.
      const stukjes = [];
      for (const run of p.runs) {
        if (run.pagina) { stukjes.push({ pagina: true }); continue; }
        if (run.br) { stukjes.push({ br: true, r: run.r }); continue; }
        if (run.tab) { stukjes.push({ tab: true, r: run.r }); continue; }
        if (run.beeld) {
          const b = beelden.get(run.beeld);
          if (!b) continue;
          let w = run.b || b.width * 0.75, h = run.h || b.height * 0.75;
          const max = ruimte - links - rechts;
          if (w > max) { h *= max / w; w = max; }
          stukjes.push({ beeld: b, w, h });
          continue;
        }
        const r = run.r, f = font(r), g = effectief(r);
        const t = veilig(f, r.hoofd ? run.tekst.toUpperCase() : run.tekst);
        for (const deel of t.split(/( +)/)) {
          if (!deel) continue;
          stukjes.push({ s: deel, r, f, g, w: breedte(f, deel, g), spatie: /^ +$/.test(deel) });
        }
      }
      const markG = effectief(p.markR);
      const lijnHoogte = (g) => {
        const basis = g * 1.17;
        if (!a.lijn) return basis;
        if (a.lijnSoort === "exact") return a.lijn / 20;
        if (a.lijnSoort === "atLeast") return Math.max(basis, a.lijn / 20);
        return basis * (a.lijn / 240);
      };
      // Een lijst: het label op de eerste regel op links+eerste (meestal
      // hangend), de tekst daarna op de inspringing, zoals de tab in Word.
      let label = null, begin1 = links + eerste;
      if (p.label) {
        const lf = font(p.labelR), lg = effectief(p.labelR), ls = veilig(lf, p.label);
        const lx = Math.max(0, links + Math.min(0, eerste));
        label = { s: ls, f: lf, g: lg, x: lx };
        begin1 = Math.max(links, lx + breedte(lf, ls, lg) + 4);
      }
      const uit = [];
      let regel = [], x = 0, eersteRegel = true;
      const start = () => (eersteRegel ? Math.max(0, begin1) : links);
      const beschikbaar = () => ruimte - rechts - start();
      const sluit = (laatste) => {
        while (regel.length && regel[regel.length - 1].spatie) regel.pop();
        const ops = [];
        let hoog = 0, stijg = 0;
        for (const s of regel) {
          if (s.beeld) { stijg = Math.max(stijg, s.h); hoog = Math.max(hoog, s.h); } else if (s.g) { stijg = Math.max(stijg, s.g * 0.9); hoog = Math.max(hoog, lijnHoogte(s.g)); }
        }
        if (!regel.length || !hoog) { hoog = lijnHoogte(markG); stijg = markG * 0.9; }
        const begin = start();
        const vrij = beschikbaar() - regel.reduce((t, s) => t + s.w, 0);
        let dx = 0, extra = 0;
        if (a.uitlijn === "center") dx = vrij / 2;
        else if (a.uitlijn === "right") dx = vrij;
        else if (a.uitlijn === "both" && !laatste) {
          const n = regel.filter((s) => s.spatie).length;
          if (n && vrij > 0) extra = vrij / n;
        }
        if (eersteRegel && label) {
          stijg = Math.max(stijg, label.g * 0.9);
          ops.push({ t: "tekst", x: label.x, y: stijg, s: label.s, f: label.f, g: label.g, r: p.labelR });
        }
        let cx = begin + Math.max(0, dx);
        for (const s of regel) {
          if (s.beeld) ops.push({ t: "beeld", x: cx, y: stijg - s.h, w: s.w, h: s.h, b: s.beeld });
          else if (!s.spatie && s.s) {
            const op = s.r.positie === "superscript" ? -grootte(s.r) * 0.33 : s.r.positie === "subscript" ? grootte(s.r) * 0.12 : 0;
            ops.push({ t: "tekst", x: cx, y: stijg + op, s: s.s, f: s.f, g: s.g, r: s.r });
          }
          if (s.g && (s.r.onder || s.r.door) && !s.tabRuimte) {
            const w = s.w + (s.spatie ? extra : 0);
            if (s.r.onder) ops.push({ t: "lijn", x1: cx, x2: cx + w, y: stijg + s.g * 0.12, d: Math.max(0.5, s.g / 18), r: s.r });
            if (s.r.door) ops.push({ t: "lijn", x1: cx, x2: cx + w, y: stijg - s.g * 0.3, d: Math.max(0.5, s.g / 18), r: s.r });
          }
          cx += s.w + (s.spatie ? extra : 0);
        }
        uit.push({ hoogte: Math.max(hoog, stijg * 1.1), ops });
        regel = []; x = 0; eersteRegel = false;
      };
      // Een woord dat niet op een regel past, knippen we per letter.
      const knip = (s) => {
        const delen = [];
        let huidig = "";
        for (const ch of s.s) {
          if (huidig && breedte(s.f, huidig + ch, s.g) > beschikbaar()) { delen.push(huidig); huidig = ""; }
          huidig += ch;
        }
        if (huidig) delen.push(huidig);
        return delen.map((d) => ({ ...s, s: d, w: breedte(s.f, d, s.g) }));
      };
      const lijst = [...stukjes];
      while (lijst.length) {
        const s = lijst.shift();
        if (s.pagina) { if (regel.length) sluit(true); uit.push({ pagina: true }); continue; }
        if (s.br) { sluit(true); continue; }
        if (s.tab) {
          const stap = 36, abs = start() + x;
          let w = stap - (abs % stap);
          if (w < 2) w += stap;
          if (x + w > beschikbaar()) { sluit(false); continue; }
          regel.push({ w, g: effectief(s.r), r: s.r, s: "", spatie: false, tabRuimte: true });
          x += w;
          continue;
        }
        if (s.spatie && !regel.length && !eersteRegel) continue;
        if (!s.spatie && x + s.w > beschikbaar() && regel.length) sluit(false);
        if (!s.spatie && !s.beeld && s.w > beschikbaar()) {
          const delen = knip(s);
          if (delen.length > 1) { lijst.unshift(...delen); continue; }
        }
        regel.push(s);
        x += s.w;
      }
      if (regel.length || !uit.length || uit[uit.length - 1].pagina) sluit(true);
      return uit;
    }

    // Een tabel in rijen: [{ hoogte, ops }] met ops relatief.
    function rijen(t, ruimte) {
      let kol = t.kolommen.length ? t.kolommen : [ruimte];
      const totaal = kol.reduce((a, b) => a + b, 0) || ruimte;
      if (totaal > ruimte || !t.kolommen.length) kol = kol.map((k) => (k / totaal) * ruimte);
      const PAD = 5.4, V = 2;
      const uit = [];
      for (const rij of t.rijen) {
        let k = 0, hoog = 0;
        const cellen = [];
        for (const c of rij) {
          const x = kol.slice(0, k).reduce((a, b) => a + b, 0);
          const w = kol.slice(k, k + c.span).reduce((a, b) => a + b, 0) || (ruimte - x);
          k += c.span;
          const inh = c.vervolg ? { hoogte: 0, ops: [] } : stapel(c.blokken, Math.max(10, w - 2 * PAD));
          hoog = Math.max(hoog, inh.hoogte + 2 * V);
          cellen.push({ x, w, inh, vervolg: c.vervolg });
        }
        const ops = [];
        for (const c of cellen) {
          for (const o of c.inh.ops) ops.push(schuif(o, c.x + PAD, V));
          if (t.randen) {
            const R = { kleur: "000000" };
            ops.push({ t: "lijn", x1: c.x, x2: c.x + c.w, y: hoog, d: 0.5, r: R });
            if (!c.vervolg) ops.push({ t: "lijn", x1: c.x, x2: c.x + c.w, y: 0, d: 0.5, r: R });
            ops.push({ t: "vlijn", x: c.x, y1: 0, y2: hoog, d: 0.5, r: R });
            ops.push({ t: "vlijn", x: c.x + c.w, y1: 0, y2: hoog, d: 0.5, r: R });
          }
        }
        uit.push({ hoogte: hoog, ops });
      }
      return uit;
    }

    const schuif = (o, dx, dy) => {
      const n = { ...o };
      if ("x" in n) n.x += dx;
      if ("x1" in n) { n.x1 += dx; n.x2 += dx; }
      if ("y" in n) n.y += dy;
      if ("y1" in n) { n.y1 += dy; n.y2 += dy; }
      return n;
    };

    // Blokken onder elkaar in een cel, zonder pagina-einden.
    function stapel(blokken, ruimte) {
      let y = 0;
      const ops = [];
      blokken.forEach((b, i) => {
        const stukken = b.soort === "p" ? regels(b, ruimte).filter((r) => !r.pagina) : rijen(b, ruimte);
        if (b.soort === "p" && i > 0) y += b.a.voor || 0;
        for (const r of stukken) { for (const o of r.ops) ops.push(schuif(o, 0, y)); y += r.hoogte; }
        if (b.soort === "p" && i < blokken.length - 1) y += b.a.na || 0;
      });
      return { hoogte: y, ops };
    }

    // De stroom over de pagina's.
    let blad = null, y = 0, sec = null, leeg = true;
    const bladen = [];
    const nieuwBlad = (s) => {
      sec = s;
      blad = { s, ops: [] };
      bladen.push(blad);
      y = s.boven;
      leeg = true;
    };
    let vorigeSectie = -1;
    for (const b of model.blokken) {
      const s = model.secties[b.sectie] || model.secties[model.secties.length - 1];
      if (!blad) nieuwBlad(s);
      else if (b.sectie !== vorigeSectie && vorigeSectie >= 0 && !s.doorlopend) nieuwBlad(s);
      vorigeSectie = b.sectie;
      const ruimte = sec.breed - sec.links - sec.rechts;
      const plaats = (stuk) => {
        if (stuk.pagina) { nieuwBlad(sec); return; }
        if (y + stuk.hoogte > sec.hoog - sec.onder && !leeg) nieuwBlad(sec);
        for (const o of stuk.ops) blad.ops.push(schuif(o, sec.links, y));
        y += stuk.hoogte;
        leeg = false;
      };
      if (b.soort === "p") {
        if (b.a.nieuweBlad && !leeg) nieuwBlad(sec);
        if (!leeg) y += b.a.voor || 0;
        for (const r of regels(b, ruimte)) plaats(r);
        y += b.a.na || 0;
      } else {
        for (const r of rijen(b, ruimte)) plaats(r);
      }
    }
    if (!bladen.length) nieuwBlad(model.secties[0] || sectie(null));

    for (const bl of bladen) {
      const page = pdf.addPage([bl.s.breed, bl.s.hoog]);
      const H = bl.s.hoog;
      for (const o of bl.ops) {
        if (o.t === "tekst") page.drawText(o.s, { x: o.x, y: H - o.y, size: o.g, font: o.f, color: kleur(o.r.kleur) });
        else if (o.t === "lijn") page.drawLine({ start: { x: o.x1, y: H - o.y }, end: { x: o.x2, y: H - o.y }, thickness: o.d, color: kleur(o.r.kleur) });
        else if (o.t === "vlijn") page.drawLine({ start: { x: o.x, y: H - o.y1 }, end: { x: o.x, y: H - o.y2 }, thickness: o.d, color: kleur(o.r.kleur) });
        else if (o.t === "beeld") page.drawImage(o.b, { x: o.x, y: H - o.y - o.h, width: o.w, height: o.h });
      }
    }
    return pdf.save();
  }

  const isDocx = (bytes, naam) => bytes && bytes[0] === 0x50 && bytes[1] === 0x4b && /\.(docx|docm|dotx|dotm)$/i.test(String(naam || ""));

  // Word (.docx) naar pdf. PDFLib: de pdf-lib die al in Krijtje zit.
  async function naarPdf(PDFLib, bytes) {
    return maakPdf(PDFLib, await lees(bytes));
  }

  // De naam van de pdf: "verslag.docx" wordt "verslag.pdf".
  const pdfNaam = (naam) => String(naam || "document").replace(/\.(docx|docm|dotx|dotm|doc)$/i, "") + ".pdf";

  const Word = { zip, xml, lees, naarPdf, isDocx, pdfNaam, familie, formatteer };
  if (typeof module !== "undefined") module.exports = Word;
  if (typeof globalThis !== "undefined") globalThis.KrijtjeWord = Word;
})();
