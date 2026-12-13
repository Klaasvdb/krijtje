// Tests voor verbeteren/logica.js. Verzonnen namen. De antwoorden volgen de
// vorm van de echte Uploadzone, gelezen op 2026-12-13: het venster komt als
// ge-escapete html in <details><data>, de verbeterknop staat op de pagina van
// de leerling als oUploadzone.correctUploadFileById('<fileID>','<randomDir>').
const assert = require("assert");
const V = require("../verbeteren/logica.js");

// --- namen ---
assert.strictEqual(V.normaal("DE SMET Ilse"), "de smet ilse");
assert.strictEqual(V.normaal("Lambrechts Zoë"), "lambrechts zoe");
assert.strictEqual(V.kern("taak lotte (1).pdf"), "taak lotte");
assert.strictEqual(V.kern("Taak Lotte_verbeterd.PDF"), "taak lotte");
assert.strictEqual(V.kern("taak lotte - kopie.pdf"), "taak lotte");
assert.deepStrictEqual(V.woorden("DE SMET Ilse"), ["de", "smet", "ilse"]);

// --- de verbeterknoppen op de pagina van een leerling ---
const pagina = `<div class='correctioninfo ' id="correctioninfo_14"><a href="/?module=Uploadzone&file=download&function=downloaduploadfile&fileID=14">taak lotte.pdf</a>
<button class="smscButton blue correct_upload_file_button" onClick="oUploadzone.correctUploadFileById('14','abcDEF123'); return false;">Verbeteren</button>`;
assert.deepStrictEqual([...V.verbeterKnoppen(pagina)], [["14", "abcDEF123"]]);
assert.strictEqual(V.verbeterKnoppen("<p>niets</p>").size, 0);

// --- koppelen ---
const L = [
  { sleutel: "4", naam: "WOUTERS Lotte", werken: [{ id: "14", naam: "taak lotte.pdf" }] },
  { sleutel: "1", naam: "ADAMS Noor", werken: [{ id: "11", naam: "Scan_0001.pdf" }] },
  { sleutel: "2", naam: "CLAES Sam", werken: [{ id: "12", naam: "IMG_0012.jpg" }, { id: "13", naam: "verslag.pdf" }] },
  { sleutel: "7", naam: "DE SMET Ilse", werken: [{ id: "18", naam: "invulblad.pdf" }] },
  { sleutel: "8", naam: "SMET Ilse", werken: [{ id: "19", naam: "Scan_0001.pdf" }] },
  { sleutel: "21", naam: "GOOSSENS Amy", werken: [{ id: "30", naam: "groepstaak.pdf" }] },
  { sleutel: "22", naam: "HERMANS Bas", werken: [{ id: "30", naam: "groepstaak.pdf" }] },
];
const k = V.koppel([
  { pad: "verbeterd/taak lotte_verbeterd.pdf", naam: "taak lotte_verbeterd.pdf" },  // oorspronkelijke naam
  { pad: "verbeterd/Adams Noor/Scan_0001.pdf", naam: "Scan_0001.pdf" },             // naam in de map; bestandsnaam dubbel
  { pad: "verbeterd/Claes_Sam.pdf", naam: "Claes_Sam.pdf" },                       // naam, twee werken: de pdf
  { pad: "verbeterd/De Smet Ilse.pdf", naam: "De Smet Ilse.pdf" },                 // langste naam wint
  { pad: "verbeterd/groepstaak.pdf", naam: "groepstaak.pdf" },                     // groepswerk: één werk
  { pad: "verbeterd/onbekend.pdf", naam: "onbekend.pdf" },
], L);
const kort = k.map((x) => [x.leerling && x.leerling.sleutel, x.werk && x.werk.id, x.hoe, x.twijfel]);
assert.deepStrictEqual(kort, [
  ["4", "14", "bestand", false],
  ["1", "11", "naam", false],
  ["2", "13", "naam", true],
  ["7", "18", "naam", false],
  ["21", "30", "bestand", false],
  [null, null, "", false],
]);
// Een gedeelde bestandsnaam zonder naam in het pad: niet raden.
assert.strictEqual(V.koppel([{ pad: "Scan_0001.pdf", naam: "Scan_0001.pdf" }], L)[0].leerling, null);
// Twee leerlingen met even lange namen in het pad: niet raden.
assert.strictEqual(V.koppel([{ pad: "Adams Noor en Claes Sam.pdf", naam: "x.pdf" }], L)[0].leerling, null);
// Een leerling zonder werk: geen koppeling.
assert.strictEqual(V.koppel([{ pad: "Baert Kobe.pdf", naam: "Baert Kobe.pdf" }], [{ sleutel: "8", naam: "BAERT Kobe", werken: [] }])[0].hoe, "");

// --- per werk ---
const w = V.perWerk([...k, { pdf: { naam: "blad2.pdf" }, leerling: L[0], werk: L[0].werken[0] }]);
assert.deepStrictEqual(w.map((x) => [x.werk.id, x.pdfs.length]), [["14", 2], ["11", 1], ["13", 1], ["18", 1], ["30", 1]]);

// --- de dispatcher ---
const c = V.commando("correctuploadfile", { courseID: 9, fileID: "14", randomDir: "a]]>b" });
assert.ok(c.startsWith("<request><command><subsystem>uploadzone</subsystem><action>correctuploadfile</action>"));
assert.ok(c.includes('<param name="randomDir"><![CDATA[a]]]]><![CDATA[>b]]></param>'));
assert.throws(() => V.commando("x<y", {}));

const venster = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<server><response><status>ok</status><actions><action><subsystem>uploadzone</subsystem><command>filecorrection</command><data><details><data>&lt;input type=&quot;hidden&quot; id=&quot;correctionrandomDir&quot; name=&quot;correctionrandomDir&quot; value=&quot;r3cXYZ987&quot;&gt;
&lt;input type=&quot;hidden&quot; id=&quot;innertablelistaantal&quot; name=&quot;innertablelistaantal&quot; value=&quot;0&quot;&gt;</data><titel>Verbetering van het bestand &lt;strong&gt;taak.pdf&lt;/strong&gt;</titel></details></data></action><action><subsystem>uploadzone</subsystem><command>dojavascript</command><data><javascript>tinymce.execCommand('mceAddEditor', false, {id: 'commentaar'});</javascript></data></action></actions></response></server>`;
assert.strictEqual(V.correctieMap(venster), "r3cXYZ987");
assert.strictEqual(V.correctieMap(venster.replace("<status>ok", "<status>error")), null);
assert.strictEqual(V.correctieMap("<html>aanmelden</html>"), null);

const na = `<server><response><status>ok</status><actions><action><subsystem>uploadzone</subsystem><command>changecorrectionafterupload</command><data><details><lijst>&lt;tr&gt;&lt;td&gt;12 blad.pdf&lt;/td&gt;&lt;/tr&gt;</lijst><aantal>2</aantal></details></data></action></actions></response></server>`;
assert.strictEqual(V.aantalNaUpload(na), 2);
assert.strictEqual(V.aantalNaUpload(na.replace("<aantal>2</aantal>", "")), null);
assert.strictEqual(V.aantalNaUpload(venster), null);

assert.strictEqual(V.opgeslagen("<server><response><status>ok</status><actions><action><subsystem>uploadzone</subsystem><command>filecorrectiondone</command><data></data></action></actions></response></server>"), true);
assert.strictEqual(V.opgeslagen(venster), false);

assert.strictEqual(V.alsHtml("Goed gedaan!\nZie blad 2.\n\n<Groeten>"), "<p>Goed gedaan!<br>Zie blad 2.</p><p>&lt;Groeten&gt;</p>");
assert.strictEqual(V.alsHtml("  "), "");

console.log("verbeteren: alles geslaagd");
