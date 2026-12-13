// Krijtje: "Nieuw in Krijtje", een korte bewegende uitleg, één keer per scherm.
//
// Een functie roept, als ze aan staat en haar scherm getekend heeft,
// KrijtjeNieuw("<sleutel>") op. Zag je de uitleg van die editie nog niet
// (chrome.storage.local "nieuwGezien"), dan verschijnt na een ogenblik een
// venster met de stappen uit uitleg.js. Vragen twee functies op dezelfde
// pagina het (Gesprekken en Berichten schrijven), dan komen ze samen in één
// venster. Sluiten onthoudt dat je die uitleg zag (tot een nieuwe editie).
// "Niet meer tonen" in het venster, of de schakelaar in het menu van Krijtje,
// zet alle uitleg uit (sleutel "nieuw"); het menu kan ook alles opnieuw tonen. Wie minder beweging wil (prefers-reduced-motion),
// krijgt elk prentje als stilstaand eindbeeld.
(() => {
  "use strict";
  if (globalThis.KrijtjeNieuw || window.top !== window) return;
  const U = globalThis.KrijtjeUitleg;
  const GEZIEN = "nieuwGezien";
  let wachtrij = [];
  let klok = null;
  let open = false;

  const lees = () => new Promise((k) => {
    try { chrome.storage.local.get({ [GEZIEN]: {} }, (s) => k(s[GEZIEN] || {})); } catch (_) { k({}); }
  });
  const bewaar = async (sleutels) => {
    const g = await lees();
    for (const s of sleutels) g[s] = U.uitleg[s].editie;
    try { chrome.storage.local.set({ [GEZIEN]: g }); } catch (_) { /* leeg */ }
  };

  globalThis.KrijtjeNieuw = async (sleutel) => {
    if (!U || !U.uitleg[sleutel]) return;
    if (typeof KrijtjeAan === "function" && !(await KrijtjeAan("nieuw"))) return;
    const g = await lees();
    if ((g[sleutel] || 0) >= U.uitleg[sleutel].editie) return;
    if (!wachtrij.includes(sleutel)) wachtrij.push(sleutel);
    clearTimeout(klok);
    klok = setTimeout(toon, 1500);
  };

  // ---------- de speler van één prentje ----------
  function speel(podium, prent) {
    let klokken = [];
    const rustig = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const zet = (e, [x, y]) => { if (x != null) e.style.left = x + "%"; if (y != null) e.style.top = y + "px"; };
    const alle = (sel) => [...podium.querySelectorAll(sel)];
    let muis;

    function doe([, actie, a, b, c], stil) {
      switch (actie) {
        case "muis": if (!stil) zet(muis, [a, b]); break;
        case "klik": {
          if (stil) break;
          const ring = document.createElement("i");
          ring.className = "kn-klikring";
          ring.style.left = muis.style.left; ring.style.top = muis.style.top;
          podium.append(ring);
          setTimeout(() => ring.remove(), 600);
          if (a) alle(a).forEach((e) => { e.classList.add("is-klik"); setTimeout(() => e.classList.remove("is-klik"), 160); });
          break;
        }
        case "aan": alle(a).forEach((e) => e.classList.add("is-aan")); break;
        case "uit": alle(a).forEach((e) => e.classList.remove("is-aan")); break;
        case "+": alle(a).forEach((e) => e.classList.add(b)); break;
        case "-": alle(a).forEach((e) => e.classList.remove(b)); break;
        case "naar": alle(a).forEach((e) => zet(e, b)); break;
        case "tekst": alle(a).forEach((e) => { e.textContent = b; }); break;
        case "typ": {
          const e = podium.querySelector(a);
          if (!e) break;
          if (stil) { e.textContent = b; break; }
          [...b].forEach((teken, i) => klokken.push(setTimeout(() => { e.textContent += teken; }, i * 45)));
          break;
        }
        default: void c;
      }
    }

    function begin() {
      klokken.forEach(clearTimeout);
      klokken = [];
      podium.innerHTML = prent.html;
      for (const i of podium.querySelectorAll("[data-svg]")) i.style.backgroundImage = `url("${location.origin}/smsc/svg/${i.dataset.svg}")`;
      muis = document.createElement("i");
      muis.className = "kn-muis";
      zet(muis, prent.muis || [88, 175]);
      if (rustig) {
        for (const stap of prent.film) doe(stap, true);
        return;
      }
      podium.append(muis);
      for (const stap of prent.film) klokken.push(setTimeout(() => doe(stap), stap[0]));
      const einde = Math.max(...prent.film.map((s) => s[0]), 0) + 2200;
      klokken.push(setTimeout(() => {
        const f = podium.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" });
        f.onfinish = () => { f.cancel(); begin(); };
      }, Math.max(einde, 4800)));
    }
    begin();
    return () => klokken.forEach(clearTimeout);
  }

  // ---------- het venster ----------
  function toon() {
    if (open || !wachtrij.length) return;
    const sleutels = wachtrij.sort((a, b) => U.volgorde.indexOf(a) - U.volgorde.indexOf(b));
    wachtrij = [];
    open = true;
    bewaar(sleutels);
    const stappen = sleutels.flatMap((s) => U.uitleg[s].stappen.map((st) => ({ ...st, titel: U.uitleg[s].titel })));

    const achter = document.createElement("div");
    achter.className = "kn-achter";
    achter.innerHTML = `
      <div class="kn-venster" role="dialog" aria-modal="true" aria-labelledby="kn-titel" tabindex="-1">
        <div class="kn-kop">
          <img class="kn-logo" alt="">
          <div class="kn-kop__tekst"><div class="kn-boventitel">Nieuw in Krijtje</div><h2 id="kn-titel" class="smsc-title--1"></h2></div>
          <button type="button" class="btn btn--close kn-sluit" aria-label="Sluiten" title="Sluiten">×</button>
        </div>
        <div class="kn-podium" aria-hidden="true"></div>
        <div class="kn-tekst" aria-live="polite"><h3 class="smsc-title--3"></h3><p></p></div>
        <div class="kn-stippen"></div>
        <div class="kn-voet">
          <label class="kn-nooit" title="Ook later geen uitleg meer bij nieuwe functies. Terug aan te zetten in het menu van Krijtje."><input type="checkbox"> Niet meer tonen</label>
          <button type="button" class="btn btn--neutral kn-terug">Vorige</button>
          <button type="button" class="btn btn--primary kn-verder">Volgende</button>
        </div>
      </div>`;
    const $ = (s) => achter.querySelector(s);
    const venster = $(".kn-venster");
    try { $(".kn-logo").src = chrome.runtime.getURL("iconen/icoon-48.png"); } catch (_) { $(".kn-logo").remove(); }
    const stippen = stappen.map((st, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "kn-stip";
      b.setAttribute("aria-label", `Stap ${i + 1}: ${st.kop}`);
      b.addEventListener("click", () => ga(i));
      $(".kn-stippen").append(b);
      return b;
    });

    let nu = -1;
    let stop = () => {};
    function ga(i) {
      if (i < 0 || i >= stappen.length || i === nu) return;
      const terug = i < nu;
      nu = i;
      const st = stappen[i];
      stop();
      $("#kn-titel").textContent = st.titel;
      $(".kn-tekst h3").textContent = st.kop;
      $(".kn-tekst p").textContent = st.tekst;
      stippen.forEach((s, j) => s.classList.toggle("is-nu", j === i));
      $(".kn-terug").hidden = i === 0;
      $(".kn-verder").textContent = i === stappen.length - 1 ? "Aan de slag" : "Volgende";
      venster.classList.remove("kn-wissel", "kn-wissel--terug");
      void venster.offsetWidth;
      venster.classList.add("kn-wissel");
      if (terug) venster.classList.add("kn-wissel--terug");
      setTimeout(() => venster.classList.remove("kn-wissel", "kn-wissel--terug"), 450);
      stop = speel($(".kn-podium"), st.prent);
    }

    function sluit() {
      stop();
      // "Niet meer tonen": de schakelaar "Uitleg bij nieuwe functies" in het menu gaat uit.
      if ($(".kn-nooit input").checked) { try { chrome.storage.local.set({ nieuw: false }); } catch (_) { /* leeg */ } }
      document.removeEventListener("keydown", toets, true);
      achter.classList.add("is-weg");
      setTimeout(() => { achter.remove(); open = false; if (wachtrij.length) toon(); }, 220);
    }
    function toets(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); sluit(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); ga(nu + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); ga(nu - 1); }
    }
    $(".kn-sluit").addEventListener("click", sluit);
    $(".kn-terug").addEventListener("click", () => ga(nu - 1));
    $(".kn-verder").addEventListener("click", () => (nu === stappen.length - 1 ? sluit() : ga(nu + 1)));
    achter.addEventListener("mousedown", (e) => { if (e.target === achter) sluit(); });
    document.addEventListener("keydown", toets, true);

    document.body.append(achter);
    ga(0);
    $(".kn-verder").focus();
  }
})();
