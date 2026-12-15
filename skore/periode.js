// Krijtje: de gekozen periode (of het rapport) blijft staan als je in Skore
// een andere klas opent.
//
// Het puntenboek (iframe gradebook.php) opent elke klas op de periode die de
// server actief noemt: __onInit leest activePeriodE (evaluaties), activePeriodP
// (projecten) en activeReport (rapporten), elk een plaats in de lijst. Tijdens
// de examens is dat nog altijd Dagelijks werk. Wie bovenaan zelf iets kiest,
// laat Skore het onderwerp PERIOD_TAB_SELECTION uitsturen; dat onthouden we, en
// bij het volgende boek vullen we die plaats in voor Skore ze leest. Er gaat
// dus geen enkele aanvraag extra naar Smartschool. Heeft een klas die periode
// niet, dan kiest Skore zelf en blijft je keuze staan voor de klas daarna.
//
// Draait in world MAIN, want het moet aan de objecten van Skore zelf. De keuze
// staat in sessionStorage: ze geldt voor dit tabblad, niet voor volgende week.
(() => {
  const L = globalThis.KrijtjeSkore;
  const SLEUTEL = { periode: "kr-sk-periode", rapport: "kr-sk-periode-rapport" };
  const lees = (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (_) { return null; } };
  const aan = () => { try { return sessionStorage.getItem("kr-sk-periode-aan") === "1"; } catch (_) { return false; } };

  function haakIn(gbc) {
    const boek = gbc.gradebook;

    // page: 0 evaluaties, 1 projecten (dezelfde periodes), 2 rapporten.
    window.dojo.event.topic.subscribe("PERIOD_TAB_SELECTION", {
      kies({ page, model } = {}) {
        const gekozen = ((page === 2 ? gbc.reports : gbc.periods) || [])[parseInt(model && model.tabIdx, 10)];
        if (!gekozen) return;
        try { sessionStorage.setItem(page === 2 ? SLEUTEL.rapport : SLEUTEL.periode, JSON.stringify(L.keuze(gekozen))); } catch (_) { /* leeg */ }
      },
    }, "kies");

    const origineel = boek.__onInit;
    boek.__onInit = function (res) {
      if (res && aan()) {
        const p = L.plaats(res.periods, lees(SLEUTEL.periode));
        if (p >= 0) res.activePeriodE = res.activePeriodP = p;
        const r = L.plaats(res.reports, lees(SLEUTEL.rapport));
        if (r >= 0) res.activeReport = r;
      }
      return origineel.apply(this, arguments);
    };
  }

  // Skore bouwt zijn puntenboek pas na het laden op; wacht er hoogstens een
  // minuut op. Verandert Skore van opbouw, dan gebeurt er gewoon niets.
  let beurten = 0;
  const klok = setInterval(() => {
    const gbc = window.skore && window.skore.gbc;
    if (gbc && gbc.gradebook && typeof gbc.gradebook.__onInit === "function" && window.dojo?.event?.topic) {
      clearInterval(klok);
      haakIn(gbc);
    } else if (++beurten > 600) clearInterval(klok);
  }, 100);
})();
