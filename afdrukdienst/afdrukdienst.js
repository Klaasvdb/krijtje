// Afdrukcentrum: de + (Nieuwe afdrukopdracht) opent het venster van Krijtje
// op één scherm (venster.js) in plaats van Smartschools drie stappen. De
// schakelaar Krijtje staat linksboven; uit is het gewone venster van
// Smartschool weer daar.
(async () => {
  "use strict";
  if (window.top !== window) return;
  if (!(await KrijtjeAan("afdrukdienst"))) return;
  const V = globalThis.KrijtjeAfdrukVenster;
  if (!V || document.getElementById("kd-schakel")) return;
  globalThis.KrijtjeNieuw?.("afdrukdienst");
  const open = () => V.open();

  const el = (tag, cls, tekst) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  };
  const svg = (pad) => `url("${location.origin}/smsc/svg/${pad}")`;
  const bewaar = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* leeg */ } };
  const lees = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };

  // ---------- de schakelaar linksboven ----------

  const SLEUTEL = "kd-aan";
  let aan = lees(SLEUTEL) !== "0";
  const schakel = el("div");
  schakel.id = "kd-schakel";
  schakel.title = "Krijtje: een nieuwe afdrukopdracht op één scherm (uit: Smartschools eigen venster)";
  schakel.innerHTML = `
    <label class="kd-schakel__label">
      <input type="checkbox" class="kd-schakel__vak" role="switch">
      <span class="kd-schakel__ico" aria-hidden="true"></span>
      <span class="kd-schakel__tekst">Krijtje</span>
      <span class="kd-schakel__baan" aria-hidden="true"><span class="kd-schakel__duim"></span></span>
    </label>`;
  schakel.querySelector(".kd-schakel__ico").style.backgroundImage = svg("printer/printer_24x24.svg");
  const vak = schakel.querySelector("input");
  vak.checked = aan;
  vak.addEventListener("change", () => { aan = vak.checked; bewaar(SLEUTEL, aan ? "1" : "0"); });

  // Het afdrukcentrum is een app die zijn pagina zelf opnieuw tekent; zet de
  // schakelaar terug als hij verdwijnt.
  const plaats = () => {
    const thuis = document.querySelector(".overview__main") || document.querySelector("#smscMain > :not([role=toolbar])");
    if (thuis && schakel.parentElement !== thuis) thuis.prepend(schakel);
  };
  plaats();
  new MutationObserver(plaats).observe(document.body, { childList: true, subtree: true });

  // Een pdf op de pagina loslaten = een nieuwe afdrukopdracht met dat bestand.
  // Is het venster al open, dan neemt dat het bestand zelf aan.
  V.sleepvlak((bestanden) => V.open({ bestanden }), () => aan && !document.querySelector(".kd-venster"));

  // "Nieuwe afdrukopdracht": de + in de zijbalk, en de knop als de lijst leeg is.
  document.addEventListener("click", (e) => {
    if (!aan || !e.target.closest) return;
    const knop = e.target.closest('[data-key="add"] button, button');
    if (!knop || knop.closest(".kd-venster, #kd-schakel")) return;
    const isNieuw = knop.closest('[data-key="add"]') ||
      (knop.closest("#smscMain") && knop.textContent.trim() === "Nieuwe afdrukopdracht");
    if (!isNieuw) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    open();
  }, true);
})();
