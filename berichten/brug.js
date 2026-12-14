// Krijtje, Opstellen in het venster: het stuk dat in de pagina zelf draait
// (world MAIN), want het moet aan de JavaScript van Smartschool kunnen.
//
// - window.open van het berichtenpostvak: een opstelvenster (nieuw bericht,
//   beantwoorden, doorsturen, een concept) gaat niet meer in een pop-up, maar
//   in het paneel dat opsteller.js in de pagina zet. Alles wat Smartschool
//   opent, loopt hierlangs: de werkbalk, het rechtsklikmenu, dubbelklikken.
// - Een concept aanklikken in "In ontwerp" (oTriggers.showMessageRow) opent het
//   meteen om verder te schrijven, in plaats van alleen-lezen.
// - De knoppen van het paneel (Opslaan als concept, Sluiten, Verwijderen)
//   werken met oDraft van het opstelvenster zelf: dezelfde aanroepen als
//   Smartschool bij automatisch opslaan en bij het sluiten van zijn venster.
//
// opsteller.js vraagt met "krijtje:opsteller-vraag" (JSON {actie, adres});
// hier antwoorden we met "krijtje:opsteller-open" en "krijtje:opsteller-meld".
// Staat de functie uit (geen data-krijtje-opsteller op <html>), dan gaat
// alles zoals vroeger.
(() => {
  "use strict";
  if (window.top !== window) return;
  const q = new URLSearchParams(location.search);
  if (q.get("module") !== "Messages" || (q.get("file") && q.get("file") !== "index")) return;
  if (!globalThis.OpstelLogica) return;
  const { opstelInfo, editorHoogte, teVerwijderen, bijlageVergeten } = globalThis.OpstelLogica;

  const KADER = "krijtje-opsteller-kader";
  const aan = () => document.documentElement.dataset.krijtjeOpsteller === "aan";
  const kader = () => document.getElementById(KADER);
  let info = null; // wat er nu in het paneel open staat
  let handmatig = false; // net op Opslaan als concept geklikt

  function stuur(naam, gegevens) {
    document.dispatchEvent(new CustomEvent(naam, { detail: JSON.stringify(gegevens) }));
  }
  const meld = (soort, tekst) => stuur("krijtje:opsteller-meld", { soort, tekst: tekst || "" });

  // Het opstelvenster in het kader, als het geladen is.
  function binnen() {
    const k = kader();
    try {
      const w = k && k.contentWindow;
      return w && w.oDraft ? w : null;
    } catch (_) { return null; }
  }

  // ingebed: in het gesprek (Gesprekken), niet als paneel over de pagina.
  function laad(i, naam, melding, ingebed) {
    info = i;
    stuur("krijtje:opsteller-open", { adres: i.adres, titel: i.titel, naam: naam || "", melding: melding || "", ingebed: !!ingebed });
    const k = kader();
    return k ? k.contentWindow : null;
  }

  // Wat er open staat eerst bewaren, zoals Smartschool doet als je zijn
  // venster sluit (oDraft.saveAndClose), en dan verder.
  function bewaarEnDan(verder) {
    const w = binnen();
    // Opslaan staat uit (na Verwijderen): niets meer te bewaren.
    if (!w || w.oDraft.savingEnabled === false) { verder(); return; }
    // Nog niets geschreven: Smartschool bewaart dat niet, dus niet wachten.
    try { if (!Number(w.oDraft.draftID) && w.oDraft.isEmptyMessage && w.oDraft.isEmptyMessage()) { verder(); return; } } catch (_) { /* leeg */ }
    let klaar = false;
    const een = () => { if (!klaar) { klaar = true; verder(); } };
    const mislukt = () => {
      if (klaar) return;
      if (confirm("Opslaan als concept lukte niet. Toch sluiten? Wat je schreef, gaat dan verloren.")) een();
    };
    let r;
    try { r = w.oDraft.saveAndClose(een, mislukt, false); } catch (_) { r = false; }
    if (r === true || klaar) return;
    if (r === "confirm") { if (confirm("Dit sjabloon is niet bewaard. Toch sluiten?")) een(); return; }
    mislukt();
  }

  // ---------- pop-ups worden het paneel ----------

  function openOpstel(i, naam, ingebed) {
    const w = binnen();
    if (w) {
      if (info && info.adres === i.adres) return kader().contentWindow; // staat al open
      bewaarEnDan(() => {
        // Wat er open stond, staat nu bij In ontwerp: zeg dat.
        let bewaard = false;
        try { bewaard = Number(w.oDraft.draftID) > 0 && w.oDraft.savingEnabled !== false; } catch (_) { /* leeg */ }
        laad(i, naam, bewaard ? "Je vorige bericht staat bij In ontwerp." : "", ingebed);
      });
      return kader().contentWindow;
    }
    return laad(i, naam, "", ingebed);
  }

  const echtOpen = window.open;
  window.open = function (url) {
    const i = aan() && opstelInfo(url, location.href);
    if (!i) return echtOpen.apply(this, arguments);
    return openOpstel(i, arguments[1], false);
  };

  // Nieuw bericht (het groene kruisje) gaat bij Smartschool via
  // smscComposeWindows.openCompose. Staat er al een opstelvenster open (en het
  // paneel meldt zich ook zo aan), dan toont dat eerst een keuzevenster
  // "verder met ... of nieuw bericht", en "verder met" opent een pop-up. Met
  // het paneel is dat niet nodig: het bericht dat open staat, wordt als
  // concept bewaard en blijft in In ontwerp, en het nieuwe opent meteen.
  function haakNieuw(poging = 0) {
    const s = window.smscComposeWindows;
    if (!s || typeof s.openCompose !== "function") {
      if (poging < 20) setTimeout(() => haakNieuw(poging + 1), 250);
      return;
    }
    if (s.openCompose.krijtje) return;
    const echt = s.openCompose;
    const nieuw = function (url, kenmerken) {
      if (aan() && opstelInfo(url, location.href)) return window.open(url, "", kenmerken);
      return echt.apply(this, arguments);
    };
    nieuw.krijtje = true;
    s.openCompose = nieuw;
  }
  haakNieuw();

  // Na versturen roept het opstelvenster window.opener.alertMsg() en dan
  // top.close(). In het kader is top deze pagina: dan sluit het paneel, niet
  // het tabblad.
  const echtSluit = window.close;
  window.close = function () {
    if (kader()) { meld("dicht"); return; }
    return echtSluit.apply(this, arguments);
  };

  // ---------- een concept aanklikken ----------

  function haakConcept(poging = 0) {
    const t = window.oTriggers;
    if (!t || typeof t.showMessageRow !== "function") {
      if (poging < 20) setTimeout(() => haakConcept(poging + 1), 250);
      return;
    }
    if (t.showMessageRow.krijtje) return;
    const echt = t.showMessageRow;
    const nieuw = function () {
      const env = window.oEnvironment;
      const id = env && String(env.msgID || "").replace(/^row_/, "");
      if (aan() && env && env.boxType === "draft" && /^\d+$/.test(id)) {
        window.open(`?module=Messages&file=composeMessage&boxType=draft&composeType=5&msgID=${id}`, "", "");
      }
      return echt.apply(this, arguments);
    };
    nieuw.krijtje = true;
    t.showMessageRow = nieuw;
  }
  haakConcept();

  // ---------- het opstelvenster in het kader inrichten ----------
  //
  // kader.js doet het belangrijkste al bij het begin van elke pagina in het
  // kader (window.close en window.opener); hier nog eens, voor het geval, en
  // de rest: het bericht "Opgeslagen" doorgeven en de editor laten meegroeien.

  function richtIn(w) {
    try {
      if (!w || w.location.href === "about:blank") return;
      w.close = () => meld("dicht");
      try { w.opener = window; } catch (_) { /* leeg */ }
      const o = w.showDraftDiv;
      if (typeof o === "function" && !o.krijtje) {
        const n = function (tekst) {
          // Alleen de tekst. DOMParser voert niets uit (een <img onerror> in
          // een losse div van een levend document wel).
          const d = new w.DOMParser().parseFromString(String(tekst || ""), "text/html");
          let t = (d.body.textContent || "").trim() || "Opgeslagen als concept.";
          // "Automatisch opgeslagen" klopt niet als je zelf op de knop drukte.
          if (handmatig) { t = t.replace(/^Automatisch o/i, "O"); handmatig = false; }
          meld("opgeslagen", t);
          return o.apply(this, arguments);
        };
        n.krijtje = true;
        w.showDraftDiv = n;
      }
      haakBijlage(w);
      let pogingen = 0;
      const pas = () => {
        const ed = w.tinymce && w.tinymce.get("message");
        if (!ed || !ed.initialized) { if (pogingen++ < 40) setTimeout(pas, 250); return; }
        const c = ed.getContainer();
        c.style.height = "";
        const h = editorHoogte({ vensterHoogte: w.innerHeight, editorBoven: c.getBoundingClientRect().top + w.scrollY });
        if (h && h > c.offsetHeight) c.style.height = h + "px";
      };
      pas();
      w.addEventListener("resize", () => { pogingen = 0; pas(); });
    } catch (_) { /* een andere pagina in het kader: niets aan te passen */ }
  }
  // ---------- de bijlagechecker ----------
  //
  // Versturen (ook Uitgesteld versturen) loopt in het opstelvenster via
  // oCheckForm.checkAndSubmit. Noem je een bijlage en is er geen, dan eerst
  // een vraag. Het geciteerde bericht onder een antwoord telt niet mee: dat
  // begint bij "Op ... schreef" (p.msg_partial).
  function eigenTekst(w) {
    const ed = w.tinymce && w.tinymce.get("message");
    const body = ed && ed.getBody();
    if (!body) return "";
    const kopie = body.cloneNode(true);
    const citaat = kopie.querySelector(".msg_partial, blockquote");
    if (citaat) {
      let el = citaat;
      while (el && el !== kopie) {
        while (el.nextSibling) el.nextSibling.remove();
        el = el.parentNode;
      }
      citaat.remove();
    }
    return kopie.textContent;
  }
  function aantalBijlagen(w) {
    const d = w.document;
    const n = parseInt((d.getElementById("attachinfoteller") || {}).textContent, 10);
    if (n > 0) return n;
    return [...d.querySelectorAll("#attachmentContainer .attachmentRow")]
      .filter((r) => !/Geen bijlagen/i.test(r.textContent)).length;
  }
  function haakBijlage(w) {
    const c = w.oCheckForm;
    if (!c || typeof c.checkAndSubmit !== "function" || c.checkAndSubmit.krijtje) return;
    const echt = c.checkAndSubmit;
    const nieuw = function () {
      try {
        const onderwerp = (w.document.querySelector("input[name=subject]") || {}).value;
        if (bijlageVergeten({ onderwerp, tekst: eigenTekst(w), aantalBijlagen: aantalBijlagen(w) })
          && !w.confirm("Je schrijft over een bijlage, maar er is geen bijlage toegevoegd. Toch versturen?")) return false;
      } catch (_) { /* niet te lezen: gewoon versturen */ }
      return echt.apply(this, arguments);
    };
    nieuw.krijtje = true;
    c.checkAndSubmit = nieuw;
  }

  // load borrelt niet op, maar vangen kan wel.
  document.addEventListener("load", (e) => {
    if (e.target && e.target.id === KADER) richtIn(e.target.contentWindow);
  }, true);

  // ---------- de knoppen van het paneel ----------

  async function verwijderConcept(id) {
    const p = `<param name="boxType"><![CDATA[draft]]></param><param name="boxID"><![CDATA[0]]></param><param name="msgID"><![CDATA[${id}]]></param>`;
    const body = new URLSearchParams({
      command: `<request><command><subsystem>postboxes</subsystem><action>delete messages</action><params>${p}</params></command></request>`,
    });
    const r = await fetch("/?module=Messages&file=dispatcher", {
      method: "POST", body, credentials: "same-origin", headers: { "X-Requested-With": "XMLHttpRequest" },
    });
    if (!r.ok) throw new Error("Smartschool antwoordde met HTTP " + r.status);
    const t = await r.text();
    if (/<status>\s*(?:<!\[CDATA\[)?\s*error/i.test(t)) throw new Error("Smartschool weigerde");
  }

  const wacht = (ms) => new Promise((r) => setTimeout(r, ms));

  document.addEventListener("krijtje:opsteller-vraag", async (e) => {
    let d;
    try { d = JSON.parse(e.detail); } catch (_) { return; }
    const w = binnen();
    if (d.actie === "open") {
      const i = opstelInfo(d.adres, location.href);
      if (i && aan()) openOpstel(i, "", d.ingebed === true);
    } else if (d.actie === "opslaan") {
      if (!w) return;
      meld("bezig", "Opslaan...");
      const voor = w.oDraft.draftID;
      handmatig = true;
      try { w.oDraft.saveDraft(true); } catch (err) { meld("fout", "Opslaan mislukt: " + err.message); return; }
      // Een leeg bericht bewaart Smartschool niet, en zegt dan niets.
      await wacht(6000);
      if (w.oDraft && w.oDraft.draftID === voor && !voor) meld("fout", "Niet opgeslagen: er staat nog niets in het bericht.");
    } else if (d.actie === "sluiten") {
      bewaarEnDan(() => meld("dicht"));
    } else if (d.actie === "verwijder") {
      if (w) {
        try { w.oDraft.disableSaving(); clearTimeout(w.oDraft.timeOut); } catch (_) { /* leeg */ }
        // Is er net een bewaarbeurt onderweg, wacht dan op haar nummer.
        for (let n = 0; n < 10 && w.oDraft.saveDraftQueued && w.oDraft.saveDraftQueued(); n++) await wacht(300);
      }
      const id = teVerwijderen(w && w.oDraft.draftID, info);
      if (!id) { meld("dicht", "Niet bewaard, dus niets te verwijderen."); return; }
      meld("bezig", "Verwijderen...");
      try {
        await verwijderConcept(id);
        const tal = document.getElementById("draft_0_total");
        if (tal) { const n = (parseInt(tal.textContent, 10) || 0) - 1; tal.textContent = n > 0 ? String(n) : ""; }
        meld("dicht", "Concept verwijderd. Het staat in de prullenmand.");
      } catch (err) {
        // Niet gelukt: dan bewaart Smartschool weer vanzelf, zoals voorheen.
        try { if (w) { w.oDraft.savingEnabled = true; w.oDraft.timeOut = setTimeout(() => w.oDraft.saveDraft(), w.oDraft.timeOuttime); } } catch (_) { /* leeg */ }
        meld("fout", "Verwijderen mislukt: " + err.message);
      }
    }
  });

  document.addEventListener("krijtje:opsteller-meld", (e) => {
    try { if (JSON.parse(e.detail).soort === "dicht") info = null; } catch (_) { /* leeg */ }
  });
})();
