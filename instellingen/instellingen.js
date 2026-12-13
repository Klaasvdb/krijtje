// Elke schakelaar is een sleutel in chrome.storage.local; standaard staat alles aan.
const vakken = [...document.querySelectorAll("[data-sleutel]")];
const standaard = Object.fromEntries(vakken.map((v) => [v.dataset.sleutel, true]));
chrome.storage.local.get({ ...standaard, school: null }, (s) => {
  for (const v of vakken) v.checked = s[v.dataset.sleutel] !== false;
  if (s.school) document.getElementById("school").textContent = new URL(s.school).host;
});
for (const v of vakken) {
  v.addEventListener("change", () => {
    chrome.storage.local.set({ [v.dataset.sleutel]: v.checked });
    if (v.dataset.sleutel !== "aanwezigheid") document.getElementById("herlaad").hidden = false;
  });
}
// Het actieve tabblad herladen, als dat Smartschool is: dan zie je de wijziging meteen.
document.getElementById("herlaadknop").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.url && /^https:\/\/[^/]+\.smartschool\.be\//.test(tab.url)) chrome.tabs.reload(tab.id);
  window.close();
});
document.getElementById("nu").addEventListener("click", async () => {
  const uit = document.getElementById("uitkomst");
  uit.textContent = "Bezig...";
  const r = await chrome.runtime.sendMessage({ soort: "aanwezigheid-nu" });
  uit.textContent = r && r.gevraagd ? `Melding gestuurd voor ${r.gevraagd}.` : `Geen melding: ${(r && r.stil) || "onbekend"}.`;
});
// De uitleg van "Nieuw in Krijtje" (nieuw/nieuw.js) bij het volgende laden opnieuw tonen.
document.getElementById("opnieuw").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.storage.local.remove("nieuwGezien");
  e.target.textContent = "Komt terug bij het volgende laden";
  document.getElementById("herlaad").hidden = false;
});
