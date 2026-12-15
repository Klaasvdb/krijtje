// De gekozen periode terugvinden in een ander puntenboek (skore/logica.js).
// Vorm van `periods` en `reports` zoals `init` ze gaf op 2026-12-15.
const assert = require("assert");
const { keuze, plaats } = require("../skore/logica.js");

const vierde = [{ id: "566", name: "DW1", open: 1 }, { id: "572", name: "EX1", open: 1 }];
const zesde = [{ id: "564", name: "DW1", open: 1 }, { id: "568", name: "TT1", open: 1 }, { id: "570", name: "EX1", open: 1 }];

const examen = keuze(vierde[1]);
assert.deepStrictEqual(examen, { id: "572", naam: "EX1" });
assert.strictEqual(plaats(vierde, examen), 1, "zelfde model: op id");
assert.strictEqual(plaats(zesde, examen), 2, "ander model: op naam, ook op een andere plaats");
assert.strictEqual(plaats([{ id: "572", name: "Examen" }, { id: "9", name: "EX1" }], examen), 0, "id gaat voor naam");
assert.strictEqual(plaats([{ id: 572, name: "EX1" }], examen), 0, "id als getal");
assert.strictEqual(plaats([zesde[0]], examen), -1, "klas zonder examen");
assert.strictEqual(plaats(vierde, null), -1, "nog niets gekozen");
assert.strictEqual(plaats(1, examen), -1, "geen lijst");
assert.strictEqual(plaats([{ id: "1" }], keuze({ id: "2" })), -1, "zonder naam niet op naam zoeken");
console.log("skore: alles goed");
