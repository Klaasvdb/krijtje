// Krijtje: onthoud op welke Smartschool je werkt (bv. https://jouwschool.smartschool.be).
// Het achtergrondproces heeft geen pagina en weet dat anders niet.
try { chrome.storage.local.set({ school: location.origin }); } catch (_) { /* leeg */ }
