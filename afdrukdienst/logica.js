// Afdrukdienst in één scherm: de logica zonder DOM.
//
// Gelezen op het echte Smartschool (afdrukcentrum, 2026-12-11):
//
// - Smartschools eigen "Nieuwe afdrukopdracht" heeft drie stappen. Ontvangers
//   kies je in een aparte kiezer (/userselect/<school>/<selectie>), die ze in
//   een tijdelijke "selectie" bewaart (POST /privileges/api/v1/<school>/groups/
//   {usedAtLocation}); daarna zet print-jobs/convert-grantee-groups die selectie
//   om in ontvangers. "Kopie voor mezelf" (includeCopyForMyself) gaat mee in die
//   omzetting, en die stap komt er pas als er een selectie is: zonder groep of
//   persoon zegt het venster "Selecteer minstens één klas of persoon".
// - Krijtje slaat die omweg over en stuurt de ontvangers zelf, zoals de
//   opdrachten in het afdrukcentrum ze ook terug geven: jezelf als
//   {type: "user", identifier: "<school>_<id>_0", numberOfCopies} en een groep
//   als {type: "group", identifier: "<school>_<id>", numberOfCopies}, met het
//   aantal als totaal voor die groep (Smartschool zet daar zelf het aantal leden).
// - Mijn groepen: GET /userselect/api/v1/getlisting/<school>/<selectie>/mygroupparent/<school>
//   → {children: [{id: "3589_6408", type: "group", name, icon: "star_green", ...}], users: []}.
//   De leden van een groep: .../getlisting/<school>/<selectie>/group/<id> → {children: [], users: [...]}.
// - Voorkeuren: GET /printing-center/api/v1/print-presets/ → [{id, name, isDefault, printSettings: [{id, value, ...}]}].
(function () {
  "use strict";

  // Mijn groepen uit het antwoord van de kiezer: alleen wat je kan kiezen.
  function mijnGroepen(antwoord) {
    const uit = [];
    const gezien = new Set();
    for (const g of (antwoord && antwoord.children) || []) {
      if (!g || !g.id || g.type !== "group" || g.selectable === false || g.addable === false) continue;
      if (gezien.has(g.id)) continue;
      gezien.add(g.id);
      uit.push({ id: String(g.id), naam: String(g.name || g.id) });
    }
    return uit.sort((a, b) => a.naam.localeCompare(b.naam, "nl", { numeric: true, sensitivity: "base" }));
  }

  // Hoeveel leden telt een groep (het antwoord van .../group/<id>).
  function aantalLeden(antwoord) {
    return Array.isArray(antwoord && antwoord.users) ? antwoord.users.length : null;
  }

  // Wat je de vorige keren voor een groep bestelde, als beginwaarde.
  // `opdrachten`: GET /printing-center/api/v1/print-jobs/ (nieuwste eerst).
  function vorigeAantallen(opdrachten) {
    const uit = {};
    for (const o of Array.isArray(opdrachten) ? opdrachten : []) {
      for (const r of (o && o.persons && o.persons.recipients) || []) {
        const id = r && r.type === "group" && r.entity && r.entity.identifier;
        if (id && !(id in uit) && r.numberOfCopies > 0) uit[id] = r.numberOfCopies;
      }
    }
    return uit;
  }

  // Opdrachten in `na` die er in `voor` nog niet waren (op id). Na een fout
  // bij Bestellen: staat er intussen een nieuwe opdracht, dan is ze misschien
  // toch doorgegaan (de verbinding viel weg na het bestellen) en bestellen we
  // niet zomaar opnieuw. `voor` null: niet geweten, dan tellen we niets.
  function nieuweOpdrachten(voor, na) {
    if (!Array.isArray(voor) || !Array.isArray(na)) return [];
    const oud = new Set(voor.map((o) => o && String(o.id)));
    return na.filter((o) => o && o.id != null && !oud.has(String(o.id)));
  }

  // Wie ben ik? Elke pagina van Smartschool draagt het in een inline script.
  // Het afdrukcentrum heeft "initialScope"; andere pagina's (Documenten,
  // Berichten) dragen het als authenticatedUser in een ge-escapete json.
  function mijnId(html) {
    const h = String(html || "");
    const m = h.match(/"initialScope":\{"user":\{"id":"([^"]+)"/) ||
      h.match(/authenticatedUser\\u0022\\u003A\\u007B\\u0022id\\u0022\\u003A\\u0022([^\\]+)\\u0022/);
    return m ? m[1] : null;
  }

  // "3589_3938_0" → school 3589.
  const school = (id) => (String(id || "").match(/^(\d+)_/) || [])[1] || null;

  // Welke voorkeur staat eerst geselecteerd: de vorige keuze, anders je standaard.
  function beginVoorkeur(voorkeuren, vorige) {
    const l = Array.isArray(voorkeuren) ? voorkeuren : [];
    if (vorige && l.some((v) => v.id === vorige)) return vorige;
    const d = l.find((v) => v.isDefault) || l[0];
    return d ? d.id : null;
  }

  // Wat een voorkeur betekent, in een regel.
  function samenvatting(v) {
    const w = Object.fromEntries(((v && v.printSettings) || []).map((s) => [s.id, s.value]));
    const delen = [w["paper-format"]];
    if (w.color) delen.push(w.color === "color" ? "kleur" : "zwart-wit");
    if (w["double-sided"]) delen.push(w["double-sided"] === "yes" ? "recto-verso" : "enkelzijdig");
    if (w.booklet === "yes") delen.push("boekje");
    if (w.staples && w.staples !== "no") delen.push("nieten");
    if (w.perforation === "yes") delen.push("perforeren");
    if (w.responsibility) delen.push(w.responsibility === "school" ? "door de drukkerij" : "zelf afdrukken");
    return delen.filter(Boolean).join(", ");
  }

  const p2 = (n) => String(Math.abs(n)).padStart(2, "0");

  // Standaard: de eerstvolgende werkdag na `nu`, om 8 u, als waarde voor een datetime-local.
  function standaardLevering(nu) {
    const d = new Date(nu);
    d.setDate(d.getDate() + 1);
    while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T08:00`;
  }

  // Zoals de opdrachten in het afdrukcentrum er zelf staan: lokale tijd met
  // de verschuiving erbij (2026-12-14T08:00:00+01:00), niet in UTC.
  function isoLokaal(d) {
    const v = -d.getTimezoneOffset();
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:00` +
      (v >= 0 ? "+" : "-") + p2(Math.trunc(v / 60)) + ":" + p2(v % 60);
  }

  const geheel = (x) => {
    if (typeof x === "number") return Number.isInteger(x) ? x : NaN;
    const t = String(x == null ? "" : x).trim();
    return /^\d{1,4}$/.test(t) ? parseInt(t, 10) : NaN;
  };

  // Is het formulier in orde? Geeft een foutzin, of null.
  // keuze: {voorMij, aantalMij, groepen: [{id, naam, aantal}], voorkeur, levering (Date), nu (Date)}
  function controleer(k) {
    if (!k.voorkeur) return "Kies een printinstelling.";
    if (k.voorMij && !(geheel(k.aantalMij) >= 1)) return "Geef een aantal exemplaren voor jezelf.";
    for (const g of k.groepen || []) {
      if (!(geheel(g.aantal) >= 1)) return `Geef een aantal exemplaren voor ${g.naam}.`;
    }
    if (!k.voorMij && !(k.groepen || []).length) return "Kies voor wie: jezelf, een groep of allebei.";
    if (!(k.levering instanceof Date) || isNaN(k.levering)) return "Kies een leverdatum.";
    if (k.levering < k.nu) return "De leverdatum ligt in het verleden.";
    return null;
  }

  // De body voor POST /printing-center/api/v1/print-jobs/.
  function opdracht({ voorkeur, uploadDir, levering, opmerking, ik, voorMij, aantalMij, groepen }) {
    return {
      printSettings: voorkeur.printSettings,
      comment: opmerking || "",
      uploadDir,
      deliveryDate: isoLokaal(levering),
      persons: {
        includeCopyForMyself: false,
        recipients: [
          ...(voorMij ? [{ type: "user", identifier: ik, numberOfCopies: geheel(aantalMij) }] : []),
          ...(groepen || []).map((g) => ({ type: "group", identifier: g.id, numberOfCopies: geheel(g.aantal) })),
        ],
        extraCopies: [],
      },
    };
  }

  // Een korte zin voor na het bestellen.
  function besteldZin({ naam, voorMij, aantalMij, groepen }) {
    const delen = [];
    if (voorMij) delen.push(`${geheel(aantalMij)} voor jou`);
    for (const g of groepen || []) delen.push(`${geheel(g.aantal)} voor ${g.naam}`);
    const totaal = (voorMij ? geheel(aantalMij) : 0) + (groepen || []).reduce((t, g) => t + geheel(g.aantal), 0);
    return `${totaal} ${totaal === 1 ? "exemplaar" : "exemplaren"} van ${naam} (${delen.join(", ")}).`;
  }

  // Het antwoord op het plaatsen: {printJobs: [...], exceptions: {...}}. Een
  // uitzondering betekent dat een deel niet doorging.
  function uitzonderingen(antwoord) {
    const e = antwoord && antwoord.exceptions;
    return e && typeof e === "object" ? Object.values(e).length : 0;
  }

  const isPdf = (naam, soort) => soort === "application/pdf" || /\.pdf$/i.test(String(naam || ""));

  const grootte = (n) => n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " kB";

  const KrijtjeAfdrukdienst = {
    mijnGroepen, aantalLeden, vorigeAantallen, mijnId, school, beginVoorkeur, samenvatting,
    standaardLevering, isoLokaal, controleer, opdracht, besteldZin, uitzonderingen, isPdf, grootte, nieuweOpdrachten,
  };
  if (typeof module !== "undefined") module.exports = KrijtjeAfdrukdienst;
  if (typeof globalThis !== "undefined") globalThis.KrijtjeAfdrukdienst = KrijtjeAfdrukdienst;
})();
