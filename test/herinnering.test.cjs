// Herinnering: wie nog niets indiende, en de stappen van Smartschools
// opstelvenster. Vormen gelezen op het echte Smartschool op 2026-12-11
// (de boom van de Uploadzone, Studiegenoten, composeMessage, searchUsers),
// namen en nummers verzonnen.
//   node test/herinnering.test.cjs
const assert = require("assert");
const L = require("../herinnering/logica.js");

// ---------- de boom ----------
assert.deepStrictEqual(L.boomLeerling("user_500-4012-0-77"), { userId: "4012", ss: "77", sleutel: "77:4012" });
assert.strictEqual(L.boomLeerling("group_500-1"), null);
assert.strictEqual(L.boomLeerling("uploadmap_500"), null);

// Met vierkantje: bestanden ingediend (rood = nieuw). Zonder: niets.
assert.strictEqual(L.heeftBestanden("/smsc/img/user_uni_square_blue/user_uni_square_blue_16x16.png"), true);
assert.strictEqual(L.heeftBestanden("/smsc/img/user_uni_square_red/user_uni_square_red_16x16.png"), true);
assert.strictEqual(L.heeftBestanden("/smsc/img/user_uni/user_uni_16x16.png"), false);
assert.strictEqual(L.heeftBestanden("/smsc/img/iets_anders/iets_anders_16x16.png"), null);
assert.strictEqual(L.heeftBestanden(""), null);

// ---------- Studiegenoten ----------
// GET /classmates/api/v1/courses/<ss>/<course>/overview
const overzicht = {
  teachers: [{ avatarUrl: "/x", displayName: "PEETERS Jan", platformId: 77, role: "main", userId: 9 }],
  classTitulars: [{ description: "", id: 1, members: [{ avatarUrl: "/x", displayName: "MERTENS An", platformId: 77, userId: 8 }], name: "4B", platformId: 77, school: "", type: "class", visible: true }],
  studentGroups: [
    { description: "", id: 11, name: "4B", platformId: 77, school: "", type: "class", visible: true, members: [
      { avatarUrl: "/x", displayName: "Adams Noor", platformId: 77, userId: 4001 },
      { avatarUrl: "/x", displayName: "Claes Sam", platformId: 77, userId: 4002 },
      { avatarUrl: "/x", displayName: "Wouters Lotte", platformId: 77, userId: 4003 },
    ] },
    { description: "", id: 12, name: "4C", platformId: 77, school: "", type: "class", visible: true, members: [
      { avatarUrl: "/x", displayName: "Maes Finn", platformId: 77, userId: 4101 },
      { avatarUrl: "/x", displayName: "Baert Kobe", platformId: 77, userId: 4102 },
    ] },
    // Iemand die ook apart toegevoegd is: één keer, bij de eerste klas.
    { description: "", id: 13, name: "", platformId: 77, school: "", type: "individuals", visible: true, members: [
      { avatarUrl: "/x", displayName: "Claes Sam", platformId: 77, userId: 4002 },
      { avatarUrl: "/x", displayName: "Nys Tibo", platformId: 78, userId: 4002 }, // zelfde nummer, andere school
    ] },
  ],
};
const lid = L.leden(overzicht);
assert.deepStrictEqual(lid.map((l) => l.sleutel), ["77:4001", "77:4002", "77:4003", "77:4101", "77:4102", "78:4002"]);
assert.strictEqual(lid.find((l) => l.sleutel === "77:4002").klas, "4B");
assert.strictEqual(lid.find((l) => l.sleutel === "78:4002").klas, "Andere leerlingen");
assert.deepStrictEqual(L.leden({}), []);
assert.deepStrictEqual(L.leden(null), []);

// ---------- wie nog niets indiende ----------
// In 4B diende Adams in; in 4C niemand: 4C staat dan standaard uit (een
// uploadmap kent geen doelgroep).
let k = L.klassen(lid, new Set(["77:4001"]));
assert.deepStrictEqual(k.map((x) => [x.klas, x.leden, x.ingediend, x.ontbreekt.map((l) => l.naam), x.aan]), [
  ["4B", 3, 1, ["Claes Sam", "Wouters Lotte"], true],
  ["4C", 2, 0, ["Baert Kobe", "Maes Finn"], false],
  ["Andere leerlingen", 1, 0, ["Nys Tibo"], false],
]);
// Nog niemand iets ingediend: alle klassen aan.
k = L.klassen(lid, new Set());
assert.deepStrictEqual(k.map((x) => x.aan), [true, true, true]);
// Een klas waar iedereen indiende, staat uit (er is niemand om te herinneren).
k = L.klassen(lid, new Set(["77:4101", "77:4102", "77:4001"]));
assert.deepStrictEqual(k.map((x) => [x.klas, x.ontbreekt.length, x.aan]), [["4B", 2, true], ["4C", 0, false], ["Andere leerlingen", 1, false]]);

// ---------- de tekst ----------
const v = L.voorstel("Taak functies 4B");
assert.strictEqual(v.onderwerp, "Herinnering: Taak functies 4B");
assert.ok(v.tekst.includes('"Taak functies 4B"'));
assert.strictEqual(L.voorstel("").onderwerp, "Herinnering: de uploadmap");
assert.strictEqual(L.alsHtml("Dag,\n\nRegel 1\nregel <2> & 3\n\n\nGroeten"), "<p>Dag,</p><p>Regel 1<br>regel &lt;2&gt; &amp; 3</p><p>Groeten</p>");

// ---------- het opstelvenster ----------
// ?module=Messages&file=composeMessage&boxType=inbox&composeType=0, ingekort.
const opstel = `<form name="form" id="msgForm" method="post" action="" enctype="multipart/form-data">
<input type="hidden" name="encryptedSender" id="msgFormencryptedSender" value="0123456789abcdef0123456789abcdef">
<input type="hidden" name="send" id="msgFormsend" value="refresh">
<input type="hidden" name="origMsgID" id="msgFormorigMsgID" value="0">
<input type="hidden" name="composeAction" id="msgFormcomposeAction" value="0">
<input type="hidden" name="randomDir" id="msgFormrandomDir" value="abc&amp;def">
<input type="hidden" name="uniqueUsc" id="msgFormuniqueUsc" value="usc-123">
<input type="hidden" name="showTab" id="msgFormshowTab" value="tab1Container">
<input type="hidden" name="delFile" id="msgFormdelFile" value="0">
<input type="hidden" id="composeTypeVal" value="0">
<input type="hidden" name="msgFormSelectedTab" value="">
<input type="hidden" name="sendDate" value="">
<input class="searchInputField" autocomplete="off" type="text" name="searchField0" id="searchField0">
<input type="text" name="subject" id="subjectInput" value="">
<textarea name="message"></textarea><input type="hidden" name="bcc" id="msgFormbcc" value="0"></form>`;
const verborgen = L.verborgenVelden(opstel);
assert.strictEqual(verborgen.uniqueUsc, "usc-123");
assert.strictEqual(verborgen.randomDir, "abc&def");
assert.strictEqual(verborgen.send, "refresh");
assert.ok(!("searchField0" in verborgen) && !("subject" in verborgen));

// Een ontvanger toevoegen, zoals oSearchUsers.addUserToSelected het doet.
assert.strictEqual(L.ontvanger({ userId: "4002", ss: "77" }, "usc-123"),
  "id=4002&typeId=users&type=0&parentNodeId=insertSearchFieldContainer_0_0&ssid=77&userlt=0&uniqueUsc=usc-123");

// countUsers
assert.deepStrictEqual(L.telling('{"amountTo":1,"amountCc":0,"amountBcc":0}'), { aan: 1, cc: 0, bcc: 0 });
assert.strictEqual(L.preciesEen(L.telling('{"amountTo":1,"amountCc":0,"amountBcc":0}')), true);
assert.strictEqual(L.preciesEen(L.telling('{"amountTo":2,"amountCc":0,"amountBcc":0}')), false);
assert.strictEqual(L.preciesEen(L.telling('{"amountTo":1,"amountCc":0,"amountBcc":1}')), false);
assert.strictEqual(L.telling("<html>"), null);
assert.strictEqual(L.preciesEen(null), false);

// De velden om te versturen.
const velden = L.verstuurVelden(verborgen, "  Herinnering: x ", "Dag,\n\nKom op!");
assert.strictEqual(velden.send, "send");
assert.strictEqual(velden.uniqueUsc, "usc-123");
assert.strictEqual(velden.subject, "Herinnering: x");
assert.strictEqual(velden.message, "<p>Dag,</p><p>Kom op!</p>");
assert.strictEqual(velden.copyToLVS, "dontCopyToLVS");
assert.strictEqual(velden.composeAction, "0");
// Geen sleutel, of een antwoord in plaats van een nieuw bericht: niet versturen.
assert.throws(() => L.verstuurVelden({ ...verborgen, uniqueUsc: "" }, "a", "b"), /uniqueUsc/);
assert.throws(() => L.verstuurVelden({ ...verborgen, composeAction: "2", origMsgID: "55" }, "a", "b"), /geen nieuw bericht/);

// Na versturen sluit Smartschool het venster; komt het formulier terug, dan niet.
assert.strictEqual(L.verstuurd(opstel), false);
assert.strictEqual(L.verstuurd("<html><script>window.opener.alertMsg('ok');window.close();</script></html>"), true);

console.log("herinnering: alles goed");
