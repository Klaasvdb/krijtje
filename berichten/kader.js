// Krijtje, Opstellen in het venster: draait (world MAIN) bij het begin van elke
// pagina in het kader van het paneel, voor de scripts van Smartschool.
//
// Het opstelvenster denkt dat het een pop-up is. Na versturen roept het
// window.close() (soms al bij document.ready van het antwoord), en het
// praat met window.opener: de lijst verversen, het aantal concepten bijwerken,
// "Je bericht is verstuurd" tonen. Hier wordt sluiten "het paneel dicht", en
// is de opener de pagina eromheen. Buiten het paneel doet dit niets.
(() => {
  "use strict";
  if (window.top === window) return;
  let kader = null;
  try { kader = window.frameElement; } catch (_) { return; }
  if (!kader || kader.id !== "krijtje-opsteller-kader") return;
  const ouder = window.parent;
  window.close = () => {
    ouder.document.dispatchEvent(new CustomEvent("krijtje:opsteller-meld", { detail: JSON.stringify({ soort: "dicht", tekst: "" }) }));
  };
  try { window.opener = ouder; } catch (_) { /* leeg */ }
})();
