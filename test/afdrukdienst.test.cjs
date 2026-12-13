// Afdrukdienst in één scherm: de logica. Vormen gelezen op het echte
// Smartschool (afdrukcentrum en personenkiezer) op 2026-12-11; namen en
// nummers verzonnen.
//   node test/afdrukdienst.test.cjs
const assert = require("assert");
const A = require("../afdrukdienst/logica.js");

// ---------- Mijn groepen (userselect getlisting .../mygroupparent/<school>) ----------
const mygroupparent = {
  children: [
    { id: "77_610", type: "group", name: "Wiskunde 4B", description: "", icon: "star_green", selectable: true, addable: true,
      subselectionallowed: false, schoolIdentifier: "77", communityIdentifier: "0", hasChildren: false, children: [], users: [] },
    { id: "77_612", type: "group", name: "10A", description: "", icon: "star_green", selectable: true, addable: true,
      subselectionallowed: false, schoolIdentifier: "77", communityIdentifier: "0", hasChildren: false, children: [], users: [] },
    { id: "77_614", type: "group", name: "4A", description: "", icon: "star_green", selectable: true, addable: true,
      subselectionallowed: false, schoolIdentifier: "77", communityIdentifier: "0", hasChildren: false, children: [], users: [] },
    { id: "77_614", type: "group", name: "4A", selectable: true, addable: true },   // dubbel
    { id: "77_616", type: "group", name: "Niet kiesbaar", selectable: false, addable: false },
    { id: "77_1_0", type: "user", name: "Iemand" },
  ],
  users: [],
};
assert.deepStrictEqual(A.mijnGroepen(mygroupparent), [
  { id: "77_614", naam: "4A" }, { id: "77_612", naam: "10A" }, { id: "77_610", naam: "Wiskunde 4B" },
]);
assert.deepStrictEqual(A.mijnGroepen(null), []);
assert.deepStrictEqual(A.mijnGroepen({ children: [], users: [] }), []);

// De leden van een groep (.../group/<id>): users is een lijst.
assert.strictEqual(A.aantalLeden({ children: [], users: [{ id: "77_1_0" }, { id: "77_2_0" }] }), 2);
assert.strictEqual(A.aantalLeden({ children: [] }), null);

// ---------- vorige opdrachten (print-jobs/, nieuwste eerst) ----------
const opdrachten = [
  { persons: { includeCopyForMyself: false, extraCopies: [], recipients: [
    { type: "group", numberOfCopies: 6, entity: { identifier: "77_610", id: 610, platformId: 77, name: "Wiskunde 4B", type: "group", icon: "star_green" } },
    { type: "user", numberOfCopies: 1, entity: { id: "77_1_0", name: { startingWithFirstName: "Ann Peeters" } } },
  ] } },
  { persons: { includeCopyForMyself: true, extraCopies: [], recipients: [
    { type: "group", numberOfCopies: 26, entity: { identifier: "77_610", id: 610, platformId: 77, name: "Wiskunde 4B" } },
    { type: "group", numberOfCopies: 11, entity: { identifier: "77_612", id: 612, platformId: 77, name: "10A" } },
  ] } },
];
assert.deepStrictEqual(A.vorigeAantallen(opdrachten), { "77_610": 6, "77_612": 11 });
assert.deepStrictEqual(A.vorigeAantallen(null), {});

// ---------- wie ben ik ----------
assert.strictEqual(A.mijnId('<script>x={"initialScope":{"user":{"id":"77_1_0"}}}</script>'), "77_1_0");
assert.strictEqual(A.mijnId("<html></html>"), null);
// Op andere pagina's, ge-escapet in een data-attribuut (zo in Documenten, 2026-12-11).
assert.strictEqual(A.mijnId('data-x="{\\u0022authenticatedUser\\u0022\\u003A\\u007B\\u0022id\\u0022\\u003A\\u002277_1_0\\u0022,\\u0022naam\\u0022}"'), "77_1_0");
assert.strictEqual(A.school("77_1_0"), "77");
assert.strictEqual(A.school(null), null);

// ---------- voorkeuren (print-presets/) ----------
const zet = (o) => Object.entries(o).map(([id, value]) => ({ id, type: "global", name: `%${id}%`, value, information: "", isVisible: true, isRequired: true }));
const voorkeuren = [
  { id: "a-1", name: "Examen", printSettings: zet({ "paper-format": "A3", booklet: "yes", color: "black-and-white", "double-sided": "yes", staples: "no", perforation: "no", responsibility: "school" }) },
  { id: "b-2", name: "Gewoon", isDefault: true, printSettings: zet({ "paper-format": "A4", booklet: "no", color: "color", "double-sided": "no", staples: "top-left", perforation: "yes", responsibility: "self" }) },
];
assert.strictEqual(A.beginVoorkeur(voorkeuren, null), "b-2");
assert.strictEqual(A.beginVoorkeur(voorkeuren, "a-1"), "a-1");
assert.strictEqual(A.beginVoorkeur(voorkeuren, "weg"), "b-2");
assert.strictEqual(A.beginVoorkeur([{ id: "z" }], null), "z");
assert.strictEqual(A.beginVoorkeur([], null), null);
assert.strictEqual(A.samenvatting(voorkeuren[0]), "A3, zwart-wit, recto-verso, boekje, door de drukkerij");
assert.strictEqual(A.samenvatting(voorkeuren[1]), "A4, kleur, enkelzijdig, nieten, perforeren, zelf afdrukken");

// ---------- leverdatum ----------
assert.strictEqual(A.standaardLevering(new Date(2027, 2, 2, 14, 0)), "2027-03-03T08:00");  // di → wo
assert.strictEqual(A.standaardLevering(new Date(2027, 2, 5, 14, 0)), "2027-03-08T08:00");  // vr → ma
assert.strictEqual(A.standaardLevering(new Date(2027, 2, 6, 9, 0)), "2027-03-08T08:00");   // za → ma
assert.match(A.isoLokaal(new Date(2027, 2, 3, 8, 0)), /^2027-03-03T08:00:00[+-]\d\d:\d\d$/);

// ---------- controleren ----------
const nu = new Date(2027, 2, 2, 14, 0);
const morgen = new Date(2027, 2, 3, 8, 0);
const goed = { voorkeur: voorkeuren[1], voorMij: true, aantalMij: "2", groepen: [], levering: morgen, nu };
assert.strictEqual(A.controleer(goed), null);
// Voor jezelf alleen, zonder groep: dat moet kunnen (bij Smartschool niet).
assert.strictEqual(A.controleer({ ...goed, groepen: [] }), null);
assert.strictEqual(A.controleer({ ...goed, voorMij: false, groepen: [{ id: "77_610", naam: "Wiskunde 4B", aantal: 26 }] }), null);
assert.strictEqual(A.controleer({ ...goed, voorMij: false }), "Kies voor wie: jezelf, een groep of allebei.");
assert.strictEqual(A.controleer({ ...goed, aantalMij: "0" }), "Geef een aantal exemplaren voor jezelf.");
assert.strictEqual(A.controleer({ ...goed, aantalMij: "" }), "Geef een aantal exemplaren voor jezelf.");
assert.strictEqual(A.controleer({ ...goed, aantalMij: "2,5" }), "Geef een aantal exemplaren voor jezelf.");
// Niet voor jezelf: dan maakt het aantal daar niet uit.
assert.strictEqual(A.controleer({ ...goed, voorMij: false, aantalMij: "", groepen: [{ id: "x", naam: "4A", aantal: 3 }] }), null);
assert.strictEqual(A.controleer({ ...goed, groepen: [{ id: "x", naam: "4A", aantal: "" }] }), "Geef een aantal exemplaren voor 4A.");
assert.strictEqual(A.controleer({ ...goed, voorkeur: null }), "Kies een printinstelling.");
assert.strictEqual(A.controleer({ ...goed, levering: new Date("x") }), "Kies een leverdatum.");
assert.strictEqual(A.controleer({ ...goed, levering: new Date(2027, 2, 1, 8, 0) }), "De leverdatum ligt in het verleden.");

// ---------- de opdracht ----------
const body = A.opdracht({
  voorkeur: voorkeuren[0], uploadDir: "upl_abc", levering: morgen, opmerking: "graag geniet",
  ik: "77_1_0", voorMij: true, aantalMij: "1",
  groepen: [{ id: "77_610", naam: "Wiskunde 4B", aantal: "26" }, { id: "77_612", naam: "10A", aantal: 11 }],
});
assert.deepStrictEqual(Object.keys(body), ["printSettings", "comment", "uploadDir", "deliveryDate", "persons"]);
assert.strictEqual(body.printSettings, voorkeuren[0].printSettings);
assert.strictEqual(body.comment, "graag geniet");
assert.strictEqual(body.uploadDir, "upl_abc");
assert.match(body.deliveryDate, /^2027-03-03T08:00:00/);
assert.deepStrictEqual(body.persons, {
  includeCopyForMyself: false,
  recipients: [
    { type: "user", identifier: "77_1_0", numberOfCopies: 1 },
    { type: "group", identifier: "77_610", numberOfCopies: 26 },
    { type: "group", identifier: "77_612", numberOfCopies: 11 },
  ],
  extraCopies: [],
});
// Alleen voor jezelf.
assert.deepStrictEqual(A.opdracht({ voorkeur: voorkeuren[1], uploadDir: "u", levering: morgen, ik: "77_1_0", voorMij: true, aantalMij: 3, groepen: [] }).persons.recipients,
  [{ type: "user", identifier: "77_1_0", numberOfCopies: 3 }]);
// Alleen een groep.
assert.deepStrictEqual(A.opdracht({ voorkeur: voorkeuren[1], uploadDir: "u", levering: morgen, ik: "77_1_0", voorMij: false, aantalMij: 3,
  groepen: [{ id: "77_614", naam: "4A", aantal: 20 }] }).persons.recipients,
  [{ type: "group", identifier: "77_614", numberOfCopies: 20 }]);

assert.strictEqual(A.besteldZin({ naam: "toets.pdf", voorMij: true, aantalMij: "1", groepen: [{ naam: "4A", aantal: "20" }] }),
  "21 exemplaren van toets.pdf (1 voor jou, 20 voor 4A).");
assert.strictEqual(A.besteldZin({ naam: "toets.pdf", voorMij: true, aantalMij: 1, groepen: [] }), "1 exemplaar van toets.pdf (1 voor jou).");

// Antwoord op het plaatsen: {printJobs, exceptions}; PHP stuurt een lege dict als [].
assert.strictEqual(A.uitzonderingen({ printJobs: [{}], exceptions: [] }), 0);
assert.strictEqual(A.uitzonderingen({ printJobs: [], exceptions: { "77_610": { languageCode: "x" } } }), 1);
assert.strictEqual(A.uitzonderingen(null), 0);

// ---------- bestand ----------
assert.ok(A.isPdf("toets.PDF", ""));
assert.ok(A.isPdf("x", "application/pdf"));
assert.ok(!A.isPdf("toets.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
assert.strictEqual(A.grootte(2048), "2 kB");
assert.strictEqual(A.grootte(3 * 1048576), "3,0 MB");

// Na een fout bij Bestellen: staat er een opdracht bij sinds het venster opende?
assert.deepStrictEqual(A.nieuweOpdrachten([{ id: "a" }, { id: 7 }], [{ id: "b" }, { id: "a" }, { id: "7" }]).map((o) => o.id), ["b"]);
assert.deepStrictEqual(A.nieuweOpdrachten([{ id: "a" }], [{ id: "a" }]), []);
assert.deepStrictEqual(A.nieuweOpdrachten(null, [{ id: "a" }]), [], "lijst bij openen onbekend: niets tellen");
assert.deepStrictEqual(A.nieuweOpdrachten([], null), []);

console.log("afdrukdienst: alles in orde");
