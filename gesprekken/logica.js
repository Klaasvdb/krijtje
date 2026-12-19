// Draden reconstrueren uit Smartschool-koppen.
//
// Smartschool geeft geen draad-id mee: geen In-Reply-To, geen References,
// alleen een vlag `hasreply`. Een draad is hier dus een reconstructie, zoals
// Gmail doet bij mail zonder headers:
//
//   1. hetzelfde onderwerp, na het afpellen van Re:, Antw:, Fwd: ...
//   2. en minstens een gemeenschappelijke deelnemer,
//   3. en niet meer dan GAT_DAGEN stilte tussen twee opeenvolgende berichten.
//
// Regel 2 is wat twee keer "Vraag" van verschillende mensen uit elkaar houdt.
// Regel 3 is wat "Oudercontact" van december en van juni uit elkaar houdt.
//
// Puur: geen DOM, geen netwerk. Zo is het in node te testen (test.mjs).

const GAT_DAGEN = 45;

const VOORVOEGSEL = /^\s*(?:(?:re|antw|aw|fw|fwd|doorst|tr|wg|rv)\s*(?:\[\d+\]|\(\d+\))?\s*:\s*)+/i;

// Onderwerpen die niets zeggen. Die draden we niet op onderwerp, anders
// worden alle berichten zonder onderwerp van dezelfde collega een draad.
const NIETSZEGGEND = new Set(["", "* bericht zonder onderwerp *", "geen onderwerp", "(geen onderwerp)"]);

function normOnderwerp(s) {
  return (s || "")
    .replace(VOORVOEGSEL, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// Een afzenderveld is "Voornaam Achternaam", soms met "(roepnaam)" erin, en in
// Verzonden een lijst ontvangers met komma's, eventueel afgekapt met "...".
// Elke deelnemer wordt een sleutel van gesorteerde woorden, zodat
// "Eycken Toon" en "Toon EYCKEN" dezelfde persoon zijn.
function isAntwoord(s) {
  return VOORVOEGSEL.test(s || "");
}

// "vraag" of "info" zegt te weinig om mensen die elkaar niet kennen in een
// draad te zetten. Twee woorden of tien tekens wel.
function specifiek(n) {
  return n.split(" ").length >= 2 || n.length >= 10;
}

function deelnemers(veld) {
  return (veld || "")
    .replace(/\([^)]*\)/g, " ")
    .split(/,|;/)
    .map((stuk) => stuk.replace(/\.\.\.|…/g, " ").toLowerCase().match(/[a-zà-ÿ0-9'-]+/g) || [])
    .filter((w) => w.length >= 2)
    .map((w) => w.slice().sort().join(" "));
}

function tijd(datum) {
  // "2026-12-07 15:31", in lokale tijd; voor vergelijken volstaat dat.
  const t = Date.parse((datum || "").replace(" ", "T"));
  return Number.isNaN(t) ? 0 : t;
}

// berichten: [{id, box: "inbox"|"outbox", van, onderwerp, datum, ...}]
// geeft: [{sleutel, onderwerp, berichten: [...oud naar nieuw], laatste, ...}]
function maakDraden(berichten) {
  const per = new Map(); // genormaliseerd onderwerp -> berichten
  const los = [];
  for (const b of berichten) {
    const n = normOnderwerp(b.onderwerp);
    if (NIETSZEGGEND.has(n)) { los.push(b); continue; }
    if (!per.has(n)) per.set(n, []);
    per.get(n).push(b);
  }

  const draden = [];
  for (const [n, groep] of per) {
    groep.sort((a, b) => tijd(a.datum) - tijd(b.datum) || a.id - b.id);
    // Binnen een onderwerp: een bericht hoort bij een bestaande draad als het
    // er een deelnemer mee deelt en de stilte niet te lang is. Anders begint
    // het een nieuwe. Oud naar nieuw, dus een draad groeit zoals hij ontstond.
    const open = [];
    for (const b of groep) {
      const wie = new Set(deelnemers(b.van));
      const t = tijd(b.datum);
      // Een ingepland antwoord draagt de datum waarop het vertrekt. Dat mag
      // over drie maanden zijn: de stilte is dan gekozen, niet gevallen.
      const gepland = b.box === "scheduled" && isAntwoord(b.onderwerp);
      const binnen = (d) => gepland || t - d.tot <= GAT_DAGEN * 86400000;
      let thuis = null;
      for (let i = open.length - 1; i >= 0 && !thuis; i--) {
        if (binnen(open[i]) && [...wie].some((w) => open[i].wie.has(w))) thuis = open[i];
      }
      // Geen gedeelde deelnemer, maar wel een antwoord op een specifiek
      // onderwerp: dan is het vrijwel zeker een antwoord op hetzelfde
      // groepsbericht (een vraag aan een klas, en acht leerlingen die
      // antwoorden). Gemeten op het eigen postvak: zo'n groep viel anders in
      // acht losse draden uiteen. Zonder Re: niet, want dezelfde titel naar
      // verschillende ouders zijn aparte gesprekken.
      if (!thuis && isAntwoord(b.onderwerp) && specifiek(n)) {
        for (let i = open.length - 1; i >= 0 && !thuis; i--) {
          if (binnen(open[i])) thuis = open[i];
        }
      }
      if (!thuis) {
        thuis = { sleutel: n, wie: new Set(), tot: t, berichten: [] };
        open.push(thuis);
      }
      thuis.berichten.push(b);
      wie.forEach((w) => thuis.wie.add(w));
      thuis.tot = Math.max(thuis.tot, t);
    }
    draden.push(...open);
  }
  for (const b of los) {
    draden.push({ sleutel: "", wie: new Set(deelnemers(b.van)), tot: tijd(b.datum), berichten: [b] });
  }

  for (const d of draden) {
    const laatste = d.berichten[d.berichten.length - 1];
    // Het onderwerp zoals het de eerste keer geschreven werd, zonder Re:.
    d.onderwerp = (d.berichten[0].onderwerp || "").replace(VOORVOEGSEL, "").trim() || "(geen onderwerp)";
    d.laatste = laatste;
    d.ongelezen = d.berichten.some((b) => b.ongelezen);
    d.bijlage = d.berichten.some((b) => b.bijlage);
    d.id = d.berichten.map((b) => b.box[0] + b.id).join("-");
  }
  draden.sort((a, b) => tijd(lijstDatum(b)) - tijd(lijstDatum(a)));
  return draden;
}

// ---------- datumkoppen, zoals Outlook ----------
//
// "JJJJ-MM-DD uu:mm" -> een groep. Een week begint op maandag.
const MAANDNAMEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
function dagNummer(j, m, d) { return Math.floor(Date.UTC(j, m - 1, d) / 864e5); }
function datumGroep(datum, nu = new Date()) {
  const [d] = String(datum || "").split(" ");
  const [j, m, dag] = (d || "").split("-").map(Number);
  if (!j || !m || !dag) return { sleutel: "onbekend", naam: "Zonder datum" };
  const vandaag = dagNummer(nu.getFullYear(), nu.getMonth() + 1, nu.getDate());
  const dit = dagNummer(j, m, dag);
  const verschil = vandaag - dit;
  const weekdag = (nu.getDay() + 6) % 7; // maandag 0
  if (verschil < 0) return { sleutel: "later", naam: "Later" };
  if (verschil === 0) return { sleutel: "vandaag", naam: "Vandaag" };
  if (verschil === 1) return { sleutel: "gisteren", naam: "Gisteren" };
  if (verschil <= weekdag) return { sleutel: "week", naam: "Eerder deze week" };
  if (verschil <= weekdag + 7) return { sleutel: "vorigeweek", naam: "Vorige week" };
  if (j === nu.getFullYear() && m === nu.getMonth() + 1) return { sleutel: "maand", naam: "Eerder deze maand" };
  const naam = MAANDNAMEN[m - 1] + (j !== nu.getFullYear() ? " " + j : "");
  return { sleutel: `${j}-${m}`, naam: naam[0].toUpperCase() + naam.slice(1) };
}

// ---------- jouw rol in een bericht ----------
//
// Smartschool schrijft namen in twee volgordes ("Toon EYCKEN", "Eycken Toon");
// we vergelijken daarom op de woorden, gesorteerd.
function naamSleutel(naam) {
  return String(naam || "").toLowerCase().replace(/\(.*?\)/g, " ").split(/[^a-zà-ÿ0-9]+/).filter(Boolean).sort().join(" ");
}
// aan, cc: lijsten namen. Geeft "aan", "cc" of "groep" (je staat er niet bij
// naam in, dus het kwam via een groep of een lijst), en het aantal anderen.
function rolVan(ik, aan, cc, extraAan = 0, extraCc = 0) {
  const s = naamSleutel(ik);
  const bevat = (l) => s && (l || []).some((n) => naamSleutel(n) === s);
  const totaal = (aan || []).length + (cc || []).length + Number(extraAan || 0) + Number(extraCc || 0);
  if (bevat(aan)) return { rol: "aan", anderen: Math.max(0, totaal - 1) };
  if (bevat(cc)) return { rol: "cc", anderen: Math.max(0, totaal - 1) };
  return { rol: "groep", anderen: totaal };
}
// Een vraag aan jou: een vraagteken in de tekst, of een vraagwoord vooraan in
// een zin. Citaten van vorige berichten tellen niet mee.
function bevatVraag(tekst) {
  const t = String(tekst || "").split(/\n\s*(?:Op .{5,80} schreef|Van:|From:)/)[0];
  return /\?/.test(t) || /(^|[.!\n]\s*)(kan|kun|kunnen|wil|zou|mag|wanneer|waar|wie|hoe|wat|welke)\b[^.!\n]{3,}$/im.test(t);
}

// ---------- ingepland ----------
//
// Een antwoord dat je met Uitgesteld versturen inplande, staat in de map met
// ingeplande berichten (boxType "scheduled") tot het vertrekt. Pas dan zet
// Smartschool het bericht waarop je antwoordde op beantwoord. Zolang het daar
// staat, ligt de bal niet meer bij jou. Niet op de datum gerekend: welke datum
// Smartschool in die lijst geeft (wanneer je het schreef of wanneer het
// vertrekt), bepaalt alleen waar het in het gesprek staat. Wat nog in die map
// staat, is per definitie nog niet weg.
function ingepland(draad) {
  return (draad && draad.berichten || []).some((b) => b.box === "scheduled");
}

// De datum van een gesprek in de lijst: die van het nieuwste bericht dat er al
// is. Een ingepland bericht draagt het moment waarop het vertrekt; telde dat
// mee, dan stond zijn gesprek tot dan bovenaan, onder de kop Later. Staat er
// niets anders in (een nieuw bericht dat je inplande), dan wel die datum.
function lijstDatum(draad) {
  const b = [...draad.berichten].reverse().find((x) => x.box !== "scheduled") || draad.laatste;
  return (b && b.datum) || "";
}

// Het eerste ingeplande bericht van een gesprek: dat vertrekt eerst.
function eersteIngepland(draad) {
  return draad.berichten.find((b) => b.box === "scheduled") || null;
}

// Het nieuwste bericht dat echt verstuurd of ontvangen is: beantwoorden en
// doorsturen gaan daarover, niet over een concept of een ingepland bericht
// dat erachter staat.
function laatsteVerstuurd(berichten) {
  return [...berichten].reverse().find((b) => b.box !== "draft" && b.box !== "scheduled") || berichten[berichten.length - 1];
}

// ---------- bijwerken zonder alles opnieuw ----------
//
// Smartschool geeft per aanroep vijftig berichten, geen paging. Verversen is
// daarom: de nieuwste vijftig opnieuw vragen (op datum, aflopend) en die
// samenvoegen met wat er al was. Wat nieuwer is dan de oudste van die
// vijftig en er niet meer bij staat, is weg (verwijderd, verplaatst,
// verstuurd uit Gepland); wat ouder is, blijft. Een pagina met minder dan
// vijftig is de hele map. Deelt een volle pagina niets met wat er was, dan
// kunnen er meer dan vijftig nieuwe zijn: `gat`, en dan moet de map opnieuw
// diep gelezen worden.
const sleutelVan = (b) => b.box + b.id + b.map;
function voegSamen(oud, pagina, grootte = 50) {
  const nieuw = new Set(pagina.map(sleutelVan));
  const vol = pagina.length >= grootte;
  const grens = vol ? pagina.reduce((m, b) => (String(b.datum || "") < m ? String(b.datum || "") : m), "\uffff") : null;
  const blijft = vol ? oud.filter((b) => !nieuw.has(sleutelVan(b)) && !(String(b.datum || "") > grens)) : [];
  const gat = vol && oud.length > 0 && !oud.some((b) => nieuw.has(sleutelVan(b)));
  return { berichten: [...blijft, ...pagina], gat };
}

// ---------- onthouden in het tabblad ----------
//
// De koppen van wat al binnen is, in sessionStorage: ga je in hetzelfde
// tabblad terug naar Berichten, dan staat de lijst er meteen en wordt alleen
// het nieuwste ververst. Alleen koppen (geen inhoud van berichten), alleen dit
// tabblad, weg als je het sluit. `wie` is de naam uit de pagina: meldt een
// ander zich aan in hetzelfde tabblad, dan wordt het niet gebruikt.
const GEHEUGEN_VERSIE = 1;
const GEHEUGEN_UREN = 12;
const VELDEN = ["id", "box", "map", "van", "foto", "onderwerp", "datum", "ongelezen", "bijlage", "beantwoord", "doorgestuurd", "vlag", "antwoordbaar", "ontvangersGelezen"];
function naarGeheugen({ wie, nu, mappen, rollen }) {
  const uit = { v: GEHEUGEN_VERSIE, wie, tijd: Number(nu), mappen: {}, rollen: [] };
  for (const [k, st] of mappen) {
    if (!st.berichten.length) continue;
    uit.mappen[k] = { diep: !!st.diep, berichten: st.berichten.map((b) => Object.fromEntries(VELDEN.filter((v) => b[v] !== undefined).map((v) => [v, b[v]]))) };
  }
  for (const [k, r] of rollen || []) if (r && r.rol && r.rol !== "onbekend") uit.rollen.push([k, r]);
  return JSON.stringify(uit);
}
// Geeft {mappen: {sleutel: {diep, berichten}}, rollen: [[k, r]]}, of null.
function uitGeheugen(tekst, wie, nu) {
  if (!tekst || !wie) return null;
  try {
    const g = JSON.parse(tekst);
    if (!g || g.v !== GEHEUGEN_VERSIE || g.wie !== wie || !g.mappen) return null;
    const leeftijd = Number(nu) - Number(g.tijd);
    if (!(leeftijd >= 0 && leeftijd < GEHEUGEN_UREN * 36e5)) return null;
    return { mappen: g.mappen, rollen: Array.isArray(g.rollen) ? g.rollen : [] };
  } catch (_) {
    return null;
  }
}

const DradenLogica = {
  maakDraden, normOnderwerp, deelnemers, GAT_DAGEN, datumGroep, naamSleutel, rolVan, bevatVraag, ingepland, eersteIngepland, lijstDatum, laatsteVerstuurd,
  voegSamen, sleutelVan, naarGeheugen, uitGeheugen,
};
if (typeof module !== "undefined") module.exports = DradenLogica;
if (typeof globalThis !== "undefined") globalThis.DradenLogica = DradenLogica;
