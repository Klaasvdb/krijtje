// Krijtje, Aanwezigheid: een Windows-melding bij het begin van elk lesuur.
//
// "Is iedereen aanwezig bij 4B? Behalve An Peeters (gewettigd afwezig)."
// Ja vult het uurregister in, Nee opent het afwezigheidsscherm.
//
// Krijtje hoeft geen enkele schooltijd te kennen. Het afwezigheidsmodule zegt
// zelf welk lesuur nu loopt (Photoview/getconfig geeft activeHourID), en de
// pseudoklas "Uit Planner" (classID -2) geeft de klas die je op dit moment
// lesgeeft. Geen les: dan antwoordt de server met een errorMessage.
//
// Twee lagen, en het verschil telt:
//   uurregister   code 1 Aanwezig, 3 Afwezig, per lesuur, door de vakleerkracht
//   dagdeelcode   70, 71, 479, ... per voor- of namiddag, door het secretariaat
// Class/getClass geeft de ene OF de andere: zonder partOfDay de uurrijen, met
// partOfDay am/pm de dagdeelrijen. We vragen dus twee keer.
//
// Wat we schrijven, gaat via Class/savePupilsPresences, de weg die de
// fotoweergave zelf gebruikt. Wie al een uurrij heeft, blijft onaangeroerd:
// dat is de beslissing van een mens (een collega, of jij net zelf).

const AANWEZIG = 1, AFWEZIG = 3;
const GEEN_AFWEZIGHEID = new Set([70, 497]); // officieel Aanwezig, Te laat
const ICOON = "iconen/icoon-128.png";

const vandaag = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Alleen een echte Smartschool: het adres komt uit de opslag, en het
// achtergrondproces stuurt er je aanmelding (cookies) naartoe.
function schoolAdres(waarde) {
  let u;
  try { u = new URL(String(waarde || "")); } catch (_) { return null; }
  if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
  if (!/^[a-z0-9-]+\.smartschool\.be$/i.test(u.hostname)) return null;
  return u.origin;
}

// De school voor de melding: die je in het menu vastzette, anders de school
// die je het laatst opende. `meer`: je werkt in meer dan één school; dan staat
// de school in de melding, zodat je ziet over welke het gaat.
async function instellingen() {
  const s = await chrome.storage.local.get({ school: null, schoolVast: null, scholen: [], aanwezigheid: true, gemeld: {} });
  const school = schoolAdres(s.schoolVast) || schoolAdres(s.school);
  const meer = (Array.isArray(s.scholen) ? s.scholen : []).filter(schoolAdres).length > 1;
  return { ...s, school, meer };
}

// jQuery-serialisatie: {a: [{b: 1}]} wordt a[0][b]=1.
function plat(waarde, sleutel = "", uit = new URLSearchParams()) {
  if (waarde && typeof waarde === "object") {
    for (const [k, v] of Object.entries(waarde)) plat(v, sleutel ? `${sleutel}[${k}]` : k, uit);
  } else if (waarde !== undefined) {
    uit.append(sleutel, waarde === null ? "" : String(waarde));
  }
  return uit;
}

async function post(school, pad, velden, ruw) {
  const doe = () => fetch(`${school}/Presence/${pad}`, {
    method: "POST", credentials: "include",
    headers: { "X-Requested-With": "XMLHttpRequest", "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
    body: ruw ? new URLSearchParams(ruw) : plat(velden),
  });
  let r = await doe();
  // Zonder eerst /Presence te openen in dezelfde sessie, geeft elk antwoord 401.
  if (r.status === 401) {
    await fetch(`${school}/Presence`, { credentials: "include" });
    r = await doe();
  }
  if (r.status === 401 || r.status === 403) throw new AfgemeldFout();
  if (!r.ok) throw new Error(`HTTP ${r.status} op ${pad}`);
  const tekst = await r.text();
  try { return JSON.parse(tekst); } catch (_) { throw new AfgemeldFout(); }
}
class AfgemeldFout extends Error { constructor() { super("niet aangemeld bij Smartschool"); } }

function klasfoto(school, hourID, datum, dagdeel, classID = -2) {
  return post(school, "Class/getClass", {
    classID, hourID, startDate: datum, official: 0, partOfDay: dagdeel || "",
    includeClass: 1, includePupils: true, includePupilPhoto: false,
    currentPupilsOnly: true, includePresences: true, includeDefault: true,
  });
}

// De klas van een leerling of van het antwoord. De vorm van "Uit Planner" is
// nog niet tijdens een echte les gezien; daarom kijken we op meer plekken.
const klasVan = (p, foto) => p.groupID ?? p.classID ?? p.class?.groupID ?? foto.class?.groupID ?? foto.classID ?? null;
const klasnaam = (foto) => {
  const namen = new Set();
  for (const p of foto.pupils || []) { const n = p.className ?? p.classname ?? p.class?.name; if (n) namen.add(n); }
  if (!namen.size && foto.class?.name) namen.add(foto.class.name);
  return [...namen].join("/") || "je klas";
};

// Wat er dit uur zou gebeuren, zonder iets te schrijven.
async function plan(school) {
  const datum = vandaag();
  const cfg = await post(school, "Photoview/getconfig", { classID: -2, date: datum });
  const hourID = cfg && cfg.activeHourID;
  if (!hourID || cfg.activeDate !== datum) return { les: false, reden: "geen lopend lesuur" };

  const foto = await klasfoto(school, hourID, datum);
  if (!foto || foto.errorMessage || !(foto.pupils || []).length) {
    return { les: false, hourID, datum, reden: (foto && foto.errorMessage) || "geen leerlingen" };
  }
  const blok = (foto.hourBlocks || []).find((h) => Number(h.hourID) === Number(hourID));
  const dagdeel = (blok && blok.partOfDay) || "am";
  const uurnaam = blok ? (blok.title || `${blok.shortdesc}e uur`) : "dit lesuur";

  // Tweede aanroep: de officiele codes van dit dagdeel.
  const officieel = new Map();
  try {
    const dd = await klasfoto(school, hourID, datum, dagdeel);
    for (const p of dd.pupils || []) {
      const rij = (p.presence || []).find((r) => !r.deleteStatus && r.partOfDay === dagdeel);
      if (rij && rij.codeID != null) officieel.set(p.userID, { code: Number(rij.codeID), naam: rij.code?.name || rij.code?.printname || "" });
    }
  } catch (_) { /* zonder officiele codes vragen we niets: zie hieronder */ }

  const leerlingen = (foto.pupils || []).map((p) => {
    const levend = (p.presence || []).filter((r) => !r.deleteStatus);
    // presenceID is de eis: een lege plek geeft met includeDefault een
    // voorstelrij terug die er bijna hetzelfde uitziet, zonder presenceID.
    const uurrij = levend.find((r) => r.presenceID && Number(r.hourID) === Number(hourID) && r.partOfDay === "none");
    const off = officieel.get(p.userID);
    const afwezig = off && !GEEN_AFWEZIGHEID.has(off.code);
    return { userID: p.userID, movementID: p.movementID, naam: p.name, klas: klasVan(p, foto),
             wordt: afwezig ? AFWEZIG : AANWEZIG, reden: afwezig ? off.naam : "", staatAl: !!uurrij };
  });
  return {
    les: true, datum, hourID, dagdeel, uurnaam, klas: klasnaam(foto),
    mag: !!foto.saveIsAllowed, officieelGelezen: officieel.size > 0 || (foto.pupils || []).length === 0,
    leerlingen,
    teSchrijven: leerlingen.filter((l) => !l.staatAl),
    gewettigd: leerlingen.filter((l) => l.wordt === AFWEZIG),
  };
}

async function schrijf(school, p) {
  const doelen = p.teSchrijven.filter((l) => l.movementID != null && l.klas != null);
  if (doelen.length !== p.teSchrijven.length) throw new Error("niet elke leerling heeft een klas; vul het zelf in");
  // Per klas een aanroep: een lesuur kan twee klassen bevatten (4A/4B).
  const perKlas = new Map();
  for (const l of doelen) { if (!perKlas.has(l.klas)) perKlas.set(l.klas, []); perKlas.get(l.klas).push(l); }
  let geschreven = 0; const fouten = [];
  for (const [klas, lijst] of perKlas) {
    const pupils = lijst.map((l) => ({
      userID: l.userID, movementID: l.movementID,
      presence: [{ presenceDate: p.datum, studentID: l.userID, hourID: p.hourID, partOfDay: "none",
                   codeID: l.wordt, aliasID: null, motivation: "", deleteStatus: 0, movementID: l.movementID }],
    }));
    const a = await post(school, "Class/savePupilsPresences", null, { classID: String(klas), pupils: JSON.stringify(pupils) });
    const f = (a && a.errors) || [];
    fouten.push(...f);
    geschreven += lijst.length - f.length;
  }
  return { geschreven, fouten };
}

// ---------- de ronde ----------

const sleutel = (datum, hourID) => `aanwezig:${datum}:${hourID}`;

async function ronde({ handmatig = false } = {}) {
  const st = await instellingen();
  if (!st.school || (!st.aanwezigheid && !handmatig)) return { stil: "uit of geen school" };
  const nu = new Date();
  if (!handmatig && (nu.getDay() === 0 || nu.getDay() === 6 || nu.getHours() < 7 || nu.getHours() >= 18)) return { stil: "buiten de schooluren" };

  let p;
  try { p = await plan(st.school); } catch (e) { return { stil: e.message }; }
  if (!p.les) return { stil: p.reden };
  const k = sleutel(p.datum, p.hourID);
  if (st.gemeld[k] && !handmatig) return { stil: "al gevraagd" };

  // Gemeld = gezien, ook als we niets vragen: anders kijkt elke minuut opnieuw.
  const gemeld = Object.fromEntries(Object.entries(st.gemeld).filter(([x]) => x.split(":")[1] === p.datum));
  gemeld[k] = Date.now();
  await chrome.storage.local.set({ gemeld });

  if (!p.teSchrijven.length) return { stil: "stond al ingevuld" };
  if (!p.mag) return { stil: "Smartschool laat hier niet registreren" };

  await chrome.storage.session.set({ [k]: p });
  const gw = p.gewettigd.map((l) => l.naam + (l.reden ? ` (${l.reden.toLowerCase()})` : ""));
  const bericht = !p.officieelGelezen
    ? "De officiële afwezigheden konden niet gelezen worden. Vul het zelf in."
    : gw.length ? `Behalve ${gw.join(", ")}: gewettigd afwezig.` : "Niemand is gewettigd afwezig.";
  await chrome.notifications.create(k, {
    type: "basic", iconUrl: ICOON, requireInteraction: true, priority: 2,
    title: `Iedereen aanwezig bij ${p.klas}?`,
    message: bericht,
    contextMessage: `${p.uurnaam} · ${st.meer ? new URL(st.school).hostname.split(".")[0] + " · " : ""}Krijtje`,
    buttons: p.officieelGelezen ? [{ title: "Ja, registreren" }, { title: "Nee, zelf invullen" }] : [{ title: "Afwezigheden openen" }],
  });
  return { gevraagd: p.klas, hourID: p.hourID, teSchrijven: p.teSchrijven.length, gewettigd: p.gewettigd.length };
}

async function openAfwezigheden() {
  const { school } = await instellingen();
  if (school) chrome.tabs.create({ url: `${school}/Presence` });
}

async function antwoord(id, knop) {
  if (!id.startsWith("aanwezig:")) return;
  chrome.notifications.clear(id);
  const p = (await chrome.storage.session.get(id))[id];
  if (!p || knop !== 0 || !p.officieelGelezen) return openAfwezigheden();
  const { school } = await instellingen();
  try {
    // Opnieuw lezen vlak voor het schrijven: intussen kan iemand (jij) het
    // uur al ingevuld hebben, en dan slaan we die leerlingen over.
    const vers = await plan(school);
    if (!vers.les || vers.hourID !== p.hourID) throw new Error("het lesuur is intussen voorbij");
    if (!vers.teSchrijven.length) return; // stond al ingevuld: niets te melden
    const r = await schrijf(school, vers);
    if (r.fouten.length) throw new Error(`${r.fouten.length} niet bewaard`);
    // Gelukt: geen tweede melding. De vraag die verdwijnt, is de bevestiging.
  } catch (e) {
    chrome.notifications.create(id + ":fout", {
      type: "basic", iconUrl: ICOON, requireInteraction: true, priority: 2,
      title: `Aanwezigheid niet bewaard (${p.klas})`, message: e.message, buttons: [{ title: "Afwezigheden openen" }],
    });
  }
}

export function start() {
  chrome.alarms.get("aanwezigheid", (a) => { if (!a) chrome.alarms.create("aanwezigheid", { periodInMinutes: 1 }); });
  chrome.alarms.onAlarm.addListener((a) => { if (a.name === "aanwezigheid") ronde(); });
  chrome.notifications.onButtonClicked.addListener((id, knop) => {
    if (id.endsWith(":fout")) { chrome.notifications.clear(id); return openAfwezigheden(); }
    antwoord(id, knop);
  });
  chrome.notifications.onClicked.addListener((id) => {
    if (id.startsWith("aanwezig:")) { chrome.notifications.clear(id); openAfwezigheden(); }
  });
  chrome.runtime.onMessage.addListener((m, _z, stuur) => {
    if (m && m.soort === "aanwezigheid-nu") { ronde({ handmatig: true }).then(stuur, (e) => stuur({ stil: e.message })); return true; }
  });
}
export { plan, ronde, antwoord, schrijf, schoolAdres }; // voor de tests
