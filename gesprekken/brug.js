// Krijtje: een klein stuk dat in de pagina zelf draait (world MAIN), voor de
// twee acties die een venster van Smartschool openen: Opslaan in Mijn
// documenten en Toevoegen aan het LVS. De gespreksweergave (inhoud.js) vraagt
// het met een gebeurtenis "krijtje:brug" en een JSON-tekst {actie, ids}.
//
// Mijn documenten leest welke berichten geselecteerd zijn uit de selectie van
// Smartschool; die zetten we daarom eerst op de gevraagde berichten.
(() => {
  "use strict";
  if (window.top !== window || !/module=Messages/.test(location.search)) return;
  document.addEventListener("krijtje:brug", (e) => {
    let d;
    try { d = JSON.parse(e.detail); } catch (_) { return; }
    const ids = (d.ids || []).map(String).filter((x) => /^\d+$/.test(x));
    if (!ids.length) return;
    try {
      if (d.actie === "lvs") {
        if (!window.SMSC || !window.SMSC.LVS) throw new Error("het LVS is hier niet beschikbaar");
        window.SMSC.LVS.addToFileCheck(ids[0]);
      } else if (d.actie === "mydoc") {
        if (!window.oTriggers || typeof window.SelectedItem !== "function") throw new Error("Mijn documenten is hier niet beschikbaar");
        window.selectedItems = ids.map((id) => new window.SelectedItem(id));
        window.oTriggers.moveMessagesToMyDocInit();
      }
    } catch (err) {
      document.dispatchEvent(new CustomEvent("krijtje:brug-fout", { detail: String(err && err.message || err) }));
    }
  });
})();
