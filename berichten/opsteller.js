// Krijtje, Opstellen in het venster: berichten schrijven in de pagina zelf.
//
// Smartschool opent elk bericht dat je schrijft in een pop-up: nieuw bericht,
// beantwoorden, doorsturen, en een concept dat je verder wil schrijven. Een
// concept aanklikken in "In ontwerp" toont het alleen, zonder knoppen. Hier
// komt dat opstelvenster in een paneel in de pagina, naast de mappenkolom:
// het echte opstelvenster van Smartschool, dus met zijn editor (vet, cursief,
// onderlijnd, lijsten, links, tabellen ...), ontvangers, bijlagen en
// Versturen. Bovenaan staan de knoppen die een pop-up niet nodig had:
// Opslaan als concept, Verwijderen en Sluiten (dat eerst opslaat, zoals
// Smartschool bij het sluiten van zijn venster).
//
// Dit deel zet het paneel in de pagina; brug.js (in de pagina zelf) vangt de
// pop-ups op en werkt met het opstelvenster; kader.js draait in het paneel.
(async () => {
  "use strict";
  if (window.top !== window) return;
  const q = new URLSearchParams(location.search);
  if (q.get("module") !== "Messages" || (q.get("file") && q.get("file") !== "index")) return;
  if (!(await KrijtjeAan("opstellen"))) return;
  const { paneelVak, kaderAdres } = globalThis.OpstelPaneel;
  globalThis.KrijtjeNieuw?.("opstellen");

  // Voor brug.js: staat aan.
  document.documentElement.dataset.krijtjeOpsteller = "aan";

  function el(tag, cls, tekst) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (tekst != null) e.textContent = tekst;
    return e;
  }
  function vraag(actie, extra) {
    document.dispatchEvent(new CustomEvent("krijtje:opsteller-vraag", { detail: JSON.stringify({ actie, ...extra }) }));
  }

  let paneel = null;
  let titelEl, statusEl;

  function plaats() {
    if (!paneel) return;
    const m = document.getElementById("folders_parent_td");
    const k = document.getElementById("smscTopContainer");
    const v = paneelVak({
      mappenRechts: m ? m.getBoundingClientRect().right : 0,
      kopOnder: k ? k.getBoundingClientRect().bottom : 0,
      breedte: document.documentElement.clientWidth,
      hoogte: window.innerHeight,
    });
    Object.assign(paneel.style, { left: v.links + "px", top: v.boven + "px", width: v.breedte + "px", height: v.hoogte + "px" });
  }
  window.addEventListener("resize", plaats);

  function knop(tekst, actie, extra) {
    const b = el("button", "ko-knop" + (extra ? " " + extra : ""), tekst);
    b.type = "button";
    b.addEventListener("click", actie);
    return b;
  }

  function bouw() {
    paneel = el("section", "ko-paneel");
    paneel.id = "krijtje-opsteller";
    paneel.setAttribute("aria-label", "Bericht opstellen");
    const kop = el("div", "ko-kop");
    titelEl = el("h2", "ko-titel");
    statusEl = el("span", "ko-status");
    statusEl.setAttribute("role", "status");
    // Smartschool bewaart ook vanzelf, om de tien seconden.
    const opslaan = knop("Opslaan als concept", () => vraag("opslaan"));
    const weg = knop("Verwijderen", () => {
      if (!confirm("Dit concept verwijderen? Het gaat naar de prullenmand.")) return;
      vraag("verwijder");
    }, "ko-knop--weg");
    // Zoals het venster van Smartschool: eerst bewaren als concept.
    const sluit = knop("Sluiten", () => vraag("sluiten"));
    kop.append(titelEl, statusEl, opslaan, weg, sluit);
    paneel.append(kop);
    document.body.append(paneel);
    plaats();
  }

  // Elke keer een vers kader: een opstelvenster dat weggaat, krijgt zo geen
  // kans meer om "wil je de pagina verlaten?" te vragen, en zijn timers
  // stoppen mee.
  function open(ruw, titel, naam, melding) {
    const adres = kaderAdres(ruw, location.href);
    if (!adres) return;
    if (!paneel) bouw();
    paneel.hidden = false;
    titelEl.textContent = String(titel || "Bericht");
    statusEl.textContent = String(melding || "");
    statusEl.classList.remove("ko-status--fout");
    document.getElementById("krijtje-opsteller-kader")?.remove();
    const f = el("iframe", "ko-kader");
    f.id = "krijtje-opsteller-kader";
    f.title = String(titel || "Bericht");
    if (naam) f.name = String(naam);
    f.src = adres;
    paneel.append(f);
    plaats();
    document.documentElement.classList.add("ko-open");
  }

  function dicht(tekst) {
    if (!paneel || paneel.hidden) return;
    document.getElementById("krijtje-opsteller-kader")?.remove();
    paneel.hidden = true;
    document.documentElement.classList.remove("ko-open");
    if (tekst) toast(tekst);
    // De lijst van Smartschool (en Gesprekken) opnieuw: er kan een concept
    // bij of af zijn, of een bericht in Verzonden.
    document.querySelector("#toolbarButtons > div.get")?.click();
    document.dispatchEvent(new CustomEvent("krijtje:opsteller-dicht"));
  }

  let toastTimer = null;
  function toast(tekst) {
    let t = document.getElementById("krijtje-opsteller-toast");
    if (!t) {
      t = el("div", "ko-toast");
      t.id = "krijtje-opsteller-toast";
      t.setAttribute("role", "status");
      document.body.append(t);
    }
    t.textContent = tekst;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
  }

  document.addEventListener("krijtje:opsteller-open", (e) => {
    let d;
    try { d = JSON.parse(e.detail); } catch (_) { return; }
    open(d.adres, d.titel, d.naam, d.melding);
  });
  document.addEventListener("krijtje:opsteller-meld", (e) => {
    let d;
    try { d = JSON.parse(e.detail); } catch (_) { return; }
    if (d.soort === "dicht") { dicht(d.tekst); return; }
    if (!paneel) return;
    statusEl.textContent = d.tekst;
    statusEl.classList.toggle("ko-status--fout", d.soort === "fout");
  });

  // Voor Gesprekken (zelfde wereld van de extensie): open hier in plaats van
  // in een pop-up.
  globalThis.KrijtjeOpsteller = { open: (adres) => { vraag("open", { adres }); return true; } };
})();
