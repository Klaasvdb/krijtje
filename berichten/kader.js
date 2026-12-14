// Krijtje, Opstellen in het venster: draait (world MAIN) bij het begin van elke
// pagina in het kader van het paneel, voor de scripts van Smartschool.
//
// Het opstelvenster denkt dat het een pop-up is. Na versturen roept het
// window.close() (soms al bij document.ready van het antwoord), en het
// praat met window.opener: de lijst verversen, het aantal concepten bijwerken,
// "Je bericht is verstuurd" tonen. Hier wordt sluiten "het paneel dicht", en
// is de opener de pagina eromheen. Buiten het paneel doet dit niets.
(() => {
  "use strict";
  if (window.top === window) return;
  let kader = null;
  try { kader = window.frameElement; } catch (_) { return; }
  if (!kader || kader.id !== "krijtje-opsteller-kader") return;
  const ouder = window.parent;
  window.close = () => {
    ouder.document.dispatchEvent(new CustomEvent("krijtje:opsteller-meld", { detail: JSON.stringify({ soort: "dicht", tekst: "" }) }));
  };
  try { window.opener = ouder; } catch (_) { /* leeg */ }

  // Compacter (kader.css), en Kopie en Blinde kopie pas als je ze nodig hebt.
  document.documentElement.classList.add("krijtje-kader");
  document.addEventListener("DOMContentLoaded", () => {
    const aan = document.getElementById("toInput");
    if (!aan || document.querySelector(".krijtje-kopieknop")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "krijtje-kopieknop";
    b.textContent = "Kopie/Bcc";
    b.title = "Kopie en Blinde kopie tonen";
    b.addEventListener("click", () => {
      document.body.classList.add("krijtje-kopie");
      document.getElementById("searchField2")?.focus();
    });
    aan.after(b);
    citaatDicht();
  });

  // Bij Beantwoorden en Beantwoord allen staat het vorige bericht onder je
  // antwoord, vanaf "Op ... schreef" (p.msg_partial). Dat blijft in het
  // bericht dat je verstuurt, maar in de editor staat het dicht, achter
  // "•••", zoals in Gesprekken. Het knopje is data-mce-bogus="all": TinyMCE
  // laat het weg uit wat het bewaart en verstuurt.
  function citaatDicht(poging = 0) {
    const soort = new URLSearchParams(location.search).get("composeType");
    if (soort !== "1" && soort !== "2") return;
    const ed = window.tinymce && window.tinymce.get("message");
    if (!ed || !ed.initialized) { if (poging < 60) setTimeout(() => citaatDicht(poging + 1), 250); return; }
    const doc = ed.getDoc();
    const citaat = doc.body.querySelector(".msg_partial");
    if (!citaat || doc.querySelector(".krijtje-citaatknop")) return;
    const st = doc.createElement("style");
    st.textContent = `
      body:not(.krijtje-citaat-open) .msg_partial, body:not(.krijtje-citaat-open) .msg_partial ~ * { display: none !important; }
      .krijtje-citaatknop { display: inline-block; margin: .6em 0; padding: 0 .5em; border: 1px solid #ccc; border-radius: 4px;
        background: #f1f1f1; color: #868686; font: 11px/1.3 sans-serif; letter-spacing: 1px; cursor: pointer; user-select: none; }
      .krijtje-citaatknop:hover { background: #e3e3e3; color: #262626; }`;
    st.setAttribute("data-mce-bogus", "all");
    doc.head.append(st);
    const k = doc.createElement("span");
    k.className = "krijtje-citaatknop";
    k.textContent = "•••";
    k.title = "Het vorige bericht tonen of verbergen";
    k.setAttribute("contenteditable", "false");
    k.setAttribute("data-mce-bogus", "all");
    citaat.before(k);
    k.addEventListener("mousedown", (e) => {
      e.preventDefault();
      doc.body.classList.toggle("krijtje-citaat-open");
    });
  }
})();
