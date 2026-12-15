// Krijtje: zoek in een ander puntenboek de periode of het rapport dat je koos.
//
// Skore geeft elke periode en elk rapport een id en een korte naam. Klassen
// van hetzelfde model delen de id's; in een ander model heet hetzelfde examen
// nog altijd "EX1", maar met een andere id. Daarom eerst de id, dan de naam.
(() => {
  const SkoreLogica = {
    // Wat we onthouden van een periode of rapport uit `init`.
    keuze: (x) => ({ id: String(x.id), naam: String(x.name || "") }),
    // De plaats in de lijst van dit boek, of -1 als het boek ze niet heeft.
    plaats(lijst, keuze) {
      if (!Array.isArray(lijst) || !keuze) return -1;
      const i = lijst.findIndex((x) => String(x.id) === keuze.id);
      if (i >= 0 || !keuze.naam) return i;
      return lijst.findIndex((x) => String(x.name || "") === keuze.naam);
    },
  };
  if (typeof module !== "undefined") module.exports = SkoreLogica;
  if (typeof globalThis !== "undefined") globalThis.KrijtjeSkore = SkoreLogica;
})();
