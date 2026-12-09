// node test/documenten.test.cjs
// Verzonnen gegevens; de vormen komen uit de echte beheerpagina en formulieren
// van de module Documenten (2026-12-09).
const assert = require("assert");
const L = require("../documenten/logica.js");

// ---------- plaats ----------
assert.deepEqual(L.plaats("/Documents/Admin/Index/courseID/4242/parentID/101/ssID/77"), { course: "4242", map: "101", ss: "77" });
assert.deepEqual(L.plaats("/Documents/Admin/Index/courseID/4242/ssID/77"), { course: "4242", map: "0", ss: "77" });
assert.equal(L.plaats("/Documents/Index/Index/courseID/4242/ssID/77"), null);

// ---------- rijen van de beheerpagina ----------
const pagina = `
<ul id="list" courseid="4242" parentid="101" ssid="77">
<li itemID="103" id="row_103">
  <div class="smsc_cm_body_row_block admin" style="background-image:url('/smsc/img/mime_folder/mime_folder_32x32.png');" id="divID103">
    <div class="name  smsc_cm_tekst_grey">
      <a class="smsc_cm_link" name="link" docID="103" courseID="4242" href="/Documents/Admin/Index/courseID/4242/parentID/103/ssID/77">Oplossingen &amp; extra</a>
    </div>
    <div class="ico edit" onclick="window.location='/Documents/Map/Index/courseID/4242/docID/103/ssID/77';" title="Wijzig."></div>
    <div class="ico not_visible" id="visibleImg103" onclick="visible('/Documents/Admin/Visible/courseID/4242/docID/103/ssID/77');"></div>
    <div class="until"> - </div>
    <div class="from"> - </div>
  </div>
</li><li itemID="201" id="row_201">
  <div class="smsc_cm_body_row_block admin" style="background-image:url('/smsc/img/mime_pdf/mime_pdf_32x32.png');" id="divID201">
    <div class="name  ">
      <!-- BEGIN realurl --><a target="_blank" class="smsc_cm_link smsc-download__link " index="0" name="link" docID="201" courseID="4242" href="/Documents/Wopi/Index/docID/201/mode/view/courseID/4242/ssID/77" target="_self">Cursus&nbsp;hoofdstuk&nbsp;1&nbsp;<a href="/Documents/Download/Index/htm/0/courseID/4242/docID/201/ssID/77" title="Download"><img src="/smsc/img/arrow_green_download/arrow_green_download_16x16.png"></a></a><!-- END realurl -->
    </div>
    <div class="ico edit" onclick="window.location='/Documents/Upload/Index/courseID/4242/parentID/101/docID/201/ssID/77';"></div>
    <div class="ico visible" id="visibleImg201"></div>
    <div class="until">2027-06-30 23:59</div>
    <div class="from"> - </div>
  </div>
</li><li itemID="206" id="row_206">
  <div class="smsc_cm_body_row_block admin" style="background-image:url('/smsc/img/mime_web_html/mime_web_html_32x32.png');" id="divID206">
    <div class="name  ">
      <!-- BEGIN javascripturl --><a class="smsc_cm_link" name="link" docID="206" courseID="4242" href="#" onclick="window.open('/Documents/Download/Index/htm/1/courseID/4242/docID/206/ssID/77','Document', 'width=500');">applet.html</a><!-- END javascripturl -->
    </div>
    <div class="ico edit" onclick="window.location='/Documents/File/Index/courseID/4242/parentID/101/docID/206/ssID/77';"></div>
  </div>
</li>
</ul>
<script>var actionUrls = JSON.parse('{}');</script>`;
const r = L.rijen(pagina);
assert.equal(r.length, 3);
assert.deepEqual([r[0].id, r[0].naam, r[0].map, r[0].zichtbaar, r[0].mime], ["103", "Oplossingen & extra", true, false, "folder"]);
assert.equal(r[0].bewerk, "/Documents/Map/Index/courseID/4242/docID/103/ssID/77");
// not_visible mag niet als visible gelezen worden, en omgekeerd.
assert.equal(r[1].zichtbaar, true);
assert.deepEqual([r[1].naam, r[1].map, r[1].mime], ["Cursus hoofdstuk 1", false, "pdf"]);
assert.equal(r[1].open, "/Documents/Wopi/Index/docID/201/mode/view/courseID/4242/ssID/77");
assert.equal(r[1].download, "/Documents/Download/Index/htm/0/courseID/4242/docID/201/ssID/77");
assert.equal(r[1].tot, "2027-06-30 23:59");
assert.equal(r[1].van, "");
// Een html-document: geen knop zichtbaarheid (geen rechten), open via window.open.
assert.equal(r[2].zichtbaar, null);
assert.equal(r[2].open, "/Documents/Download/Index/htm/1/courseID/4242/docID/206/ssID/77");
assert.ok(/\/Documents\/File\//.test(r[2].bewerk));
assert.ok(L.isMappagina(pagina));
assert.ok(!L.isMappagina("<p>U hebt geen toegang.</p>"));
assert.deepEqual(L.rijen('<ul id="list"></ul><script>var actionUrls=1</script>'), []);

// ---------- de boom uit de keuzelijst ----------
const formulier = `<select name="parentID"><option value="0" selected>Top</option>
<option value="101" >&raquo;&nbsp;Hoofdstuk 1</option>
<option value="103" >&nbsp;&nbsp;&nbsp;&nbsp;&raquo;&nbsp;Oplossingen</option>
<option value="105" >&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&raquo;&nbsp;Reeks 1</option>
<option value="102" >&raquo;&nbsp;Hoofdstuk 2 &apos;Afgeleiden&apos;</option></select>`;
const b = L.boomUitKeuzelijst(formulier);
assert.equal(b.alle.size, 5);
assert.deepEqual(b.wortel.kinderen.map((k) => k.id), ["101", "102"]);
assert.equal(b.alle.get("105").ouder, "103");
assert.equal(b.alle.get("102").naam, "Hoofdstuk 2 'Afgeleiden'");
assert.deepEqual(L.pad(b, "105").map((k) => k.id), ["0", "101", "103", "105"]);
assert.ok(L.ligtIn(b, "105", "101"));
assert.ok(L.ligtIn(b, "101", "101"));
assert.ok(!L.ligtIn(b, "102", "101"));
assert.equal(L.boomUitKeuzelijst("<p>geen formulier</p>"), null);

// ---------- formulieren zoals jQuery ----------
const knoop = { id: "4242_103", courseid: "4242", parentid: 103, isItem: true, text: "Oplossingen", children: [], classes: ["folder"] };
const p = L.jqParam({ selection: [knoop], id: ["201", "202"], courseid: "4242", ssid: "77", module: "Documents" });
assert.equal(p.get("selection[0][isItem]"), "true");
assert.equal(p.get("selection[0][parentid]"), "103");
assert.equal(p.has("selection[0][children]"), false);
assert.deepEqual(p.getAll("id[]"), ["201", "202"]);
assert.equal(L.jqParam({ module: "Documents", item: { id: "myc", isItem: false } }).get("item[isItem]"), "false");
assert.equal(L.volgordeBody(["3", "1"]).toString(), "row%5B%5D=3&row%5B%5D=1");

// ---------- volgorde ----------
assert.deepEqual(L.herschik(["1", "2", "3", "4"], ["4"], "1"), ["4", "1", "2", "3"]);
assert.deepEqual(L.herschik(["1", "2", "3", "4"], ["1", "2"], null), ["3", "4", "1", "2"]);
assert.deepEqual(L.herschik(["1", "2", "3", "4"], ["1", "3"], "4"), ["2", "1", "3", "4"]);

// ---------- antwoorden ----------
assert.deepEqual(L.zichtAntwoord("1_201"), { zichtbaar: true, id: "201" });
assert.deepEqual(L.zichtAntwoord("0_201\n"), { zichtbaar: false, id: "201" });
assert.equal(L.zichtAntwoord("NA"), null);
assert.deepEqual(L.verplaatsAntwoord('"2;201_202"'), { gelukt: true, ids: ["201", "202"] });
assert.equal(L.verplaatsAntwoord("2;0").gelukt, false);
assert.equal(L.verplaatsAntwoord("NA").gelukt, false);
assert.equal(L.kopieerAntwoord('"1;RELOAD"').gelukt, true);
assert.equal(L.kopieerAntwoord("1;0").gelukt, false);
assert.equal(L.kopieerAntwoord("2;201").gelukt, false);
assert.equal(L.kopieerAntwoord("NA").gelukt, false);
assert.ok(L.verwijderd("201", "201"));
assert.ok(!L.verwijderd("NA", "201"));

// ---------- uploaden ----------
assert.equal(L.weergavenaam("Toets hoofdstuk 1.pdf"), "Toets hoofdstuk 1");
assert.equal(L.weergavenaam("map/sub/data.v2.csv"), "data.v2");
assert.equal(L.weergavenaam(".gitignore"), ".gitignore");
const plan = L.uploadPlan([
  { pad: [], bestand: { name: "los.pdf" } },
  { pad: ["Project", "Data"], bestand: { name: "a.csv" } },
  { pad: ["Project"], bestand: { name: "b.pdf" } },
  { pad: ["Project", "Leeg"], bestand: null },
]);
assert.deepEqual(plan.mappen.map((m) => [m.sleutel, m.ouder, m.naam]),
  [["Project", "", "Project"], ["Project/Data", "Project", "Data"], ["Project/Leeg", "Project", "Leeg"]]);
assert.deepEqual(plan.bestanden.map((x) => [x.map, x.bestand.name]), [["", "los.pdf"], ["Project/Data", "a.csv"], ["Project", "b.pdf"]]);

// Een gesleepte map, met nep-FileSystemEntry's. readEntries geeft de inhoud in
// stukken, en een lege map komt mee.
const bestand = (name) => ({ isFile: true, name, file: (ok) => ok({ name }) });
const map = (name, kinderen) => ({
  isFile: false, name,
  createReader() {
    const stukken = [kinderen.slice(0, 2), kinderen.slice(2), []];
    return { readEntries: (ok) => ok(stukken.shift() || []) };
  },
});
L.itemsUitEntries([
  map("Project", [bestand("a.pdf"), map("Leeg", []), bestand("b.pdf"), map("Data", [bestand("c.csv")])]),
  bestand("los.txt"),
]).then((items) => {
  assert.deepEqual(items.map((i) => [i.pad.join("/"), i.bestand && i.bestand.name]), [
    ["Project", "a.pdf"], ["Project/Leeg", null], ["Project", "b.pdf"], ["Project/Data", "c.csv"], ["", "los.txt"],
  ]);
  console.log("documenten: alle tests geslaagd");
});
