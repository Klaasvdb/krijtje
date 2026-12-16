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
assert.strictEqual(A.controleer({ ...goed, voorMij: false }), "Kies voor wie: jezelf, een klas, een groep of een leerling.");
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
  instellingen: voorkeuren[0].printSettings, uploadDir: "upl_abc", levering: morgen, opmerking: "graag geniet",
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
assert.deepStrictEqual(A.opdracht({ instellingen: voorkeuren[1].printSettings, uploadDir: "u", levering: morgen, ik: "77_1_0", voorMij: true, aantalMij: 3, groepen: [] }).persons.recipients,
  [{ type: "user", identifier: "77_1_0", numberOfCopies: 3 }]);
// Alleen een groep.
assert.deepStrictEqual(A.opdracht({ instellingen: voorkeuren[1].printSettings, uploadDir: "u", levering: morgen, ik: "77_1_0", voorMij: false, aantalMij: 3,
  groepen: [{ id: "77_614", naam: "4A", aantal: 20 }] }).persons.recipients,
  [{ type: "group", identifier: "77_614", numberOfCopies: 20 }]);

assert.strictEqual(A.besteldZin({ naam: "toets.pdf", voorMij: true, aantalMij: "1", groepen: [{ naam: "4A", aantal: "20" }] }),
  "21 exemplaren van toets.pdf (1 voor jou, 20 voor 4A).");
assert.strictEqual(A.besteldZin({ naam: "toets.pdf", voorMij: true, aantalMij: 1, groepen: [] }), "1 exemplaar van toets.pdf (1 voor jou).");

// Antwoord op het plaatsen: {printJobs, exceptions}; PHP stuurt een lege dict als [].
assert.deepStrictEqual(A.uitzonderingen({ printJobs: [{}], exceptions: [] }), []);
assert.deepStrictEqual(A.uitzonderingen(null), []);
// De reden in Smartschools eigen woorden, elke reden een keer; een onbekende code zoals ze is.
assert.deepStrictEqual(A.uitzonderingen({ exceptions: { a: { languageCode: "invalid_print_setting_value" }, b: { languageCode: "invalid_print_setting_value" }, c: { languageCode: "iets_nieuws" } } }),
  ["Ongeldige waarde voor een afdrukinstelling.", "Reden van Smartschool: iets_nieuws."]);
assert.ok(A.nietBesteld({ printJobs: [], exceptions: { a: { languageCode: "x" } } }));
assert.ok(!A.nietBesteld({ printJobs: [{}], exceptions: { a: { languageCode: "x" } } }));
assert.ok(!A.nietBesteld({ printJobs: [{}], exceptions: [] }));

// ---------- wat er van een afdrukprofiel meegaat (zoals Smartschools venster, 2026-12-16) ----------
const inst = (id, value, isVisible = true, type = "global") => ({ id, type, name: `%${id}%`, value, information: "", isVisible, isRequired: true });
const mag = (id, value, isVisible = true) => ({ possibleValueId: id + value, id, type: "global", value, isVisible });
const school = {
  instellingen: [inst("color", "black-and-white"), inst("staples", "no"), inst("responsibility", ""), inst("payment", "bill", false), inst("location", "HOOFD", false, "fixed")],
  waarden: [mag("color", "color"), mag("color", "black-and-white"), mag("staples", "yes"), mag("staples", "no"), mag("responsibility", "self"), mag("payment", "bill"), mag("location", "HOOFD")],
};
const profiel = (...s) => ({ name: "Oud", printSettings: s });
const waarden = (r) => Object.fromEntries(r.lijst.map((s) => [s.id, s.value]));
// Verborgen instellingen gaan niet mee, ook al draagt het profiel ze met een waarde.
let pi = A.printInstellingen(profiel(inst("color", "color"), inst("staples", "yes"), inst("responsibility", "self"), inst("payment", "free", false), inst("location", "VROEGER", false, "fixed")), school);
assert.deepStrictEqual(waarden(pi), { color: "color", staples: "yes", responsibility: "self" });
assert.deepStrictEqual(pi.ontbreekt, []);
// Een waarde die niet meer bestaat wordt de standaard; verplicht zonder standaard: zeggen wat ontbreekt.
pi = A.printInstellingen(profiel(inst("color", "color"), inst("staples", "top-left")), school);
assert.deepStrictEqual(waarden(pi), { color: "color", staples: "no" });
assert.deepStrictEqual(pi.ontbreekt, ["wie het afdrukt"]);
assert.match(A.controleer({ ...goed, ontbreekt: pi.ontbreekt, voorkeur: profiel() }), /^Je afdrukprofiel Oud zegt niets over: wie het afdrukt\./);
// De pagina van het afdrukcentrum niet kunnen lezen: de zichtbare van het profiel.
assert.deepStrictEqual(waarden(A.printInstellingen(profiel(inst("color", "color"), inst("payment", "free", false)), null)), { color: "color" });
// De pagina: een json in een js-tekst, met \uXXXX voor elk leesteken.
const js = (o) => JSON.stringify(o).replace(/[^a-zA-Z0-9]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"));
const pagina = `<script>f(JSON.parse('${js({ vars: 1 })}'))</script><script>f(JSON.parse('${js({ vars: { config: { printSettings: school.instellingen, printSettingPossibleValues: school.waarden } } })}'))</script>`;
assert.deepStrictEqual(A.schoolInstellingen(pagina), school);
assert.strictEqual(A.schoolInstellingen("<html></html>"), null);

// ---------- een nieuw profiel ----------
const velden = A.profielVelden(profiel(inst("color", "color")), school);
assert.deepStrictEqual(velden.map((v) => [v.id, v.naam, v.waarde]), [["color", "Kleur", "color"], ["staples", "Nietjes", "no"], ["responsibility", "Verantwoordelijkheid", ""]]);
assert.deepStrictEqual(velden[1].waarden, [{ waarde: "yes", naam: "Ja" }, { waarde: "no", naam: "Nee" }]);
assert.strictEqual(A.controleerProfiel({ naam: " ", keuzes: {}, velden }), "Geef je printinstelling een naam.");
assert.strictEqual(A.controleerProfiel({ naam: "Toets", keuzes: { color: "color", staples: "no" }, velden }), "Maak nog een keuze voor: Verantwoordelijkheid.");
const keuzes = { color: "color", staples: "yes", responsibility: "self" };
assert.strictEqual(A.controleerProfiel({ naam: "Toets", keuzes, velden }), null);
assert.deepStrictEqual(A.nieuwProfiel({ naam: " Toets ", standaard: true, keuzes, velden }, school), { name: "Toets", isDefault: true, printSettings: [
  { id: "color", name: "%color%", type: "global", value: "color" }, { id: "staples", name: "%staples%", type: "global", value: "yes" },
  { id: "responsibility", name: "%responsibility%", type: "global", value: "self" }] });

// ---------- zoeken naar klassen, groepen en leerlingen ----------
const kind = (id, type, name, icon, description = "", extra = {}) => ({ id, type, name, icon, description, selectable: true, addable: true, hasChildren: false, ...extra });
const g = A.gevonden({ users: [], children: [
  kind("77_1_0", "user", "PEETERS Ann", "77_abc"), kind("77_9_0", "user", "Mertens Noor", "77_0a1b-2c"),
  kind("77_30", "group", "LK 4B", "users2", "LK 4B"), kind("77_20", "group", "4B", "briefcase", "Vierde jaar"),
  kind("77_20", "group", "4B", "briefcase"), kind("77_31", "group", "Dicht", "users2", "", { addable: false }), kind("x", "sgrgroup", "Ander", "users2"),
] }, "77_1_0");
assert.deepStrictEqual(g, [
  { id: "77_20", naam: "4B", type: "group", icoon: "briefcase", uitleg: "Vierde jaar" },
  { id: "77_30", naam: "LK 4B", type: "group", icoon: "users2", uitleg: "" },
  { id: "77_9_0", naam: "Mertens Noor", type: "user", icoon: "user1", uitleg: "" },
]);
assert.deepStrictEqual(A.gevonden(null, "77_1_0"), []);
assert.deepStrictEqual(A.opdracht({ instellingen: [], uploadDir: "u", levering: morgen, ik: "77_1_0", voorMij: false,
  groepen: [{ id: "77_9_0", naam: "Mertens Noor", type: "user", aantal: "1" }] }).persons.recipients, [{ type: "user", identifier: "77_9_0", numberOfCopies: 1 }]);

// ---------- de bestandsnaam ----------
assert.strictEqual(A.naamUit('attachment; filename="Remedi\u00c3\u00abring.pdf"'), "Remedi\u00ebring.pdf");  // utf-8 in een kop
assert.strictEqual(A.naamUit('attachment; filename="Remedi\u00ebring.pdf"'), "Remedi\u00ebring.pdf");        // echt latin1
assert.strictEqual(A.naamUit("attachment; filename*=UTF-8''Caf%C3%A9.pdf"), "Caf\u00e9.pdf");
assert.strictEqual(A.naamUit(null), null);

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
