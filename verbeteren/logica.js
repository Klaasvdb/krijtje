// Krijtje, Verbeteren: de logica, zonder DOM. Werkt in de browser (globaal
// KrijtjeVerbeteren) en in Node (voor de tests).
//
// Een map met verbeterde pdf's, uit één keer opladen in de Uploadzone: elke
// pdf gaat als verbetering naar het ingediende bestand van de juiste leerling.
//
// Hoe Smartschool zelf een verbetering opslaat (knop "Verbeteren" bij een
// ingediend bestand), gelezen in de Uploadzone op 2026-12-13. Alles via de
// dispatcher `/?module=Uploadzone&file=dispatcher&function=dispatcher`,
// subsystem `uploadzone`:
//   1. correctuploadfile     courseID, ssID, mapID, fileID, randomDir
//      De randomDir staat op de pagina van de leerling, in
//      oUploadzone.correctUploadFileById('<fileID>','<randomDir>').
//      Antwoord: command `filecorrection`, met het venster als html. Daarin
//      <input id="correctionrandomDir" value="..."> (de map voor de upload)
//      en <input id="innertablelistaantal" value="0">.
//   2. het bestand naar die map: POST /Upload/Upload/index (multipart:
//      file, uploadDir), zoals het afdrukcentrum.
//   3. enduploadrefresh       courseID, ssID, mapID, fileID, randomDir
//      (randomDir = correctionrandomDir). Antwoord: command
//      `changecorrectionafterupload`, details: [lijst als html, aantal].
//   4. savecorrectuploadfile  courseID, ssID, mapID, fileID, randomDir,
//      aantal, commentaar (html), current (keep | keepandnew), wopi (false).
//      Antwoord: command `filecorrectiondone`.
// Stap 3 en 4 hebben we niet echt uitgevoerd (dan krijgt een leerling een
// verbetering); hun antwoord lezen we daarom ruim.
(() => {
  "use strict";

  const ontsnap = (s) => String(s == null ? "" : s)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, "&");

  // Kleine letters, zonder accenten, alleen letters en cijfers, met spaties.
  function normaal(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  // De naam zonder extensie en zonder wat er bij het verbeteren vaak bijkomt:
  // "taak lotte (1).pdf", "taak lotte_verbeterd.pdf", "taak lotte - kopie.pdf".
  const EXTRA = /\b(verbeterd|verbetering|gecorrigeerd|correctie|feedback|nagekeken|kopie|copy|annotated|geannoteerd)\b/g;
  function kern(bestand) {
    const zonder = String(bestand || "").replace(/\.[a-z0-9]{1,5}$/i, "");
    return normaal(zonder).replace(EXTRA, " ").replace(/\b\d{1,2}\b$/, " ").replace(/\s+/g, " ").trim();
  }

  const woorden = (naam) => normaal(naam).split(" ").filter((w) => w.length > 1 && /[a-z]/.test(w));

  // De verbeterknoppen op de pagina van één leerling: fileID -> randomDir.
  function verbeterKnoppen(html) {
    const uit = new Map();
    for (const m of String(html || "").matchAll(/correctUploadFileById\(\s*'(\d+)'\s*,\s*'([A-Za-z0-9]+)'\s*\)/g)) {
      if (!uit.has(m[1])) uit.set(m[1], m[2]);
    }
    return uit;
  }

  // pdfs:       [{ pad, naam }]  pad = webkitRelativePath (met de mapnamen)
  // leerlingen: [{ sleutel, naam, werken: [{ id, naam }] }]
  // Uit: per pdf { pdf, leerling, werk, hoe } met hoe "naam" (de naam van de
  // leerling staat in het pad), "bestand" (de oorspronkelijke bestandsnaam)
  // of "" (niet gevonden: de leerkracht kiest zelf). `twijfel` als een
  // leerling meer bestanden indiende en Krijtje er een moest kiezen.
  function koppel(pdfs, leerlingen) {
    const kennis = leerlingen.map((l) => ({ l, w: woorden(l.naam) })).filter((x) => x.w.length);
    // Elk ingediend bestand, met wie het indiende (een groepswerk staat bij elk lid).
    const perKern = new Map();
    for (const l of leerlingen) for (const w of l.werken) {
      const k = kern(w.naam);
      if (!k) continue;
      if (!perKern.has(k)) perKern.set(k, []);
      if (!perKern.get(k).some((x) => x.werk.id === w.id)) perKern.get(k).push({ leerling: l, werk: w });
    }
    return pdfs.map((pdf) => {
      const pad = " " + normaal(pdf.pad || pdf.naam) + " ";
      const eigen = kern(pdf.naam);
      // 1. de oorspronkelijke bestandsnaam, als die maar bij één werk past
      const zelfde = perKern.get(eigen) || [];
      if (zelfde.length === 1 || (zelfde.length > 1 && zelfde.every((x) => x.werk.id === zelfde[0].werk.id))) {
        const bij = zelfde.find((x) => kennis.some((k) => k.l === x.leerling && k.w.every((w) => pad.includes(" " + w + " ")))) || zelfde[0];
        return { pdf, leerling: bij.leerling, werk: bij.werk, hoe: "bestand", twijfel: false };
      }
      // 2. alle woorden van de naam van een leerling staan in het pad; bij
      //    meer kandidaten wint de langste naam, en is dat er niet één, dan niemand
      const pas = kennis.filter((k) => k.w.every((w) => pad.includes(" " + w + " ")));
      const lang = Math.max(0, ...pas.map((k) => k.w.length));
      const beste = pas.filter((k) => k.w.length === lang);
      if (beste.length === 1) {
        const l = beste[0].l;
        const werk = l.werken.find((w) => kern(w.naam) === eigen)
          || l.werken.find((w) => /\.pdf$/i.test(w.naam)) || l.werken[0] || null;
        return { pdf, leerling: l, werk, hoe: werk ? "naam" : "", twijfel: !!werk && l.werken.length > 1 && kern(werk.naam) !== eigen };
      }
      return { pdf, leerling: null, werk: null, hoe: "", twijfel: false };
    });
  }

  // Per ingediend bestand de pdf's die erbij horen: één verbetering per werk.
  function perWerk(koppelingen) {
    const uit = new Map();
    for (const k of koppelingen) {
      if (!k.werk) continue;
      if (!uit.has(k.werk.id)) uit.set(k.werk.id, { leerling: k.leerling, werk: k.werk, pdfs: [] });
      uit.get(k.werk.id).pdfs.push(k.pdf);
    }
    return [...uit.values()];
  }

  // ---------- de dispatcher ----------

  const cdata = (v) => `<![CDATA[${String(v).replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
  function commando(actie, params) {
    if (!/^[a-z]+$/.test(actie)) throw new Error("onverwachte actie");
    return `<request><command><subsystem>uploadzone</subsystem><action>${actie}</action><params>` +
      Object.entries(params).map(([k, v]) => `<param name="${k}">${cdata(v)}</param>`).join("") +
      "</params></command></request>";
  }

  // Het blok van één command uit het antwoord, of null.
  function actie(xml, naam) {
    const t = String(xml || "");
    if (!/<status>\s*ok\s*<\/status>/.test(t)) return null;
    for (const m of t.matchAll(/<action>([\s\S]*?)<\/action>/g)) {
      if (new RegExp(`<command>\\s*${naam}\\s*</command>`).test(m[1])) return m[1];
    }
    return null;
  }

  // Stap 1: de map voor de upload uit het venster "Verbetering van het bestand".
  function correctieMap(xml) {
    const blok = actie(xml, "filecorrection");
    if (blok == null) return null;
    const html = ontsnap(blok.replace(/<!\[CDATA\[|\]\]>/g, ""));
    const m = html.match(/id=["']correctionrandomDir["'][^>]*value=["']([A-Za-z0-9]+)["']/)
      || html.match(/value=["']([A-Za-z0-9]+)["'][^>]*id=["']correctionrandomDir["']/);
    return m ? m[1] : null;
  }

  // Stap 3: hoeveel bestanden er nu in de verbetering zitten. Smartschool
  // stuurt [lijst, aantal]; lukt het lezen niet, dan null.
  function aantalNaUpload(xml) {
    const blok = actie(xml, "changecorrectionafterupload");
    if (blok == null) return null;
    const getallen = [...blok.matchAll(/<(\w+)>\s*(?:<!\[CDATA\[\s*)?(\d+)\s*(?:\]\]>\s*)?<\/\1>/g)].map((m) => Number(m[2]));
    return getallen.length ? getallen[getallen.length - 1] : null;
  }

  // Stap 4: is de verbetering opgeslagen?
  const opgeslagen = (xml) => actie(xml, "filecorrectiondone") != null;

  // Het commentaar als html, zoals de editor van Smartschool het zou sturen.
  function alsHtml(tekst) {
    const t = String(tekst || "").trim();
    if (!t) return "";
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return t.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  }

  const Verbeteren = { normaal, kern, woorden, verbeterKnoppen, koppel, perWerk, commando, actie, correctieMap, aantalNaUpload, opgeslagen, alsHtml };
  if (typeof module !== "undefined") module.exports = Verbeteren;
  if (typeof globalThis !== "undefined") globalThis.KrijtjeVerbeteren = Verbeteren;
})();
