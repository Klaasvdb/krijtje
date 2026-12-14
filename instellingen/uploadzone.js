// Krijtje: de schakelaar linksboven in de Uploadzone.
//
// In de Uploadzone zet Krijtje zijn symbolen in Smartschools werkbalk (Alles
// als één PDF, Herinnering, Verbeteren), en Word naar pdf een icoon naast
// elk Word-bestand van een leerling. Deze schakelaar staat linksboven, zoals in elke
// module van Krijtje, zodat je ziet dat Krijtje meedoet, en zet die symbolen
// aan of uit. Hij blijft in beide standen staan. Geladen door samenvoegen,
// herinnering, verbeteren en wordpdf; wie eerst komt, maakt hem.
(async () => {
  "use strict";
  if (window.top !== window) return;
  const hoofd = document.getElementById("smscMain");
  if (!hoofd || !document.getElementById("uploadzone")) return;
  const pdf = await KrijtjeAan("samenvoegen");
  const leerkracht = !!document.querySelector('a[href*="editUploadMap"]');
  const herinnering = leerkracht && (await KrijtjeAan("herinnering"));
  const verbeteren = leerkracht && (await KrijtjeAan("verbeteren"));
  const word = await KrijtjeAan("wordpdf");
  if (!pdf && !herinnering && !verbeteren && !word) return;
  if (document.getElementById("kz-schakel")) return;

  const SLEUTEL = "kz-aan";
  const schakel = document.createElement("div");
  schakel.id = "kz-schakel";
  schakel.title = "Krijtje in de Uploadzone: de symbolen in de werkbalk naast de boom en bij de bestanden"
    + " (" + [pdf && "alles als één pdf", herinnering && "herinnering sturen", verbeteren && "verbeteringen uploaden", word && "Word als pdf"].filter(Boolean).join(", ") + ")";
  schakel.innerHTML = `
    <label class="kz-schakel__label">
      <input type="checkbox" class="kz-schakel__vak" role="switch">
      <span class="kz-schakel__ico" aria-hidden="true"></span>
      <span class="kz-schakel__tekst">Krijtje</span>
      <span class="kz-schakel__baan" aria-hidden="true"><span class="kz-schakel__duim"></span></span>
    </label>`;
  // Een url in de css van een extensie wordt tegen de extensie opgelost; hier tegen Smartschool.
  schakel.querySelector(".kz-schakel__ico").style.backgroundImage =
    `url("${location.origin}/smsc/img/uz_module_icon/uz_module_icon_24x24.png")`;
  const vak = schakel.querySelector("input");

  const zet = (aan) => {
    vak.checked = aan;
    document.documentElement.classList.toggle("kz-uit", !aan);
    try { localStorage.setItem(SLEUTEL, aan ? "1" : "0"); } catch (_) { /* leeg */ }
  };
  vak.addEventListener("change", () => zet(vak.checked));
  let stand = "1";
  try { stand = localStorage.getItem(SLEUTEL) || "1"; } catch (_) { /* leeg */ }
  zet(stand !== "0");
  hoofd.prepend(schakel);
  globalThis.KrijtjeNieuw?.("uploadzone");
})();
