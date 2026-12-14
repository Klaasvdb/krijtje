// Krijtje, Word naar pdf: bij elk Word-bestand een pdf-icoon naast
// Smartschools eigen downloadpijl, in Documenten en in de Uploadzone (bij de
// ingediende bestanden van een leerling). Een klik haalt het bestand op, zet
// het in de browser om (word.js) en bewaart het als pdf. Er gaat niets naar
// een andere server. De verkenner (documenten/) gebruikt KrijtjeWordDownload
// voor "Download als pdf" in zijn menu.
//
// pdf-lib komt uit samenvoegen/pdf-lib.min.js, dat op dezelfde pagina's al
// geladen wordt; Krijtje laadt het geen tweede keer.
(async () => {
  "use strict";
  if (window.top !== window) return;
  if (!(await KrijtjeAan("wordpdf"))) return;
  const W = globalThis.KrijtjeWord;
  const hoofd = document.getElementById("smscMain");
  if (!W || !hoofd) return;

  const isWord = (naam) => /\.(docx|docm)$/i.test(String(naam || "").trim());

  // De naam uit Content-Disposition (zoals Alles als één PDF ze leest).
  function naamUit(kop, anders) {
    const S = globalThis.KrijtjeSamenvoegen;
    return (S && S.naamUit(kop)) || anders || "document.docx";
  }

  async function zetOm(url, naam) {
    const PDFLib = globalThis.PDFLib;
    if (!PDFLib) throw new Error("pdf-lib is niet geladen");
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) throw new Error(`Smartschool gaf HTTP ${r.status}`);
    const kop = r.headers.get("Content-Disposition");
    if (!kop && /^text\/html/i.test(r.headers.get("Content-Type") || "")) {
      throw new Error("geen toegang: Smartschool gaf een pagina in plaats van het bestand");
    }
    const echt = naamUit(kop, naam);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (!W.isDocx(bytes, echt) && !W.isDocx(bytes, (echt || "") + ".docx")) {
      throw new Error(/\.doc$/i.test(echt) ? "oud Word-bestand (.doc): bewaar het in Word als .docx" : "dit is geen Word-bestand (.docx)");
    }
    const pdf = await W.naarPdf(PDFLib, bytes);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
    a.download = W.pdfNaam(/\.\w{3,4}$/.test(echt) ? echt : echt + ".docx");
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return a.download;
  }
  globalThis.KrijtjeWordDownload = zetOm;

  // ---------- het icoon ----------

  const TITEL = "Download als pdf (Krijtje zet het Word-bestand om; de opmaak kan wat afwijken)";
  function icoon(url, naam) {
    const a = document.createElement("a");
    a.href = "#";
    a.className = "kw-pdf";
    a.title = TITEL;
    a.setAttribute("role", "button");
    a.setAttribute("aria-label", `Download ${naam} als pdf`);
    const img = document.createElement("img");
    img.src = `${location.origin}/smsc/img/mime_pdf/mime_pdf_16x16.png`;
    img.alt = "";
    const fout = document.createElement("span");
    fout.className = "kw-fout kv-fout";
    fout.hidden = true;
    a.append(img);
    let bezig = false;
    a.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (bezig) return;
      bezig = true;
      a.setAttribute("aria-busy", "true");
      a.title = "Omzetten naar pdf...";
      fout.hidden = true;
      try { await zetOm(url, naam); } catch (err) {
        fout.textContent = "Omzetten naar pdf lukte niet: " + (err.message || err);
        fout.hidden = false;
      } finally {
        bezig = false;
        a.removeAttribute("aria-busy");
        a.title = TITEL;
      }
    });
    return [a, fout];
  }

  const zetNa = (dl, url, naam) => {
    if (!dl || (dl.nextElementSibling && dl.nextElementSibling.classList.contains("kw-pdf"))) return;
    dl.after(...icoon(url, naam));
    globalThis.KrijtjeNieuw?.("wordpdf");
  };

  function kijk() {
    // Uploadzone: de ingediende bestanden op de pagina van een leerling.
    for (const blok of document.querySelectorAll("#uploadzone .correctioninfo")) {
      const dl = blok.querySelector('a[href*="function=downloaduploadfile"]');
      const naam = ((blok.querySelector("a") || {}).textContent || "").trim();
      if (dl && isWord(naam)) zetNa(dl, dl.getAttribute("href"), naam);
    }
    // Documenten, gewone weergave: een rij met een Word-icoon of -naam.
    for (const rij of document.querySelectorAll(".smsc_cm_body_row")) {
      const dl = rij.querySelector('a.js-download-link, a[href^="/Documents/Download/Index/"]');
      if (!dl) continue;
      const link = rij.querySelector("a.smsc_cm_link");
      const naam = ((link && (link.getAttribute("title") || link.textContent)) || "").trim();
      const blok = rij.querySelector(".smsc_cm_body_row_block");
      const mime = ((blok && blok.getAttribute("style")) || "").match(/mime_([a-z0-9]+)/i);
      if (isWord(naam) || (mime && /^(docx|docm)$/i.test(mime[1]))) zetNa(dl, dl.getAttribute("href"), naam);
    }
  }
  let gepland = false;
  new MutationObserver(() => {
    if (gepland) return;
    gepland = true;
    requestAnimationFrame(() => { gepland = false; kijk(); });
  }).observe(hoofd, { childList: true, subtree: true });
  kijk();
})();
