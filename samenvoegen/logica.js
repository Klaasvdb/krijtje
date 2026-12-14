// Samenvoegen: wat geen DOM en geen netwerk nodig heeft.
//
//   - de antwoorden van Smartschool lezen: de gewone pagina van Documenten en
//     de module Uploadzone (de beheerpagina van Documenten leest documenten/logica.js);
//   - aan de eerste bytes zien wat een bestand echt is (de naam liegt soms);
//   - pdf's en foto's samenvoegen met pdf-lib, dat als argument binnenkomt.
//
// Puur, zodat het in node te testen is (test/samenvoegen.test.cjs).
(() => {
  "use strict";

  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
  const ontsnap = (t) => String(t || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (heel, e) => {
    if (e[0] === "#") {
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : heel;
    }
    return ENT[e.toLowerCase()] || heel;
  });
  const schoon = (t) => ontsnap(String(t || "").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

  // ---------- Documenten, gewone weergave ----------
  //
  // Eén `<div class="smsc_cm_body_row ...">` per item (gelezen op 2026-12-11).
  // Een map linkt naar Documents/Index/Index, een bestand heeft een link naar
  // Documents/Download. Wat geen van beide heeft (een webpagina), komt mee
  // zonder url: dan staat het bij wat niet meegaat, in plaats van te verdwijnen.

  function plaats(pad) {
    const m = String(pad || "").match(/^\/Documents\/(Admin\/)?Index(?:\/Index)?\/courseID\/(\d+)(?:\/parentID\/(\d+))?\/ssID\/(\d+)/);
    return m ? { beheer: !!m[1], course: m[2], map: m[3] || "0", ss: m[4] } : null;
  }

  // Ook een lege map draagt een kruimelpad; de pagina "geen toegang" en de
  // aanmeldpagina niet.
  const isGewonePagina = (html) => /class="smsc_cm_breadcrumb/.test(html || "") && /class="smsc_cm_body"/.test(html || "");

  function gewoneRijen(html) {
    const uit = [];
    for (const rij of String(html || "").split(/<div[^>]*class="smsc_cm_body_row[ "]/).slice(1)) {
      const link = rij.match(/<a [^>]*class="smsc_cm_link[^>]*>([\s\S]*?)(?:<a |<\/a>)/);
      const titel = link && link[0].match(/title="([^"]*)"/);
      const naam = schoon(titel && titel[1]) || schoon(link && link[1]);
      const map = rij.match(/href="\/Documents\/Index\/Index\/courseID\/\d+\/parentID\/(\d+)\//);
      const dl = rij.match(/href="(\/Documents\/Download\/Index\/[^"]+)"/);
      if (map && !dl) uit.push({ id: map[1], naam, map: true, download: "" });
      else uit.push({ id: (rij.match(/docID\/(\d+)/) || [])[1] || "", naam, map: false, download: dl ? ontsnap(dl[1]) : "" });
    }
    return uit;
  }

  // ---------- Uploadzone ----------
  //
  // De boom (POST ?module=Uploadzone&file=tree, id=<knoop>) geeft json-knopen
  // { attributes: { id: "uploadmap_500", rel: "uploadmap", clickurl }, data: { title } }.
  // `rel`: tree, map, uploadmap, group, user, uploadfile, correction.
  // De clickurl is meteen de `action` van het commando dat die pagina geeft:
  // <subsystem>page</subsystem>. Gelezen op 2026-12-11.

  function knopen(json) {
    let lijst = json;
    if (typeof json === "string") { try { lijst = JSON.parse(json); } catch (_) { return null; } }
    if (lijst && !Array.isArray(lijst)) lijst = [lijst];
    if (!lijst) return null;
    const knoop = (k) => {
      const a = (k && k.attributes) || {};
      const titel = k && k.data && typeof k.data === "object" ? k.data.title : k && k.data;
      return {
        id: String(a.id || ""), soort: a.rel || "", klik: a.clickurl || "", naam: schoon(titel),
        icoon: String((k && k.data && typeof k.data === "object" && k.data.icon) || ""),
        kinderen: Array.isArray(k && k.children) ? k.children.map(knoop) : [],
        meer: !!(k && k.hasChildren),
      };
    };
    return lijst.map(knoop);
  }

  const cdata = (v) => `<![CDATA[${String(v).replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
  function paginaCommando(klik, knoopId) {
    if (!/^[A-Za-z0-9+/=_-]+$/.test(klik)) throw new Error("onverwacht adres in de boom");
    // `undefined` als tekst: zo stuurt de boom van Smartschool het zelf ook.
    const p = { nodeID: knoopId, specDivID: "undefined" };
    return `<request><command><subsystem>page</subsystem><action>${klik}</action><params>` +
      Object.entries(p).map(([k, v]) => `<param name="${k}">${cdata(v)}</param>`).join("") +
      "</params></command></request>";
  }

  // Het stuk html uit het xml-antwoord, of null als het er niet in zit.
  function laadpagina(xml) {
    const m = String(xml || "").match(/<loadpage>([\s\S]*?)<\/loadpage>/);
    if (!m) return null;
    const cd = m[1].match(/^\s*<!\[CDATA\[([\s\S]*)\]\]>\s*$/);
    return cd ? cd[1] : ontsnap(m[1]);
  }

  // De ingediende bestanden op de pagina van één leerling. `aantal` is wat
  // Smartschool zelf telt: klopt dat niet met wat we vonden, dan missen we
  // iets, en dat moet de leerkracht weten. Verbeterde bestanden gaan over een
  // andere functie dan `downloaduploadfile` en tellen niet mee.
  function ingediend(html) {
    const t = schoon(html).match(/ingediende bestanden\s*:?\s*(\d+)/i);
    const werken = [];
    for (const blok of String(html || "").split(/id=["']correctioninfo_\d+["']/).slice(1)) {
      let naam = "";
      for (const m of blok.matchAll(/<a\s[^>]*>([\s\S]*?)<\/a>/g)) { naam = schoon(m[1]); if (naam) break; }
      for (const m of blok.matchAll(/href=(["'])(\/?\?[^"']*?)\1/g)) {
        const url = ontsnap(m[2]);
        if (!/[?&]function=downloaduploadfile(&|$)/.test(url)) continue;
        const id = (url.match(/[?&]fileID=(\d+)/) || [])[1];
        if (!id || werken.some((w) => w.id === id)) continue;
        werken.push({ id, naam: naam || "bestand " + id, url });
        break;
      }
    }
    return { aantal: t ? Number(t[1]) : null, werken };
  }

  // ---------- wat is het voor bestand? ----------

  function soort(bytes) {
    const b = bytes;
    const is = (van, ...w) => w.every((x, i) => b[van + i] === x);
    const tekst = (van, n) => String.fromCharCode(...b.subarray(van, van + n));
    if (is(0, 0xff, 0xd8, 0xff)) return "jpeg";
    if (is(0, 0x89, 0x50, 0x4e, 0x47)) return "png";
    if (tekst(0, 4) === "GIF8") return "gif";
    if (tekst(0, 2) === "BM" && b.length > 26) return "bmp";
    if (tekst(0, 4) === "RIFF" && tekst(8, 4) === "WEBP") return "webp";
    if (tekst(4, 4) === "ftyp" && /^(heic|heix|hevc|heim|heis|mif1|msf1|avif)/.test(tekst(8, 4))) {
      return tekst(8, 4) === "avif" ? "avif" : "heic";
    }
    // Sommige pdf's hebben wat rommel voor de kop; de eerste 1024 bytes tellen.
    if (tekst(0, Math.min(1024, b.length)).includes("%PDF-")) return "pdf";
    return "ander";
  }
  const BEELD = new Set(["jpeg", "png", "gif", "bmp", "webp", "heic", "avif"]);

  const extensie = (naam) => (String(naam || "").match(/\.([a-z0-9]{1,8})$/i) || ["", ""])[1].toLowerCase();

  function redenNiet(soortNaam, naam) {
    const e = extensie(naam);
    if (soortNaam === "heic") return "foto in HEIC (iPhone), die kan Chrome niet lezen";
    if (e === "doc") return "oud Word-bestand (.doc): bewaar het in Word als .docx";
    if (/^(docx|docm|odt|rtf|pages)$/.test(e)) return "Word-document, geen pdf";
    if (/^(pptx?|ppsx?|odp|key)$/.test(e)) return "presentatie, geen pdf";
    if (/^(xlsx?|xlsm|ods|csv|numbers)$/.test(e)) return "rekenblad, geen pdf";
    if (/^(zip|rar|7z|gz)$/.test(e)) return "ingepakt bestand (zip)";
    if (/^(mp4|mov|avi|m4v|webm|mp3|m4a|wav)$/.test(e)) return "film of geluid";
    if (/^(html?|mht)$/.test(e)) return "webpagina";
    return e ? `soort .${e} kan niet in een pdf` : "onbekende soort bestand";
  }

  // De echte bestandsnaam uit Content-Disposition. Een kop komt als latin1
  // binnen, ook als de server utf-8 stuurde.
  function naamUit(kop) {
    const ster = String(kop || "").match(/filename\*=UTF-8''([^;]+)/i);
    if (ster) { try { return decodeURIComponent(ster[1].trim()); } catch (_) { /* verder */ } }
    const m = String(kop || "").match(/filename="([^"]+)"/i) || String(kop || "").match(/filename=([^;]+)/i);
    if (!m) return "";
    const naam = m[1].trim();
    try {
      if (/^[\x00-\xff]*$/.test(naam)) {
        return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(naam, (c) => c.charCodeAt(0)));
      }
    } catch (_) { /* dan was het echt latin1 */ }
    return naam;
  }

  // Een naam die op elke computer als bestand mag.
  const veiligeNaam = (naam) => (String(naam || "").replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ")
    .trim().replace(/[. ]+$/, "").slice(0, 120).trim() || "document");

  // ---------- volgorde ----------

  const vergelijk = (a, b) => String(a || "").localeCompare(String(b || ""), "nl", { numeric: true, sensitivity: "base" });

  // Op naam: eerst de leerling (of de submap), dan het bestand.
  function sorteer(werken, op) {
    const lijst = werken.slice();
    if (op === "naam") lijst.sort((a, b) => vergelijk(a.groep, b.groep) || vergelijk(a.naam, b.naam));
    return lijst;
  }

  // ---------- samenvoegen ----------

  const A4 = [595.28, 841.89];
  const RAND = 28; // een centimeter wit rond een foto

  // Na welke bestanden een blanco bladzijde komt, zodat het volgende op een
  // nieuw blad begint. `samen`: bestanden na elkaar met dezelfde sleutel (van
  // dezelfde leerling) horen bij elkaar. Nooit na het laatste.
  function blancoNa(aantallen, nieuwBlad, samen) {
    let blz = 0;
    return aantallen.map((n, i) => {
      blz += n;
      if (!nieuwBlad || i === aantallen.length - 1) return false;
      if (samen && samen[i] && samen[i] === samen[i + 1]) return false;
      const oneven = blz % 2 === 1;
      blz = 0;
      return oneven;
    });
  }
  const totaal = (aantallen, nieuwBlad, samen) =>
    aantallen.reduce((t, n) => t + n, 0) + blancoNa(aantallen, nieuwBlad, samen).filter(Boolean).length;

  async function laadPdf(PDFLib, bytes) {
    try {
      return await PDFLib.PDFDocument.load(bytes, { parseSpeed: Infinity, throwOnInvalidObject: true, updateMetadata: false });
    } catch (e) {
      throw new Error(/encrypt/i.test(e && (e.message + e.name)) ? "beveiligde pdf (met wachtwoord)" : "kapotte pdf");
    }
  }

  // Ingevulde velden zitten los van de bladzijde en vallen weg bij het
  // kopiëren. Eerst platslaan dus. Geeft false als dat niet lukte.
  function slaPlat(PDFLib, doc) {
    try {
      if (!doc.catalog.lookupMaybe(PDFLib.PDFName.of("AcroForm"), PDFLib.PDFDict)) return true;
      const form = doc.getForm();
      if (form.getFields().length) form.flatten();
      // flatten laat verwijzingen naar de gewiste velden achter; die ruimen we op.
      for (const p of doc.getPages()) {
        const annots = p.node.Annots();
        for (let i = annots ? annots.size() - 1 : -1; i >= 0; i--) if (!annots.lookup(i)) annots.remove(i);
      }
      return true;
    } catch (_) { return false; }
  }

  async function bladzijden(PDFLib, bytes, doel) {
    let doc = await laadPdf(PDFLib, bytes);
    let plat = slaPlat(PDFLib, doc);
    if (!plat) doc = await laadPdf(PDFLib, bytes); // half platgeslagen: opnieuw beginnen
    let kopie;
    try {
      const n = doc.getPageCount();
      if (!n) throw new Error("leeg");
      kopie = await doel.copyPages(doc, doc.getPageIndices());
    } catch (_) { throw new Error("kapotte pdf"); }
    return { kopie, waarschuwing: plat ? "" : "invulvelden staan er misschien niet op" };
  }

  // Op voorhand nakijken, met dezelfde stappen als het echte samenvoegen: wat
  // hier lukt, lukt straks ook.
  async function bekijkPdf(PDFLib, bytes) {
    const proef = await PDFLib.PDFDocument.create();
    const { kopie, waarschuwing } = await bladzijden(PDFLib, bytes, proef);
    return { paginas: kopie.length, waarschuwing };
  }

  // `delen`: [{ naam, soort: "pdf" | "foto", paginas, samen, bytes: async () => Uint8Array }],
  // een foto als jpeg. Lukt er een niet, dan stopt alles: liever geen pdf dan
  // een waar stil iemand in ontbreekt.
  async function voegSamen(PDFLib, delen, { nieuwBlad = false, titel = "", voortgang = () => {} } = {}) {
    const doel = await PDFLib.PDFDocument.create();
    doel.setTitle(titel);
    doel.setCreator("Krijtje");
    const blanco = blancoNa(delen.map((d) => d.paginas), nieuwBlad, delen.map((d) => d.samen));
    for (let i = 0; i < delen.length; i++) {
      const d = delen[i];
      await voortgang(i, d);
      try {
        const bytes = await d.bytes();
        let gemaakt = [];
        if (d.soort === "pdf") {
          gemaakt = (await bladzijden(PDFLib, bytes, doel)).kopie;
          for (const p of gemaakt) doel.addPage(p);
        } else {
          const beeld = await doel.embedJpg(bytes);
          const [w, h] = beeld.width > beeld.height ? [A4[1], A4[0]] : A4;
          const s = Math.min((w - 2 * RAND) / beeld.width, (h - 2 * RAND) / beeld.height);
          const p = doel.addPage([w, h]);
          p.drawImage(beeld, { x: (w - beeld.width * s) / 2, y: (h - beeld.height * s) / 2, width: beeld.width * s, height: beeld.height * s });
          gemaakt = [p];
        }
        if (gemaakt.length !== d.paginas) throw new Error("het aantal bladzijden klopt niet");
        if (blanco[i]) {
          const { width, height } = gemaakt[gemaakt.length - 1].getSize();
          doel.addPage([width, height]);
        }
      } catch (e) {
        throw new Error(`${d.naam}: ${e.message}`);
      }
    }
    return doel.save({ objectsPerTick: 2000 });
  }

  const Samenvoegen = {
    ontsnap, schoon, plaats, isGewonePagina, gewoneRijen, knopen, paginaCommando, laadpagina, ingediend,
    soort, BEELD, redenNiet, naamUit, veiligeNaam, sorteer, blancoNa, totaal, bekijkPdf, voegSamen,
  };
  if (typeof module !== "undefined") module.exports = Samenvoegen;
  if (typeof globalThis !== "undefined") globalThis.KrijtjeSamenvoegen = Samenvoegen;
})();
