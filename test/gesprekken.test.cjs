// node test/gesprekken.test.cjs
// Verzonnen namen; de vormen komen uit het echte postvak (2026-12-08).
const assert = require("assert");
const { maakDraden, normOnderwerp, deelnemers } = require("../gesprekken/logica.js");

let id = 1;
const m = (box, van, onderwerp, datum) => ({ id: id++, box, van, onderwerp, datum, ongelezen: false, bijlage: false });

assert.equal(normOnderwerp("Re: RE: Antw: Fwd:  Toets  hoofdstuk 3"), "toets hoofdstuk 3");
assert.equal(normOnderwerp("Re[2]: vraag"), "vraag");
assert.deepEqual(deelnemers("Toon EYCKEN"), deelnemers("Eycken Toon"));
assert.deepEqual(deelnemers("An (Anneke) Peeters, Bo Mertens"), ["an peeters", "bo mertens"]);

// 1. Heen en weer met een collega, over Postvak IN en Verzonden heen.
let d = maakDraden([
  m("outbox", "An Peeters", "Lokaal maandag", "2026-12-01 10:00"),
  m("inbox", "An Peeters", "Re: Lokaal maandag", "2026-12-01 11:00"),
  m("outbox", "An Peeters", "Re: Re: Lokaal maandag", "2026-12-01 12:00"),
]);
assert.equal(d.length, 1);
assert.equal(d[0].berichten.length, 3);
assert.equal(d[0].onderwerp, "Lokaal maandag");

// 2. Zelfde titel naar twee ouders, apart verstuurd: twee gesprekken.
d = maakDraden([
  m("outbox", "Mia Claes, moeder van Lars Claes - 5A", "Oudercontact", "2026-12-01 10:00"),
  m("outbox", "Jan Wouters, vader van Eva Wouters - 4B", "Oudercontact", "2026-12-01 10:05"),
  m("inbox", "Mia Claes, moeder van Lars Claes - 5A", "Re: Oudercontact", "2026-12-02 09:00"),
]);
assert.equal(d.length, 2);
assert.equal(d.find((x) => x.berichten.length === 2).berichten[1].box, "inbox");

// 3. Een vraag aan een klas en antwoorden van drie leerlingen: een draad.
d = maakDraden([
  m("outbox", "4B", "Oefeningen goniometrie", "2026-12-01 10:00"),
  m("inbox", "Lien Aerts", "Re: Oefeningen goniometrie", "2026-12-01 18:00"),
  m("inbox", "Tom Smets", "Re: Oefeningen goniometrie", "2026-12-01 19:00"),
  m("inbox", "Sara Janssens", "Re: Oefeningen goniometrie", "2026-12-02 07:00"),
]);
assert.equal(d.length, 1);
assert.equal(d[0].berichten.length, 4);

// 4. "Vraag" van twee verschillende mensen: te algemeen, dus apart.
d = maakDraden([
  m("inbox", "Lien Aerts", "Re: vraag", "2026-12-01 18:00"),
  m("inbox", "Tom Smets", "Re: vraag", "2026-12-01 19:00"),
]);
assert.equal(d.length, 2);

// 5. Hetzelfde onderwerp na maanden stilte: een nieuw gesprek.
d = maakDraden([
  m("inbox", "An Peeters", "Klassenraad", "2026-06-20 10:00"),
  m("inbox", "An Peeters", "Klassenraad", "2026-12-10 10:00"),
]);
assert.equal(d.length, 2);

// 6. Zonder onderwerp wordt niet op onderwerp gedraad.
d = maakDraden([
  m("inbox", "An Peeters", "* Bericht zonder onderwerp *", "2026-12-01 10:00"),
  m("inbox", "An Peeters", "* Bericht zonder onderwerp *", "2026-12-01 11:00"),
]);
assert.equal(d.length, 2);

// 7. Een antwoord in ontwerp hoort bij zijn gesprek (van = de ontvangers,
// zoals inhoud.js ze invult), ook bij een kort onderwerp.
d = maakDraden([
  m("inbox", "Bo Mertens", "Toets", "2026-12-01 10:00"),
  m("inbox", "Lien Claes", "Toets", "2026-12-01 10:30"),
  m("draft", "Bo Mertens", "Re: Toets", "2026-12-02 09:00"),
]);
assert.equal(d.length, 2);
const metConcept = d.find((x) => x.berichten.some((b) => b.box === "draft"));
assert.deepEqual(metConcept.berichten.map((b) => b.van), ["Bo Mertens", "Bo Mertens"]);
assert.equal(metConcept.laatste.box, "draft");

// 8. Een ingepland antwoord (Uitgesteld versturen, map Gepland) hoort bij zijn
// gesprek (van = de ontvangers, zoals inhoud.js ze invult) en telt als
// antwoord. Vorm uit het echte postvak (2026-12-15): de lijst van boxType
// "scheduled" geeft realBox "scheduled", hasreply 0, allowreply 0, een
// onderwerp met Re:, en als `date` het vertrek ("2026-12-16 07:30"), dus
// later dan het bericht waarop het antwoordt.
{
  const { ingepland, laatsteVerstuurd } = require("../gesprekken/logica.js");
  d = maakDraden([
    m("inbox", "Bo Mertens", "Uitstap vrijdag", "2026-12-15 16:00"),
    m("scheduled", "Bo Mertens", "Re: Uitstap vrijdag", "2026-12-16 07:30"),
  ]);
  assert.equal(d.length, 1, "ingepland antwoord in hetzelfde gesprek");
  assert.equal(d[0].laatste.box, "scheduled");
  assert.ok(ingepland(d[0]));
  assert.equal(laatsteVerstuurd(d[0].berichten).box, "inbox");
  // Ook een vertrek over een paar weken (binnen de 45 dagen) blijft erbij.
  d = maakDraden([
    m("inbox", "Bo Mertens", "Uitstap vrijdag", "2026-12-15 16:00"),
    m("scheduled", "Bo Mertens", "Re: Uitstap vrijdag", "2027-01-05 08:00"),
  ]);
  assert.equal(d.length, 1);
  assert.ok(ingepland(d[0]));
  // Zonder ingepland bericht: gewoon te beantwoorden.
  d = maakDraden([m("inbox", "Bo Mertens", "Uitstap vrijdag", "2026-12-15 16:00")]);
  assert.ok(!ingepland(d[0]));
  // Een concept en een ingepland bericht na elkaar: Beantwoorden gaat nog
  // altijd over het laatste echte bericht.
  assert.equal(laatsteVerstuurd([
    m("inbox", "Bo Mertens", "x", "2026-12-15 16:00"),
    m("scheduled", "Bo Mertens", "Re: x", "2026-12-16 07:30"),
    m("draft", "Bo Mertens", "Re: x", "2026-12-15 17:00"),
  ]).box, "inbox");
}

// 9. Een ingepland antwoord houdt zijn gesprek niet bovenaan tot het vertrekt:
// in de lijst telt het nieuwste bericht dat er al is.
{
  const { ingepland, eersteIngepland, lijstDatum } = require("../gesprekken/logica.js");
  d = maakDraden([
    m("inbox", "Bo Mertens", "Uitstap vrijdag", "2026-12-10 16:00"),
    m("scheduled", "Bo Mertens", "Re: Uitstap vrijdag", "2027-01-05 08:00"),
    m("inbox", "Cis Claes", "Lokaal dinsdag", "2026-12-14 09:00"),
  ]);
  assert.deepEqual(d.map((x) => x.onderwerp), ["Lokaal dinsdag", "Uitstap vrijdag"]);
  assert.equal(lijstDatum(d[1]), "2026-12-10 16:00");
  assert.equal(eersteIngepland(d[1]).datum, "2027-01-05 08:00");
  assert.equal(eersteIngepland(d[0]), null);
  // Alleen een ingepland bericht: dan zijn eigen datum.
  d = maakDraden([m("scheduled", "Bo Mertens", "Uitnodiging feest", "2027-01-05 08:00")]);
  assert.equal(lijstDatum(d[0]), "2027-01-05 08:00");
  // Verder weg ingepland dan een gesprek stil mag vallen: nog altijd dit gesprek.
  d = maakDraden([
    m("inbox", "Bo Mertens", "Uitstap vrijdag", "2026-12-10 16:00"),
    m("scheduled", "Bo Mertens", "Re: Uitstap vrijdag", "2027-03-15 08:00"),
  ]);
  assert.equal(d.length, 1);
  assert.ok(ingepland(d[0]));
}

// Nieuwste draad eerst.
d = maakDraden([
  m("inbox", "A B", "oud onderwerp", "2026-11-01 10:00"),
  m("inbox", "C D", "nieuw onderwerp", "2026-12-01 10:00"),
]);
assert.equal(d[0].onderwerp, "nieuw onderwerp");

console.log("gesprekken: alle tests geslaagd");

// ---------- datumkoppen en jouw rol ----------
{
  const { datumGroep, rolVan, bevatVraag, naamSleutel } = require("../gesprekken/logica.js");
  const nu = new Date(2026, 11, 9, 14, 0); // woensdag 9 december 2026
  const g = (d) => datumGroep(d, nu).naam;
  assert.equal(g("2026-12-09 08:00"), "Vandaag");
  assert.equal(g("2026-12-08 23:59"), "Gisteren");
  assert.equal(g("2026-12-07 10:00"), "Eerder deze week");      // maandag
  assert.equal(g("2026-12-06 10:00"), "Vorige week");           // zondag
  assert.equal(g("2026-11-30 10:00"), "Vorige week");           // maandag ervoor
  assert.equal(g("2026-12-01 10:00"), "Vorige week");
  assert.equal(g("2026-11-29 10:00"), "November");
  assert.equal(datumGroep("2026-12-02 10:00", new Date(2026, 11, 20)).naam, "Eerder deze maand");
  assert.equal(g("2025-11-03 10:00"), "November 2025");
  assert.equal(naamSleutel("Toon EYCKEN"), naamSleutel("Eycken Toon"));
  assert.deepEqual(rolVan("An Peeters", ["PEETERS An", "Bo Mertens"], []), { rol: "aan", anderen: 1 });
  assert.deepEqual(rolVan("An Peeters", ["Bo Mertens"], ["An PEETERS"]), { rol: "cc", anderen: 1 });
  assert.deepEqual(rolVan("An Peeters", ["Bo Mertens"], [], 30), { rol: "groep", anderen: 31 });
  assert.ok(bevatVraag("Dag An, kan je morgen het lokaal openen?"));
  assert.ok(bevatVraag("Wanneer is de toets van 4B"));
  assert.ok(!bevatVraag("Bedankt voor je bericht.\nOp 3 dec. schreef Bo: kan dat?"));
  console.log("datumkoppen en rol: alle tests geslaagd");
}
