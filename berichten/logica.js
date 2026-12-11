// Krijtje, Opstellen in het venster: wat zonder pagina te rekenen valt.
//
// Smartschool opent elk opstelvenster (nieuw bericht, beantwoorden, doorsturen,
// een concept verder schrijven) met window.open op
//   ?module=Messages&file=composeMessage&boxType=..&composeType=..&msgID=..
// Hier lezen we zo'n adres, kiezen we een titel, en rekenen we uit waar het
// paneel in de pagina komt. Puur: geen DOM, geen netwerk, zodat node het kan
// testen (test/berichten.test.cjs).

// composeType, zoals in de bundel van Messages (oTriggers.composeMessage).
const SOORTEN = {
  0: "Nieuw bericht",
  1: "Beantwoorden",
  2: "Beantwoorden aan allen",
  3: "Doorsturen",
  5: "Concept",
  6: "Sjabloon",
};

// Is dit het opstelvenster van Smartschool, op dezelfde school? Dan de
// gegevens eruit, anders null. `basis` is location.href van de pagina.
function opstelInfo(url, basis) {
  if (!url) return null;
  let u;
  try { u = new URL(String(url), basis); } catch (_) { return null; }
  const b = new URL(basis);
  if (u.origin !== b.origin) return null;
  const q = u.searchParams;
  if (q.get("module") !== "Messages" || q.get("file") !== "composeMessage") return null;
  const composeType = Number(q.get("composeType") || 0);
  const id = q.get("msgID");
  return {
    adres: u.pathname + u.search,
    composeType,
    boxType: q.get("boxType") || "",
    msgID: /^\d+$/.test(id || "") ? id : null,
    titel: SOORTEN[composeType] || "Bericht",
  };
}

// Het paneel staat naast de mappenkolom en onder de balk van Smartschool, tot
// de rand van het venster. Is de mappenkolom er niet (of neemt ze meer dan
// de helft in, op een smal scherm), dan over de hele breedte.
function paneelVak({ mappenRechts, kopOnder, breedte, hoogte }) {
  const links = mappenRechts > 0 && mappenRechts < breedte / 2 ? Math.round(mappenRechts) : 0;
  const boven = Math.max(0, Math.round(kopOnder || 0));
  return { links, boven, breedte: Math.max(0, breedte - links), hoogte: Math.max(0, hoogte - boven) };
}

// De tekstvak van TinyMCE is gemaakt voor een venster van 775 pixels hoog.
// In het paneel laten we hem tot onderaan lopen, maar nooit kleiner dan hij was.
function editorHoogte({ vensterHoogte, editorBoven, marge = 16, minimum = 250 }) {
  const h = Math.floor(vensterHoogte - editorBoven - marge);
  return h >= minimum ? h : null;
}

// Welk concept weggaat bij Verwijderen: wat Smartschool al bewaarde
// (oDraft.draftID), of het concept dat je opende. Niets bewaard: niets weg te
// halen, dan sluit het paneel gewoon.
function teVerwijderen(draftID, info) {
  if (/^\d+$/.test(String(draftID || "")) && String(draftID) !== "0") return String(draftID);
  if (info && info.composeType === 5 && info.msgID) return info.msgID;
  return null;
}

// De bijlagechecker: noem je een bijlage (in het onderwerp of in wat je zelf
// schreef, niet in het geciteerde bericht eronder) en is er geen, dan vraagt
// Versturen eerst of dat klopt.
const BIJLAGE = /bijlage|bijgevoegd|attachment/i;
function bijlageVergeten({ onderwerp, tekst, aantalBijlagen }) {
  if (aantalBijlagen > 0) return false;
  return BIJLAGE.test(String(onderwerp || "")) || BIJLAGE.test(String(tekst || ""));
}

const OpstelLogica = { SOORTEN, opstelInfo, paneelVak, editorHoogte, teVerwijderen, bijlageVergeten };
if (typeof module !== "undefined") module.exports = OpstelLogica;
if (typeof globalThis !== "undefined") globalThis.OpstelLogica = OpstelLogica;
