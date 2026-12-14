// Tests voor wordpdf/word.js: een kleine .docx, hier opgebouwd zoals Word
// hem bewaart (een zip met document.xml, styles.xml, numbering.xml en een
// afbeelding), omzetten naar pdf en nakijken wat er op de pagina's staat.
// Verzonnen tekst.
const assert = require("assert");
const zlib = require("zlib");
const PDFLib = require("../samenvoegen/pdf-lib.min.js");
const W = require("../wordpdf/word.js");

// ---------- een zip zoals Word (deflate) ----------
function zipMaak(bestanden) {
  const lokaal = [], centraal = [];
  let o = 0;
  for (const [naam, inhoud] of Object.entries(bestanden)) {
    const n = Buffer.from(naam), ruw = Buffer.from(inhoud), d = zlib.deflateRawSync(ruw);
    const k = Buffer.alloc(30); k.writeUInt32LE(0x04034b50, 0); k.writeUInt16LE(20, 4); k.writeUInt16LE(8, 8);
    k.writeUInt32LE(d.length, 18); k.writeUInt32LE(ruw.length, 22); k.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(d.length, 20); c.writeUInt32LE(ruw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(o, 42);
    lokaal.push(k, n, d); centraal.push(c, n);
    o += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(centraal), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(centraal.length / 2, 8); e.writeUInt16LE(centraal.length / 2, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(o, 16);
  return new Uint8Array(Buffer.concat([...lokaal, cd, e]));
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const p = (tekst, pPr = "", rPr = "") => `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${tekst}</w:t></w:r></w:p>`;
// Een png van 2 bij 1 pixels.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAEElEQVR4nGP4z8DwH4QZGAA9+wP9F2YtaQAAAABJRU5ErkJggg==", "base64");
const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}><w:body>
${p("Verslag fotosynthese", '<w:pStyle w:val="Kop1"/>')}
<w:p><w:r><w:t xml:space="preserve">Gewone tekst met </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>vet</w:t></w:r><w:r><w:t xml:space="preserve"> en </w:t></w:r><w:r><w:rPr><w:i/><w:u w:val="single"/><w:color w:val="C00000"/></w:rPr><w:t>schuin</w:t></w:r><w:r><w:t xml:space="preserve">, Zoë &amp; Noël, 5 € en x² ≤ 3 ☺.</w:t></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>VERBORGEN</w:t></w:r></w:p>
${p("Eerste stap", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')}
${p("Tweede stap", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>')}
${p("Deelstap", '<w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr>')}
${p("Bolletje", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr>')}
<w:tbl><w:tblPr><w:tblStyle w:val="Tabelraster"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="6000"/></w:tblGrid>
<w:tr><w:tc>${p("Stof")}</w:tc><w:tc>${p("Rol")}</w:tc></w:tr>
<w:tr><w:tc>${p("Water")}</w:tc><w:tc>${p("geeft elektronen")}</w:tc></w:tr>
<w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr>${p("over de hele breedte")}</w:tc></w:tr>
</w:tbl>
<w:p><w:r><w:drawing><wp:inline><wp:extent cx="1270000" cy="635000"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rId9"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>
<w:p><w:r><w:br w:type="page"/></w:r><w:r><w:rPr><w:rFonts w:ascii="Times New Roman"/></w:rPr><w:t>Op blad twee</w:t></w:r></w:p>
${p("Hoofdletters", "", "<w:caps/>")}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/></w:sectPr>
</w:body></w:document>`;
const styles = `<?xml version="1.0" encoding="UTF-8"?><w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Standaard"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Kop1"><w:basedOn w:val="Standaard"/><w:pPr><w:spacing w:before="240" w:after="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="2F5496"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="Tabelraster"><w:tblPr><w:tblBorders><w:top w:val="single"/><w:insideH w:val="single"/></w:tblBorders></w:tblPr></w:style>
</w:styles>`;
const numbering = `<?xml version="1.0" encoding="UTF-8"?><w:numbering ${NS}>
<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>
<w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%1.%2)"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val=""/><w:rPr><w:rFonts w:ascii="Symbol"/></w:rPr><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>`;
const docx = zipMaak({
  "[Content_Types].xml": '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
  "_rels/.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  "word/document.xml": document,
  "word/styles.xml": styles,
  "word/numbering.xml": numbering,
  "word/_rels/document.xml.rels": '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/><Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://voorbeeld.be" TargetMode="External"/></Relationships>',
  "word/media/image1.png": PNG,
});

// ---------- kleine stukken ----------
assert.strictEqual(W.familie("Times New Roman"), "Times");
assert.strictEqual(W.familie("Consolas"), "Courier");
assert.strictEqual(W.familie("Calibri"), "Helvetica");
assert.strictEqual(W.formatteer(4, "lowerRoman"), "iv");
assert.strictEqual(W.formatteer(28, "upperLetter"), "AB");
assert.strictEqual(W.pdfNaam("Verslag 4B.docx"), "Verslag 4B.pdf");
assert.ok(W.isDocx(docx, "x.DOCX"));
assert.ok(!W.isDocx(docx, "x.pdf"));
const x = W.xml('<w:p a:b="1 &amp; 2"><w:t>a &lt; b</w:t><w:br/></w:p>');
assert.deepStrictEqual(x.kids[0].at, { b: "1 & 2" });
assert.strictEqual(x.kids[0].kids[0].kids[0].tekst, "a < b");
assert.strictEqual(x.kids[0].kids[1].naam, "br");

// Wat er op de pagina's staat: de tekst uit de inhoud van elke pagina.
function teksten(pdfBytes) {
  return PDFLib.PDFDocument.load(pdfBytes).then((d) => d.getPages().map((pg) => {
    const c = pg.node.Contents();
    const stromen = c instanceof PDFLib.PDFArray ? c.asArray().map((r) => d.context.lookup(r)) : [c];
    const ruw = stromen.map((s) => {
      const b = Buffer.from(s.getContents());
      try { return zlib.inflateSync(b).toString("latin1"); } catch (_) { return b.toString("latin1"); }
    }).join("\n");
    return [...ruw.matchAll(/<([0-9A-Fa-f]+)> Tj/g)].map((m) => new TextDecoder("windows-1252").decode(Buffer.from(m[1], "hex")));
  }));
}

(async () => {
  // ---------- het model ----------
  const m = await W.lees(docx);
  assert.strictEqual(m.secties.length, 1);
  assert.strictEqual(Math.round(m.secties[0].breed), 595);
  assert.strictEqual(m.secties[0].links, 1417 / 20);
  assert.strictEqual(m.blokken[0].a.voor, 12);
  assert.deepStrictEqual(m.blokken.filter((b) => b.soort === "p" && b.label).map((b) => b.label), ["1.", "2.", "2.a)", "•"]);
  const tbl = m.blokken.find((b) => b.soort === "tbl");
  assert.strictEqual(tbl.randen, true);
  assert.deepStrictEqual(tbl.kolommen, [150, 300]);
  assert.strictEqual(tbl.rijen[2][0].span, 2);
  assert.ok(m.beelden.has("rId9"));
  assert.ok(!JSON.stringify(m.blokken).includes("VERBORGEN"));

  // ---------- de pdf ----------
  const pdf = await W.naarPdf(PDFLib, docx);
  const d = await PDFLib.PDFDocument.load(pdf);
  assert.strictEqual(d.getPageCount(), 2);
  assert.deepStrictEqual(d.getPage(0).getSize(), { width: 595.3, height: 841.9 });
  const [een, twee] = await teksten(pdf);
  const alles = een.join(" ");
  for (const w of ["Verslag", "fotosynthese", "vet", "schuin", "Zoë", "Noël", "€", "1.", "2.a)", "•", "Stof", "elektronen", "breedte"]) {
    assert.ok(een.includes(w) || alles.includes(w), `${w} ontbreekt op blad 1: ${alles}`);
  }
  assert.ok(alles.includes("x²") && alles.includes("<=") && alles.includes("?."), alles); // ≤ wordt <=, ☺ wordt ?
  assert.ok(!alles.includes("VERBORGEN"));
  assert.deepStrictEqual(twee, ["Op", "blad", "twee", "HOOFDLETTERS"]);
  // De afbeelding staat op blad 1.
  const res = d.getPage(0).node.Resources();
  assert.ok(res.lookup(PDFLib.PDFName.of("XObject")), "geen afbeelding op blad 1");

  // Een document zonder styles.xml en zonder sectPr: A4-achtig, gewone tekst.
  const kaal = zipMaak({
    "_rels/.rels": '<Relationships><Relationship Id="r" Type="x/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": `<w:document ${NS}><w:body>${p("Alleen tekst")}</w:body></w:document>`,
  });
  const k = await W.naarPdf(PDFLib, kaal);
  assert.deepStrictEqual((await teksten(k))[0], ["Alleen", "tekst"]);

  // Een lang woord wordt geknipt in plaats van over de rand te lopen; veel tekst gaat over meer bladen.
  const lang = zipMaak({
    "_rels/.rels": '<Relationships><Relationship Id="r" Type="x/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": `<w:document ${NS}><w:body>${p("x".repeat(400))}${Array.from({ length: 120 }, (_, i) => p("Regel " + i)).join("")}</w:body></w:document>`,
  });
  const l = await PDFLib.PDFDocument.load(await W.naarPdf(PDFLib, lang));
  assert.ok(l.getPageCount() >= 3, l.getPageCount());

  // Geen zip of geen Word: een duidelijke fout.
  await assert.rejects(W.naarPdf(PDFLib, new Uint8Array([1, 2, 3])), /geen Word-bestand/);
  await assert.rejects(W.naarPdf(PDFLib, zipMaak({ "a.txt": "x" })), /geen Word-document/);

  console.log("wordpdf: alles geslaagd");
})().catch((e) => { console.error(e); process.exit(1); });
