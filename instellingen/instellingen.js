const vak = document.getElementById("aanwezigheid");
chrome.storage.local.get({ aanwezigheid: true, school: null }, (s) => {
  vak.checked = s.aanwezigheid;
  if (s.school) document.getElementById("school").textContent = new URL(s.school).host;
});
vak.addEventListener("change", () => chrome.storage.local.set({ aanwezigheid: vak.checked }));
document.getElementById("nu").addEventListener("click", async () => {
  const uit = document.getElementById("uitkomst");
  uit.textContent = "Bezig...";
  const r = await chrome.runtime.sendMessage({ soort: "aanwezigheid-nu" });
  uit.textContent = r && r.gevraagd ? `Melding gestuurd voor ${r.gevraagd}.` : `Geen melding: ${(r && r.stil) || "onbekend"}.`;
});
