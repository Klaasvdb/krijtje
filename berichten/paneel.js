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

// Wat er in het kader mag: alleen het opstelvenster van Smartschool, op
// dezelfde school. Het adres komt met een gebeurtenis uit de pagina
// (brug.js), en die kan elk script van de pagina ook sturen; een ander adres
// (javascript:, een andere site) komt er dus niet in. `basis` is location.href.
function kaderAdres(adres, basis) {
  if (!adres) return null;
  let u, b;
  try { u = new URL(String(adres), basis); b = new URL(basis); } catch (_) { return null; }
  if (u.origin !== b.origin) return null;
  if (u.searchParams.get("module") !== "Messages" || u.searchParams.get("file") !== "composeMessage") return null;
  return u.pathname + u.search;
}

const OpstelPaneel = { paneelVak, kaderAdres };
if (typeof module !== "undefined") module.exports = OpstelPaneel;
if (typeof globalThis !== "undefined") globalThis.OpstelPaneel = OpstelPaneel;
