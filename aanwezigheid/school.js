// Krijtje: onthoud op welke Smartschool je werkt (bv. https://jouwschool.smartschool.be).
// Het achtergrondproces heeft geen pagina en weet dat anders niet.
// Werk je in meer dan één school, dan houden we ze allemaal bij (`scholen`), en
// kan je in het menu van Krijtje er een vastzetten (`schoolVast`) voor de melding.
try {
  chrome.storage.local.get({ scholen: [] }, (s) => {
    const scholen = [location.origin, ...(Array.isArray(s.scholen) ? s.scholen : []).filter((x) => x !== location.origin)].slice(0, 5);
    chrome.storage.local.set({ school: location.origin, scholen });
  });
} catch (_) { /* leeg */ }
