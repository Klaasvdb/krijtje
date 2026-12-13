// node test/berichten.test.cjs
// De adressen hebben de vorm van de echte (2026-12-10); de nummers zijn verzonnen.
const assert = require("assert");
const { opstelInfo, editorHoogte, teVerwijderen } = require("../berichten/logica.js");
const { paneelVak, kaderAdres } = require("../berichten/paneel.js");

const basis = "https://school.smartschool.be/?module=Messages&file=index&function=main";

// Een concept verder schrijven (oTriggers.continueDraft): relatief, zonder /.
let i = opstelInfo("?module=Messages&file=composeMessage&boxType=draft&composeType=5&msgID=123", basis);
assert.equal(i.composeType, 5);
assert.equal(i.boxType, "draft");
assert.equal(i.msgID, "123");
assert.equal(i.titel, "Concept");
assert.equal(i.adres, "/?module=Messages&file=composeMessage&boxType=draft&composeType=5&msgID=123");

// Beantwoorden en doorsturen, met / vooraan of volledig.
assert.equal(opstelInfo("/?module=Messages&file=composeMessage&boxType=inbox&composeType=1&msgID=9", basis).titel, "Beantwoorden");
assert.equal(opstelInfo("https://school.smartschool.be/?module=Messages&file=composeMessage&boxType=inbox&composeType=3&msgID=9", basis).titel, "Doorsturen");

// Nieuw bericht: Smartschool zet er msgID=undefined achter.
i = opstelInfo("?module=Messages&file=composeMessage&boxType=inbox&composeType=0&msgID=undefined", basis);
assert.equal(i.titel, "Nieuw bericht");
assert.equal(i.msgID, null);

// Geen opstelvenster: gewoon laten openen.
assert.equal(opstelInfo("?module=Messages&file=readMessage&boxType=inbox&msgID=9&print=1", basis), null);
assert.equal(opstelInfo("/Upload/?dir=abc&mode=1", basis), null);
assert.equal(opstelInfo("https://andere.smartschool.be/?module=Messages&file=composeMessage&composeType=0", basis), null);
assert.equal(opstelInfo("", basis), null);
assert.equal(opstelInfo(undefined, basis), null);

// Het paneel naast de mappenkolom, onder de balk.
assert.deepEqual(paneelVak({ mappenRechts: 270, kopOnder: 48, breedte: 1024, hoogte: 768 }), { links: 270, boven: 48, breedte: 754, hoogte: 720 });
// Geen mappenkolom, of een die het halve scherm vult: over de hele breedte.
assert.equal(paneelVak({ mappenRechts: 0, kopOnder: 48, breedte: 1024, hoogte: 768 }).links, 0);
assert.equal(paneelVak({ mappenRechts: 600, kopOnder: 48, breedte: 1000, hoogte: 768 }).links, 0);

// De editor loopt tot onderaan, maar wordt niet kleiner.
assert.equal(editorHoogte({ vensterHoogte: 720, editorBoven: 356 }), 348);
assert.equal(editorHoogte({ vensterHoogte: 500, editorBoven: 356 }), null);

// Verwijderen: wat Smartschool bewaarde, anders het geopende concept, anders niets.
const concept = { composeType: 5, msgID: "123" };
const antwoord = { composeType: 1, msgID: "9" };
assert.equal(teVerwijderen("456", antwoord), "456");
assert.equal(teVerwijderen(0, concept), "123");
assert.equal(teVerwijderen("0", antwoord), null);
assert.equal(teVerwijderen(undefined, null), null);

console.log("berichten: alles in orde");

// De bijlagechecker.
const { bijlageVergeten } = require("../berichten/logica.js");
assert.equal(bijlageVergeten({ onderwerp: "Toets", tekst: "In bijlage vind je de toets.", aantalBijlagen: 0 }), true);
assert.equal(bijlageVergeten({ onderwerp: "Toets", tekst: "In bijlage vind je de toets.", aantalBijlagen: 1 }), false);
assert.equal(bijlageVergeten({ onderwerp: "Bijlagen voor morgen", tekst: "", aantalBijlagen: 0 }), true);
assert.equal(bijlageVergeten({ onderwerp: "Toets", tekst: "Zie het bijgevoegde bestand.", aantalBijlagen: 0 }), true);
assert.equal(bijlageVergeten({ onderwerp: "Vraag", tekst: "Tot morgen!", aantalBijlagen: 0 }), false);
console.log("bijlagechecker: ok");

// Veiligheid: in het kader komt alleen het opstelvenster van dezelfde school,
// ook als een ander script van de pagina "krijtje:opsteller-open" stuurt.
assert.equal(kaderAdres("?module=Messages&file=composeMessage&boxType=draft&composeType=5&msgID=123", basis),
  "/?module=Messages&file=composeMessage&boxType=draft&composeType=5&msgID=123");
assert.equal(kaderAdres("/?module=Messages&file=composeMessage&composeType=0", basis), "/?module=Messages&file=composeMessage&composeType=0");
assert.equal(kaderAdres("javascript:alert(1)", basis), null);
assert.equal(kaderAdres("data:text/html,<script>alert(1)</script>", basis), null);
assert.equal(kaderAdres("https://kwaad.example/?module=Messages&file=composeMessage", basis), null);
assert.equal(kaderAdres("https://andereschool.smartschool.be/?module=Messages&file=composeMessage", basis), null);
assert.equal(kaderAdres("/?module=Messages&file=index", basis), null);
assert.equal(kaderAdres("/?module=Documents&file=composeMessage", basis), null);
assert.equal(kaderAdres("", basis), null);
assert.equal(kaderAdres(undefined, basis), null);
console.log("kaderadres: ok");
