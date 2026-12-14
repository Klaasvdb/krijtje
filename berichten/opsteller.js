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
// Vanuit Gesprekken (Beantwoorden, Beantwoord allen, Doorsturen, Verder
// schrijven) staat het opstelvenster in het gesprek zelf, onder de knoppen van
// het bericht: "ingebed". Gesprekken zet daar een plaatshouder; het paneel
// blijft in <body> en ligt precies op die plaatshouder, en schuift mee als je
// scrolt. Een kader verhuizen in de pagina laadt het opnieuw (en dan is wat
// je schreef weg); zo blijft het staan, ook als Gesprekken het gesprek
// opnieuw tekent. Verdwijnt de plaatshouder (je koos een ander gesprek), dan
// wordt het bericht als concept bewaard en gaat het paneel dicht.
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
  let plek = null; // de plaatshouder in Gesprekken, als het paneel ingebed is
  let volgendePlek = null; // gevraagd door Gesprekken, voor het volgende open
  let verlaten = false;

  const ingebedHoogte = () => Math.round(Math.max(480, Math.min(760, window.innerHeight * 0.8)));

  // Ingebed: het paneel op de plaatshouder leggen, en afknippen tot het
  // zichtbare deel van het leesvenster (dat scrolt).
  function plaatsIngebed() {
    if (!plek.isConnected) {
      // Ander gesprek gekozen: bewaren als concept en dicht.
      if (!verlaten) { verlaten = true; paneel.style.visibility = "hidden"; vraag("sluiten"); }
      return;
    }
    const r = plek.getBoundingClientRect();
    const rol = plek.closest(".sd-leeskol") || document.documentElement;
    const c = rol.getBoundingClientRect();
    const boven = Math.max(c.top, 0), onder = Math.min(c.bottom, window.innerHeight);
    if (!r.width || !r.height || r.bottom <= boven || r.top >= onder) { paneel.style.visibility = "hidden"; return; }
    paneel.style.visibility = "";
    Object.assign(paneel.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    const knipBoven = Math.max(0, boven - r.top), knipOnder = Math.max(0, r.bottom - onder);
    paneel.style.clipPath = knipBoven || knipOnder ? `inset(${knipBoven}px 0 ${knipOnder}px 0)` : "";
  }
  function volg() {
    if (!paneel || paneel.hidden || !plek) return;
    plaatsIngebed();
    requestAnimationFrame(volg);
  }

  function plaats() {
    if (!paneel) return;
    if (plek) { plaatsIngebed(); return; }
    paneel.style.clipPath = "";
    paneel.style.visibility = "";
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
  function open(ruw, titel, naam, melding, ingebed) {
    const adres = kaderAdres(ruw, location.href);
    if (!adres) return;
    if (!paneel) bouw();
    const nieuw = ingebed && volgendePlek && volgendePlek.isConnected ? volgendePlek : null;
    volgendePlek = null;
    if (plek && plek !== nieuw) plek.style.height = "";
    plek = nieuw;
    verlaten = false;
    paneel.classList.toggle("ko-paneel--ingebed", !!plek);
    if (plek) {
      plek.style.height = ingebedHoogte() + "px";
      // In beeld brengen, met de knoppen van het bericht er nog net boven.
      requestAnimationFrame(() => plek.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    }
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
    if (plek) requestAnimationFrame(volg);
  }

  function dicht(tekst) {
    if (!paneel || paneel.hidden) return;
    document.getElementById("krijtje-opsteller-kader")?.remove();
    paneel.hidden = true;
    if (plek) { plek.style.height = ""; plek = null; }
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
    open(d.adres, d.titel, d.naam, d.melding, d.ingebed === true);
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
  // in een pop-up; met een plaatshouder in het gesprek zelf.
  globalThis.KrijtjeOpsteller = {
    open: (adres, opties) => {
      volgendePlek = (opties && opties.plek) || null;
      vraag("open", { adres, ingebed: !!volgendePlek });
      return true;
    },
  };
})();
