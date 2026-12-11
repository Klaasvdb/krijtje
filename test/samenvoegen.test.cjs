// Samenvoegen: de antwoorden van Smartschool lezen, bestanden herkennen en
// pdf's samenvoegen. Vormen gelezen op het echte Smartschool op 2026-12-11,
// namen en nummers verzonnen.
//   node test/samenvoegen.test.cjs
const assert = require("assert");
const S = require("../samenvoegen/logica.js");
const PDFLib = require("../samenvoegen/pdf-lib.min.js");

// ---------- waar zijn we ----------
assert.deepStrictEqual(S.plaats("/Documents/Index/Index/courseID/4242/parentID/101/ssID/77"),
  { beheer: false, course: "4242", map: "101", ss: "77" });
assert.deepStrictEqual(S.plaats("/Documents/Admin/Index/courseID/4242/ssID/77"),
  { beheer: true, course: "4242", map: "0", ss: "77" });
assert.strictEqual(S.plaats("/Documents/Upload/Index/courseID/4242/parentID/0/ssID/77"), null);

// ---------- Documenten, gewone weergave ----------
const gewoon = `<div class="smsc_cm_breadcrumb "><div class="breadcrumb_url"><a href="/x">Documenten</a></div></div>
<div class="smsc_cm_body">
	<div id="docID_201" class="smsc_cm_body_row  first">
	<div class="smsc_cm_body_row_block" style="background-image:url('/smsc/img/mime_pdf/mime_pdf_32x32.png');">
		<div class="name">
			<!-- BEGIN realurl --><a target="_blank" href="/Documents/Wopi/Index/docID/201/courseID/4242/mode/view/ssID/77" title="Cursus &amp; meer" index="0" class="smsc_cm_link smsc-download__link ">Cursus &amp; meer&nbsp;<a href="/Documents/Download/Index/htm/0/courseID/4242/docID/201/ssID/77" title="Download" class="js-download-link" download></a></a><!-- END realurl -->
		</div>
		<!-- BEGIN quick_edit --><div class="smsc_quick_edit" onclick="window.location='/Documents/Upload/Index/courseID/4242/parentID/0/docID/201/ssID/77';">Snel wijzigen</div>
	</div>
	<div class="smsc_cm_body_row_block_mime">PDF-bestand - 64.54 KiB - 2025-12-01 11:45</div>
</div><div class="smsc_cm_body_row ">
	<div class="smsc_cm_body_row_block" style="background-image:url('/smsc/img/mime_folder/mime_folder_32x32.png');">
		<div class="name"><a href="/Documents/Index/Index/courseID/4242/parentID/103/ssID/77" title="Oplossingen" class="smsc_cm_link">Oplossingen</a></div>
	</div>
</div><div class="smsc_cm_body_row  last">
	<div class="smsc_cm_body_row_block"><div class="name"><a href="#" onclick="window.open('/Documents/x/docID/206')" title="Applet" class="smsc_cm_link">Applet</a></div></div>
</div></div>`;
assert.ok(S.isGewonePagina(gewoon));
assert.ok(!S.isGewonePagina("<p>U hebt geen toegang.</p>"));
assert.deepStrictEqual(S.gewoneRijen(gewoon), [
  { id: "201", naam: "Cursus & meer", map: false, download: "/Documents/Download/Index/htm/0/courseID/4242/docID/201/ssID/77" },
  { id: "103", naam: "Oplossingen", map: true, download: "" },
  { id: "206", naam: "Applet", map: false, download: "" }, // geen bestand, maar wel zichtbaar
]);

// ---------- Uploadzone ----------
const k = S.knopen('[{"attributes":{"id":"user_500-1-0-77","rel":"user","clickurl":"eyJ9=","class":""},"state":"","data":{"title":"PEETERS Jan","icon":"\\/x.png"},"hasChildren":false}]');
assert.deepStrictEqual(k, [{ id: "user_500-1-0-77", soort: "user", klik: "eyJ9=", naam: "PEETERS Jan", icoon: "/x.png", kinderen: [], meer: false }]);
assert.strictEqual(S.knopen("<html>aanmelden</html>"), null);
assert.deepStrictEqual(S.knopen("[]"), []);

const cmd = S.paginaCommando("eyJtb2R1bGUi/+=", "user_500-1-0-77");
assert.ok(cmd.includes("<subsystem>page</subsystem><action>eyJtb2R1bGUi/+=</action>"));
assert.ok(cmd.includes('<param name="nodeID"><![CDATA[user_500-1-0-77]]></param>'));
assert.throws(() => S.paginaCommando("<x>", "a"));

const leerling = (n, rijen) => `<input type='hidden'' name='formval_mapID' id='formval_mapID' value='500'>
<div class="fileinfo">Bestanden van&nbsp;PEETERS Jan</div>
<div class="fileinfogrey">Aantal ingediende bestanden:&nbsp;${n}</div>
<div class="fileinfowhite">Aantal verbeterde bestanden:&nbsp;7</div>
<div class="fileinfocorrection">Ingediende bestanden</div>${rijen}`;
const blok = (id, naam) => `<div class='fileimg'><img src='/smsc/img/mime_pdf/mime_pdf_24x24.png'></div>
<div class='correctioninfo ' id="correctioninfo_${id}"><div><div style="float:left">
<span><a target='_blank' href='/?module=Uploadzone&file=wopi&fileID=${id}&ssID=77&hash=aa%3D'>${naam}</a>&nbsp;<a href="/?module=Uploadzone&file=download&function=downloaduploadfile&courseID=4242&mapID=500&fileID=${id}&ssID=77&hash=bb%3D" title="Download"><img src="/x.png"></a></span><br>
<span class="uploaddetail">Jan PEETERS op 2026-12-04 om 10:52</span></div></div>
<a href="/?module=Uploadzone&file=download&function=downloadcorrectfile&fileID=9${id}">verbeterd</a></div>`;
const xml = `<?xml version="1.0"?><server><response><status>ok</status><actions><action><data><details><loadpage>${
  leerling(2, blok(11, "taak 1.pdf") + blok(12, "foto &amp; meer.jpg")).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;")
}</loadpage></details></data></action></actions></response></server>`;
const ing = S.ingediend(S.laadpagina(xml));
assert.strictEqual(ing.aantal, 2);
assert.deepStrictEqual(ing.werken, [
  { id: "11", naam: "taak 1.pdf", url: "/?module=Uploadzone&file=download&function=downloaduploadfile&courseID=4242&mapID=500&fileID=11&ssID=77&hash=bb%3D" },
  { id: "12", naam: "foto & meer.jpg", url: "/?module=Uploadzone&file=download&function=downloaduploadfile&courseID=4242&mapID=500&fileID=12&ssID=77&hash=bb%3D" },
]);
assert.deepStrictEqual(S.ingediend(leerling(0, "")), { aantal: 0, werken: [] });
assert.strictEqual(S.ingediend("<p>iets anders</p>").aantal, null);
assert.strictEqual(S.laadpagina("<server><status>fout</status></server>"), null);

// ---------- herkennen ----------
const b = (...x) => Uint8Array.from(x.flatMap((v) => (typeof v === "string" ? [...v].map((c) => c.charCodeAt(0)) : [v])));
assert.strictEqual(S.soort(b("%PDF-1.5")), "pdf");
assert.strictEqual(S.soort(b("rommel\n%PDF-1.4")), "pdf");
assert.strictEqual(S.soort(b(0xff, 0xd8, 0xff, 0xe1)), "jpeg");
assert.strictEqual(S.soort(b(0x89, "PNG")), "png");
assert.strictEqual(S.soort(b(0, 0, 0, 24, "ftypheic")), "heic");
assert.strictEqual(S.soort(b("RIFF", 0, 0, 0, 0, "WEBP")), "webp");
assert.strictEqual(S.soort(b("PK", 3, 4)), "ander");
assert.strictEqual(S.soort(b()), "ander");
assert.strictEqual(S.redenNiet("ander", "taak.DOCX"), "Word-document, geen pdf");
assert.strictEqual(S.redenNiet("ander", "taak"), "onbekende soort bestand");

assert.strictEqual(S.naamUit('attachment; filename="taak 1.pdf"'), "taak 1.pdf");
assert.strictEqual(S.naamUit("attachment; filename*=UTF-8''taak%20%C3%A9.pdf"), "taak é.pdf");
assert.strictEqual(S.naamUit('attachment; filename="Ã©Ã©n.pdf"'), "één.pdf"); // utf-8, als latin1 gelezen
assert.strictEqual(S.naamUit(null), "");
assert.strictEqual(S.veiligeNaam('Toets 1: "functies" / deel 2.'), "Toets 1 functies deel 2");
assert.strictEqual(S.veiligeNaam("..."), "document");

// ---------- volgorde en bladen ----------
const w = [{ groep: "PEETERS Jan", naam: "b 10" }, { groep: "JANSSENS An", naam: "z" }, { groep: "PEETERS Jan", naam: "b 2" }];
assert.deepStrictEqual(S.sorteer(w, "naam").map((x) => x.naam), ["z", "b 2", "b 10"]);
assert.deepStrictEqual(S.sorteer(w, "map"), w);
assert.deepStrictEqual(S.blancoNa([1, 2, 3, 1], true), [true, false, true, false]);
assert.deepStrictEqual(S.blancoNa([1, 1], false), [false, false]);
assert.strictEqual(S.totaal([1, 2, 3, 1], true), 9);
// Twee foto's van dezelfde leerling lopen door, de volgende leerling niet.
assert.deepStrictEqual(S.blancoNa([1, 1, 1, 2, 1], true, ["a", "a", "b", "b", "c"]), [false, false, false, true, false]);
assert.strictEqual(S.totaal([1, 2, 3, 1], false), 7);

// ---------- pdf's ----------
async function pdf(n, veld) {
  const d = await PDFLib.PDFDocument.create();
  for (let i = 0; i < n; i++) d.addPage([300 + i, 400]);
  if (veld) {
    const f = d.getForm().createTextField("antwoord");
    f.setText("42");
    f.addToPage(d.getPage(0), { x: 10, y: 10, width: 100, height: 20 });
  }
  return d.save();
}

(async () => {
  const een = await pdf(1), drie = await pdf(3), vorm = await pdf(1, true);
  assert.deepStrictEqual(await S.bekijkPdf(PDFLib, een), { paginas: 1, waarschuwing: "" });
  await assert.rejects(S.bekijkPdf(PDFLib, b("%PDF-1.5\nonzin")), /kapotte pdf/);
  await assert.rejects(S.bekijkPdf(PDFLib, drie.slice(0, drie.length / 3)), /kapotte pdf/);

  const deel = (naam, bytes, paginas) => ({ naam, soort: "pdf", paginas, bytes: async () => bytes });
  const stappen = [];
  const uit = await PDFLib.PDFDocument.load(await S.voegSamen(PDFLib,
    [deel("a", een, 1), deel("b", drie, 3), deel("c", vorm, 1)],
    { nieuwBlad: true, titel: "Toets", voortgang: async (i) => { stappen.push(i); } }));
  assert.deepStrictEqual(stappen, [0, 1, 2]);
  // a, blanco, b b b, blanco, c: en een blanco is even groot als het blad ervoor.
  assert.deepStrictEqual(uit.getPages().map((p) => p.getWidth()), [300, 300, 300, 301, 302, 302, 300]);
  assert.strictEqual(uit.getTitle(), "Toets");
  // Het ingevulde veld is platgeslagen: geen annotatie meer, wel inhoud.
  assert.ok(!uit.getPage(6).node.Annots() || uit.getPage(6).node.Annots().size() === 0);

  // Een werk dat onderweg faalt, houdt alles tegen, met naam.
  await assert.rejects(S.voegSamen(PDFLib, [deel("a", een, 1), deel("PEETERS Jan: taak", b("%PDF-x"), 1)]), /PEETERS Jan: taak/);
  await assert.rejects(S.voegSamen(PDFLib, [deel("a", drie, 2)]), /aantal bladzijden/);

  console.log("samenvoegen: alles geslaagd");
})().catch((e) => { console.error(e); process.exit(1); });
