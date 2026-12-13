// Elke schakelaar is een sleutel in chrome.storage.local; standaard staat alles aan.
const vakken = [...document.querySelectorAll("[data-sleutel]")];
const standaard = Object.fromEntries(vakken.map((v) => [v.dataset.sleutel, true]));
chrome.storage.local.get({ ...standaard, school: null, scholen: [], schoolVast: null }, (s) => {
  for (const v of vakken) v.checked = s[v.dataset.sleutel] !== false;
  const host = (o) => new URL(o).host;
  if (s.school) document.getElementById("school").textContent = s.schoolVast ? host(s.schoolVast) + " (vastgezet)" : host(s.school);
  // Meer dan één school: kies er een voor de aanwezigheidsmelding, of laat
  // Krijtje de school nemen die je het laatst opende.
  const scholen = Array.isArray(s.scholen) ? s.scholen : [];
  if (scholen.length > 1) {
    const vast = document.getElementById("vast");
    vast.append(new Option(`De school die ik het laatst opende (nu ${host(s.school)})`, ""));
    for (const o of scholen) vast.append(new Option(host(o), o));
    vast.value = scholen.includes(s.schoolVast) ? s.schoolVast : "";
    vast.addEventListener("change", () => {
      chrome.storage.local.set({ schoolVast: vast.value || null });
      document.getElementById("school").textContent = vast.value ? host(vast.value) + " (vastgezet)" : host(s.school);
    });
    document.getElementById("vastrij").hidden = false;
  }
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
