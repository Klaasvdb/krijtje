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
// - Zoeken (2026-12-16): GET /userselect/api/v1/searchlisting/<school>/<selectie>/own?searchString=...
//   (vanaf twee tekens) → {children: [...], users: []}, met klassen (icon
//   "briefcase"), groepen ("users2", "star_green") én personen (type "user",
//   id "<school>_<id>_0", icon is dan de foto) door elkaar in `children`.
// - Een afdrukprofiel draagt veertien instellingen, ook verborgen. Smartschools
//   eigen venster stuurt het niet zomaar door: het houdt alleen de zichtbare
//   instellingen met een waarde die nog bestaat, en vult de rest aan met de
//   standaard van de school. Die staan in de pagina van het afdrukcentrum
//   (SMSC.vars.config.printSettings en printSettingPossibleValues). Stuur je een
//   oud profiel ongefilterd, dan komt er een uitzondering terug.
// - Een profiel toevoegen: POST /printing-center/api/v1/print-presets/ met
//   {name, isDefault, printSettings: [{id, name, type, value}]}; het antwoord is het
//   nieuwe profiel, met id (uit Smartschools eigen venster gelezen, 2026-12-16).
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

  // Klassen, groepen en personen uit het zoekantwoord. Jezelf staat al bovenaan
  // het venster. Volgorde: klassen, dan groepen, dan personen, zoals ze komen.
  function gevonden(antwoord, ik) {
    const uit = [];
    const gezien = new Set([String(ik)]);
    for (const g of [...((antwoord && antwoord.children) || []), ...((antwoord && antwoord.users) || [])]) {
      if (!g || !g.id || !["group", "user"].includes(g.type) || g.selectable === false || g.addable === false) continue;
      const id = String(g.id);
      if (gezien.has(id)) continue;
      gezien.add(id);
      const naam = String(g.name || id);
      const groep = g.type === "group";
      const icoon = !groep ? "user1" : /^[a-z][a-z0-9_]*$/.test(String(g.icon || "")) ? g.icon : "users2";
      const uitleg = String(g.description || "");
      uit.push({ id, naam, type: g.type, icoon, uitleg: uitleg === naam ? "" : uitleg });
    }
    const rang = (g) => (g.type === "user" ? 2 : g.icoon === "briefcase" ? 0 : 1);
    return uit.map((g, i) => [g, i]).sort((a, b) => rang(a[0]) - rang(b[0]) || a[1] - b[1]).map(([g]) => g);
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

  // De instellingen van de school uit de pagina van het afdrukcentrum. Ze staan
  // in een inline script: JSON.parse('\u007B\u0022vars\u0022...'). Null als ze er niet zijn.
  function schoolInstellingen(html) {
    for (const m of String(html || "").matchAll(/JSON\.parse\(\s*'([^']*)'\s*\)/g)) {
      if (!m[1].includes("printSettingPossibleValues")) continue;
      try {
        const tekst = m[1].replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, x) => (x.length === 5 ? String.fromCharCode(parseInt(x.slice(1), 16)) : x));
        const c = JSON.parse(tekst).vars.config;
        if (Array.isArray(c.printSettings) && Array.isArray(c.printSettingPossibleValues)) {
          return { instellingen: c.printSettings, waarden: c.printSettingPossibleValues };
        }
      } catch (_) { /* volgende */ }
    }
    return null;
  }

  const NAMEN = {
    "back-page": "achterblad", booklet: "boekje", color: "kleur", confidential: "vertrouwelijk", "double-sided": "dubbelzijdig",
    "front-page": "voorblad", location: "locatie", "paper-format": "papierformaat", payment: "betaling", perforation: "perforeren",
    responsibility: "wie het afdrukt", "sort-order": "sorteren", "split-by-class": "opsplitsen per klas", staples: "nieten",
  };

  // De instellingen om mee te sturen: wat Smartschools eigen venster van een
  // profiel maakt (zie bovenaan). `ontbreekt`: verplicht, maar zonder waarde.
  // Kon `school` niet gelezen worden, dan alleen de zichtbare van het profiel.
  function printInstellingen(voorkeur, school) {
    const profiel = (voorkeur && voorkeur.printSettings) || [];
    if (!school) return { lijst: profiel.filter((s) => s.isVisible !== false), ontbreekt: [] };
    const lijst = [];
    const ontbreekt = [];
    for (const o of school.instellingen) {
      if (!o.isVisible) continue;
      const mag = school.waarden.filter((w) => w.id === o.id && w.isVisible);
      if (!mag.length) continue;
      const eigen = profiel.find((s) => s.id === o.id && mag.some((w) => w.value === s.value));
      const verplicht = o.type === "global" || o.isRequired;
      if (eigen) lijst.push(eigen);
      else if (o.value || !verplicht) lijst.push({ id: o.id, name: o.name, type: o.type, value: o.value || null });
      else ontbreekt.push(NAMEN[o.id] || String(o.name || o.id).replace(/%/g, ""));
    }
    return { lijst, ontbreekt };
  }

  // Smartschools eigen woorden voor een nieuw profiel (locales/nl/module_printing-center.json).
  const VELDEN = {
    "paper-format": "Papierformaat", color: "Kleur", "sort-order": "Gesorteerd", "split-by-class": "Opsplitsen per klas", "double-sided": "Dubbelzijdig",
    staples: "Nietjes", perforation: "Perforeren", "front-page": "Voorblad", "back-page": "Achterblad", confidential: "Vertrouwelijk document",
    responsibility: "Verantwoordelijkheid", payment: "Betalende opdracht", booklet: "Boekje", location: "Locatie",
  };
  const WAARDEN = {
    yes: "Ja", no: "Nee", "black-and-white": "Zwart-wit", color: "Kleur", self: "Zelf", school: "Drukkerij", bill: "Factuur", free: "Gratis",
    "collate-on": "Gesorteerd", "collate-off": "Gestapeld", "left-2": "Links 2", "left-4": "Links 4", "top-left": "Boven links", "double-left": "Dubbel links",
  };

  // Wat je in een nieuw profiel kan kiezen, met als begin wat `voorkeur` doet
  // (of de standaard van de school). In Smartschools volgorde.
  function profielVelden(voorkeur, school) {
    const nu = Object.fromEntries(printInstellingen(voorkeur, school).lijst.map((s) => [s.id, s.value]));
    const plaats = Object.keys(VELDEN);
    const rang = (o) => (plaats.includes(o.id) ? plaats.indexOf(o.id) : plaats.length);
    return school.instellingen.filter((o) => o.isVisible).map((o) => ({
      id: o.id, naam: VELDEN[o.id] || String(o.name || o.id).replace(/%/g, ""), verplicht: o.type === "global" || !!o.isRequired, waarde: nu[o.id] || "",
      waarden: school.waarden.filter((w) => w.id === o.id && w.isVisible).map((w) => ({ waarde: w.value, naam: (o.type === "global" && WAARDEN[w.value]) || w.value })),
    })).filter((v) => v.waarden.length).sort((a, b) => rang(a) - rang(b));
  }

  // Foutzin voor een nieuw profiel, of null. keuzes: {id: waarde}
  function controleerProfiel({ naam, keuzes, velden }) {
    if (!String(naam || "").trim()) return "Geef je printinstelling een naam.";
    const leeg = velden.filter((v) => v.verplicht && !keuzes[v.id]).map((v) => v.naam);
    return leeg.length ? `Maak nog een keuze voor: ${leeg.join(", ")}.` : null;
  }

  // De body voor POST /printing-center/api/v1/print-presets/.
  function nieuwProfiel({ naam, standaard, keuzes, velden }, school) {
    return {
      name: String(naam).trim(),
      isDefault: !!standaard,
      printSettings: velden.map((v) => {
        const o = school.instellingen.find((x) => x.id === v.id);
        return { id: o.id, name: o.name, type: o.type, value: keuzes[v.id] || null };
      }),
    };
  }

  // De bestandsnaam uit Content-Disposition. Een kop komt als latin1 binnen,
  // ook als de server utf-8 stuurde: zonder omzetten wordt "ë" "Ã«".
  function naamUit(kop) {
    const k = String(kop || "");
    const ster = k.match(/filename\*=UTF-8''([^;]+)/i);
    if (ster) { try { return decodeURIComponent(ster[1].trim()); } catch (_) { /* verder */ } }
    const m = k.match(/filename="([^"]+)"/i) || k.match(/filename=([^;]+)/i);
    if (!m) return null;
    const naam = m[1].trim();
    try {
      if (/^[\x00-\xff]*$/.test(naam)) {
        return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(naam, (c) => c.charCodeAt(0)));
      }
    } catch (_) { /* dan was het echt latin1 */ }
    return naam;
  }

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
    if ((k.ontbreekt || []).length) return `Je afdrukprofiel ${k.voorkeur.name} zegt niets over: ${k.ontbreekt.join(", ")}. Vul het aan in het afdrukcentrum, of kies een ander profiel.`;
    if (k.voorMij && !(geheel(k.aantalMij) >= 1)) return "Geef een aantal exemplaren voor jezelf.";
    for (const g of k.groepen || []) {
      if (!(geheel(g.aantal) >= 1)) return `Geef een aantal exemplaren voor ${g.naam}.`;
    }
    if (!k.voorMij && !(k.groepen || []).length) return "Kies voor wie: jezelf, een klas, een groep of een leerling.";
    if (!(k.levering instanceof Date) || isNaN(k.levering)) return "Kies een leverdatum.";
    if (k.levering < k.nu) return "De leverdatum ligt in het verleden.";
    return null;
  }

  // De body voor POST /printing-center/api/v1/print-jobs/.
  function opdracht({ instellingen, uploadDir, levering, opmerking, ik, voorMij, aantalMij, groepen }) {
    return {
      printSettings: instellingen,
      comment: opmerking || "",
      uploadDir,
      deliveryDate: isoLokaal(levering),
      persons: {
        includeCopyForMyself: false,
        recipients: [
          ...(voorMij ? [{ type: "user", identifier: ik, numberOfCopies: geheel(aantalMij) }] : []),
          ...(groepen || []).map((g) => ({ type: g.type || "group", identifier: g.id, numberOfCopies: geheel(g.aantal) })),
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

  // Het antwoord op het plaatsen: {printJobs: [...], exceptions: {id: {languageCode}}}.
  // Smartschool toont de reden achter languageCode; dit zijn hun eigen zinnen
  // (locales/nl/module_printing-center.json, http_error, 2026-12-16).
  const REDENEN = {
    print_setting_value_is_not_visible: "Een afdrukinstelling is niet zichtbaar.",
    invalid_print_setting_value: "Ongeldige waarde voor een afdrukinstelling.",
    duplicate_print_setting_value_detected: "Een afdrukinstelling staat er dubbel in.",
    print_setting_value_can_not_be_empty: "Een afdrukinstelling is niet ingevuld.",
  };
  function uitzonderingen(antwoord) {
    const e = antwoord && antwoord.exceptions;
    if (!e || typeof e !== "object") return [];
    return [...new Set(Object.values(e).map((x) => {
      const code = x && x.languageCode;
      return REDENEN[code] || (x && (x.detail || x.title)) || (code ? `Reden van Smartschool: ${code}.` : "Smartschool geeft geen reden.");
    }))];
  }
  // Kwam er geen enkele opdracht uit, dan is er niets besteld.
  const nietBesteld = (antwoord) => uitzonderingen(antwoord).length > 0 && Array.isArray(antwoord.printJobs) && !antwoord.printJobs.length;

  const isPdf = (naam, soort) => soort === "application/pdf" || /\.pdf$/i.test(String(naam || ""));

  const grootte = (n) => n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " kB";

  const KrijtjeAfdrukdienst = {
    mijnGroepen, gevonden, aantalLeden, schoolInstellingen, printInstellingen, profielVelden, controleerProfiel, nieuwProfiel, naamUit, nietBesteld, vorigeAantallen, mijnId, school, beginVoorkeur, samenvatting,
    standaardLevering, isoLokaal, controleer, opdracht, besteldZin, uitzonderingen, isPdf, grootte, nieuweOpdrachten,
  };
  if (typeof module !== "undefined") module.exports = KrijtjeAfdrukdienst;
  if (typeof globalThis !== "undefined") globalThis.KrijtjeAfdrukdienst = KrijtjeAfdrukdienst;
})();
