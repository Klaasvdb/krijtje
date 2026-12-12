// Krijtje, Opstellen in het venster: waar het paneel in de pagina komt. Puur,
// zodat node het kan testen (test/berichten.test.cjs).
//
// Een apart bestand, en niet in logica.js: Chrome laadt een bestand dat in
// twee items van de manifest staat maar één keer per pagina. logica.js hoort
// bij brug.js (in de pagina zelf, world MAIN); dit hoort bij opsteller.js (de
// wereld van de extensie).

// Het paneel staat naast de mappenkolom en onder de balk van Smartschool, tot
// de rand van het venster. Is de mappenkolom er niet (of neemt ze meer dan
// de helft in, op een smal scherm), dan over de hele breedte.
function paneelVak({ mappenRechts, kopOnder, breedte, hoogte }) {
  const links = mappenRechts > 0 && mappenRechts < breedte / 2 ? Math.round(mappenRechts) : 0;
  const boven = Math.max(0, Math.round(kopOnder || 0));
  return { links, boven, breedte: Math.max(0, breedte - links), hoogte: Math.max(0, hoogte - boven) };
}

const OpstelPaneel = { paneelVak };
if (typeof module !== "undefined") module.exports = OpstelPaneel;
if (typeof globalThis !== "undefined") globalThis.OpstelPaneel = OpstelPaneel;
