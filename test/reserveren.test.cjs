// node test/reserveren.test.cjs
// Verzonnen gegevens; de vormen komen uit de echte module (2026-12-10).
const assert = require("assert");
const L = require("../reserveren/logica.js");

assert.equal(L.opdracht("savenew", { comments: "a ]]> b" }),
  '<request><command><subsystem>reservation</subsystem><action>savenew</action><params><param name="comments"><![CDATA[a ]]]]><![CDATA[> b]]></param></params></command></request>');

const uur = { hourID: "11", startHour: "08:30:00", endHour: "09:20:00" };
const item = (id) => ({ ssID: "77", itemID: String(id) });
// PHP geeft een leeg woordenboek als lege lijst door: dat mag nergens misgaan.
const d = L.dag({
  editDate: "2027-03-02", date: 1, times: [uur], blockItems: ["77_2_11"], exiItemsOwn: [], exiItemsOwnOther: ["77_3_11", "77_9_11"],
  exiItemsOther: ["77_4_11", "77_6_11", "77_7_11"], capacityItems: { "77_6_11": "8", "77_7_11": "8" }, avcapacity: { "77_6_11": 5, "77_7_11": "0" },
  maxblocks: { "77_1": "2" }, minadvblocks: [], maxadvblocks: { "77_5": { text: "Hoogstens 21 dagen" } }, brokenblocks: { "77_8": { text: "Defect" }, "77_9": { text: "Defect" } },
});
const vroeg = { iso: "2027-03-02", tijd: "08:00:00" }, laat = { iso: "2027-03-02", tijd: "09:20:00" };
const soort = (id, nu = vroeg) => L.toestand(d, item(id), uur, nu).soort;
assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map((i) => soort(i)), ["vrij", "blok", "mijn", "ander", "dicht", "vrij", "ander", "dicht"]);
assert.equal(L.toestand(d, item(6), uur, vroeg).rest, 5);
assert.equal(L.toestand(d, item(5), uur, vroeg).reden, "Hoogstens 21 dagen");
assert.equal(soort(9), "mijn", "een eigen reservering op een defect item kan je nog annuleren");
assert.equal(soort(1, laat), "voorbij");
assert.equal(soort(6, laat), "voorbij");
assert.deepEqual([L.gesloten(d, item(8)), L.gesloten(d, item(1))], ["Defect", ""]);
assert.equal(soort(4, laat), "ander");
assert.equal(soort(1, { iso: "2027-03-01", tijd: "23:00:00" }), "vrij");
assert.equal(L.grens(d, item(1)), 2);
assert.equal(L.grens(d, item(2)), 0);

const cats = [{ ssID: "77", categoryID: "1", name: "Lokalen", items: [item(1), item(2)] }, { ssID: "77", categoryID: "2", name: "Studio's", items: [item(3)] }, { ssID: "77", categoryID: "3", name: "Leeg", items: [] }];
const vorm = (f, aan) => L.indeling(cats, new Set(f), aan).map((c) => `${c.naam}:${c.items.map((i) => i.itemID)}`);
assert.deepEqual(vorm(["77_3", "77_1"], true), ["★ Favorieten:1,3", "Lokalen:2"]);
assert.deepEqual(vorm(["77_3", "77_1"], false), ["Lokalen:1,2", "Studio's:3"]);
assert.deepEqual(vorm(["77_99"], true), ["Lokalen:1,2", "Studio's:3"], "een favoriet die niet meer bestaat");

// Te ver vooruit: vanaf wanneer wel?
const ver = { iso: "2027-03-30", data: { maxadvblocks: { "77_101": { days: "21" }, "77_102": {} }, brokenblocks: [] } };
assert.deepEqual([101, 102, 103].map((i) => L.vanaf(ver, { ssID: "77", itemID: String(i) })), ["2027-03-09", "", ""]);

// Vakanties, nagekeken met de Vlaamse kalenders van 2024 tot 2027.
const vak_ = (s) => s.split(" ").map((x) => L.vakantie(x)).join();
assert.equal(vak_("2026-11-01 2026-11-02 2026-11-08 2026-11-09 2026-11-11 2025-10-26 2025-10-27 2025-11-02 2025-11-03"), ",herfstvakantie,herfstvakantie,,vrije dag,,herfstvakantie,herfstvakantie,");
assert.equal(vak_("2026-12-18 2026-12-21 2026-12-25 2027-01-01 2027-01-03 2027-01-04"), ",kerstvakantie,kerstvakantie,kerstvakantie,kerstvakantie,");
assert.equal(vak_("2027-02-05 2027-02-08 2027-02-14 2027-02-15 2026-02-16 2025-03-03"), ",krokusvakantie,krokusvakantie,,krokusvakantie,krokusvakantie");
assert.equal(vak_("2027-03-26 2027-03-29 2027-04-11 2027-04-12 2026-04-05 2026-04-06 2026-04-19 2025-04-07 2025-04-21 2024-04-01"), ",paasvakantie,paasvakantie,,,paasvakantie,paasvakantie,paasvakantie,vrije dag,paasvakantie");
assert.equal(vak_("2026-05-14 2026-05-15 2026-05-25 2026-05-01 2026-06-30 2026-07-01 2026-09-01"), "vrije dag,vrije dag,vrije dag,vrije dag,,zomervakantie,");

// Verplaatsen: de aaneengesloten uren rond het vak dat je vastpakt.
const uren = ["1", "2", "3", "4", "5"].map((h) => ({ hourID: h, detdesc: `${h}e uur` })), i9 = { ssID: "77", itemID: "9" };
const eigen = new Set(["77_9_1", "77_9_2", "77_9_4", "77_8_3"]);
assert.deepEqual(["1", "2", "3", "4"].map((h) => L.reeks({ uren }, i9, { hourID: h }, eigen)), [[0, 1], [0, 1], [], [3]]);
assert.equal(L.zelfdeUur({ uren }, { hourID: "77", detdesc: "3e uur" }).hourID, "3");
assert.equal(L.zelfdeUur({ uren }, { hourID: "77", detdesc: "9e uur" }), undefined);

// Je lessen uit de Planner.
const les = (soort, van, tot, klas, hele = false) => ({ plannedElementType: `planned-${soort}`, participants: { groups: klas.map((name) => ({ name })) }, period: { dateTimeFrom: `2027-03-02T${van}:00+01:00`, dateTimeTo: `2027-03-02T${tot}:00+01:00`, wholeDay: hele } });
const planner = [les("lessons", "10:25", "11:15", ["4B", "4C"]), les("placeholders", "11:15", "12:05", ["5A"]), les("meetings", "10:25", "11:15", ["X"]), les("lessons", "08:00", "17:00", ["Y"], true)];
assert.deepEqual(L.klassen(planner, "2027-03-02", { startHour: "10:25:00", endHour: "11:15:00" }), ["4B", "4C"]);
assert.deepEqual(L.klassen(planner, "2027-03-02", { startHour: "11:10:00", endHour: "12:00:00" }), ["5A"]);
assert.deepEqual(L.klassen(planner, "2027-03-03", { startHour: "10:25:00", endHour: "11:15:00" }), []);

assert.deepEqual(L.ontvanger(`<span onClick="oReservation.sendMsg('4001','77', this);"></span>`), { userID: "4001", ssID: "77" });
assert.equal(L.ontvanger("<span></span>"), null);
assert.deepEqual(["Lena Peeters", "Jan Pieter DE SMET", "Jill CLAES"].map(L.voornaam), ["Lena", "Jan Pieter", "Jill"]);

// Favorieten van Smartschool: een erbij, een eraf, en eraf uit een hele aangekruiste categorie.
const vak = (id, aan, groep) => ({ id, aan, groep });
const vakjes = [vak("cat_77_1", false, "77_1"), vak("item_77_1", true, "77_1"), vak("item_77_2", false, "77_1")];
assert.equal(L.favorietenlijst(vakjes, "item_77_2", true), "item_77_1|item_77_2|");
assert.equal(L.favorietenlijst(vakjes, "item_77_1", false), "");
assert.equal(L.favorietenlijst([vak("cat_77_1", true, "77_1"), ...vakjes.slice(1)], "item_77_1", false), "item_77_2|");
assert.equal(L.favorietenlijst(vakjes, "item_77_99", true), null);

assert.equal(L.opsomming(["5e uur", "6e uur", "avond"]), "5e uur, 6e uur en avond");
assert.equal(L.naam("Lena Peeters - Voorbeeldschool"), "Lena Peeters");
assert.equal(L.naam("Lena Peeters"), "Lena Peeters");
assert.deepEqual(["Lena PEETERS", "Bram DE SMET", "An-Sofie VAN DEN BERG", ""].map(L.initialen), ["LP", "BDS", "ASV", ""]);
console.log("reserveren: alles goed");
