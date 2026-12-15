// Krijtje: zet de schakelaar "Skore: gekozen periode onthouden" klaar voor
// periode.js. Dat draait in de pagina zelf (world MAIN) en kan niet aan
// chrome.storage; sessionStorage deelt het met dit venster.
(async () => {
  const aan = await KrijtjeAan("skorePeriode");
  try { sessionStorage.setItem("kr-sk-periode-aan", aan ? "1" : "0"); } catch (_) { /* leeg */ }
  if (aan && document.querySelector("#smscMain")) globalThis.KrijtjeNieuw?.("skorePeriode");
})();
