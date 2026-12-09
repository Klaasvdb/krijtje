// Krijtje: staat een functie aan? Elke functie vraagt het hier eerst, en doet
// niets als ze in het menu van de extensie uitgezet is. Standaard staat alles aan.
globalThis.KrijtjeAan = (naam) => new Promise((klaar) => {
  try { chrome.storage.local.get({ [naam]: true }, (s) => klaar(s[naam] !== false)); } catch (_) { klaar(true); }
});
