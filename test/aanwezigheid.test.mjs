// node test/aanwezigheid.test.mjs
// Verzonnen leerlingen; de vormen komen uit het afwezigheidsmodule.
import assert from "node:assert";

const opslag = { local: { school: "https://proef.smartschool.be", aanwezigheid: true, gemeld: {} }, session: {} };
const meldingen = []; const tabs = []; const posts = [];
const opslagApi = (w) => ({
  get: async (d) => { if (typeof d === "string") return { [d]: opslag[w][d] }; return { ...(d || {}), ...opslag[w] }; },
  set: async (o) => { Object.assign(opslag[w], o); },
});
globalThis.chrome = {
  storage: { local: opslagApi("local"), session: opslagApi("session") },
  notifications: { create: async (id, o) => meldingen.push({ id, ...o }), clear: () => {} },
  tabs: { create: (o) => tabs.push(o.url) },
};

const vandaag = new Date(); const D = `${vandaag.getFullYear()}-${String(vandaag.getMonth() + 1).padStart(2, "0")}-${String(vandaag.getDate()).padStart(2, "0")}`;
const lln = (dagdeel) => [
  { userID: 11, movementID: 1, name: "Lien Aerts", groupID: 500, className: "4B",
    presence: dagdeel ? [{ partOfDay: "am", codeID: 479, code: { name: "Doktersattest" }, deleteStatus: 0 }] : [] },
  { userID: 12, movementID: 2, name: "Tom Smets", groupID: 500, className: "4B",
    presence: dagdeel ? [] : [{ hourID: 262, partOfDay: "none", doSave: 1, code: {} }] }, // voorstelrij, geen presenceID
  { userID: 13, movementID: 3, name: "Sara Janssens", groupID: 501, className: "4C",
    presence: dagdeel ? [{ partOfDay: "am", codeID: 70, deleteStatus: 0 }] : [{ presenceID: 9, hourID: 262, partOfDay: "none", codeID: 1, deleteStatus: 0 }] },
];
let les = true;
globalThis.fetch = async (url, o = {}) => {
  const pad = url.split("/Presence/")[1];
  const body = o.body ? Object.fromEntries(new URLSearchParams(o.body)) : {};
  let a;
  if (pad === "Photoview/getconfig") a = { activeHourID: 262, activeDate: D };
  else if (pad === "Class/getClass") a = les ? { saveIsAllowed: true, hourBlocks: [{ hourID: 262, shortdesc: 3, title: "3e uur", partOfDay: "am" }], pupils: lln(body.partOfDay) }
                                            : { errorMessage: "U geeft momenteel geen les.", pupils: [] };
  else if (pad === "Class/savePupilsPresences") { posts.push(body); a = { errors: [] }; }
  else a = {};
  return { ok: true, status: 200, text: async () => JSON.stringify(a) };
};

const { plan, ronde, antwoord, schoolAdres } = await import("../aanwezigheid/achtergrond.js");

// 1. Het plan: Lien gewettigd afwezig, Tom te schrijven, Sara stond er al.
const p = await plan("https://proef.smartschool.be");
assert.equal(p.les, true);
assert.equal(p.klas, "4B/4C");
assert.deepEqual(p.gewettigd.map((l) => l.naam), ["Lien Aerts"]);
assert.deepEqual(p.teSchrijven.map((l) => l.naam), ["Lien Aerts", "Tom Smets"]);

// 2. De ronde vraagt het, met de juiste tekst, en een tweede ronde zwijgt.
const r = await ronde({ handmatig: true });
assert.equal(r.gevraagd, "4B/4C");
assert.equal(meldingen.length, 1);
assert.equal(meldingen[0].title, "Iedereen aanwezig bij 4B/4C?");
assert.match(meldingen[0].message, /Behalve Lien Aerts \(doktersattest\)/);
assert.equal(meldingen[0].buttons.length, 2);
assert.match((await ronde()).stil, /al gevraagd|buiten de schooluren/); // nooit een tweede melding

// 3. Ja schrijft alleen wie nog leeg stond, per klas, Lien als afwezig.
await antwoord(meldingen[0].id, 0);
assert.equal(posts.length, 1, "alleen klas 500 had iets te schrijven");
assert.equal(posts[0].classID, "500");
const geschreven = JSON.parse(posts[0].pupils);
assert.deepEqual(geschreven.map((x) => [x.userID, x.presence[0].codeID, x.presence[0].hourID, x.presence[0].partOfDay]),
  [[11, 3, 262, "none"], [12, 1, 262, "none"]]);
assert.equal(meldingen.length, 1, "geen bevestiging bij succes");

// 4. Nee opent het afwezigheidsscherm, en schrijft niets.
await antwoord(meldingen[0].id, 1);
assert.equal(tabs[0], "https://proef.smartschool.be/Presence");
assert.equal(posts.length, 1);

// 5. Geen les: geen melding.
les = false; opslag.local.gemeld = {};
assert.match((await ronde({ handmatig: true })).stil, /geen les/);
assert.equal(meldingen.length, 1);

// Veiligheid: alleen een echte Smartschool krijgt je aanmelding.
assert.equal(schoolAdres("https://proef.smartschool.be"), "https://proef.smartschool.be");
assert.equal(schoolAdres("https://proef.smartschool.be/Presence"), "https://proef.smartschool.be");
assert.equal(schoolAdres("http://proef.smartschool.be"), null);
assert.equal(schoolAdres("https://smartschool.be.kwaad.example"), null);
assert.equal(schoolAdres("https://kwaad.example/proef.smartschool.be"), null);
assert.equal(schoolAdres("https://a.b.smartschool.be"), null);
assert.equal(schoolAdres("https://proef.smartschool.be:8443"), null);
assert.equal(schoolAdres(null), null);
const vorige = opslag.local.school; opslag.local.school = "https://kwaad.example"; opslag.local.gemeld = {};
const posts0 = posts.length;
assert.match((await ronde({ handmatig: true })).stil, /geen school/);
assert.equal(posts.length, posts0);
opslag.local.school = vorige;

console.log("aanwezigheid: alle tests geslaagd");

// Twee scholen: de vastgezette school krijgt de melding, en de melding zegt welke.
{
  les = true;
  const gevraagd = [];
  const oud = globalThis.fetch;
  globalThis.fetch = async (url, o) => { gevraagd.push(new URL(url).origin); return oud(url, o); };
  Object.assign(opslag.local, { school: "https://tweede.smartschool.be", scholen: ["https://tweede.smartschool.be", "https://proef.smartschool.be"],
    schoolVast: "https://proef.smartschool.be", gemeld: {} });
  meldingen.length = 0;
  await ronde({ handmatig: true });
  assert.ok(gevraagd.length && gevraagd.every((o) => o === "https://proef.smartschool.be"), gevraagd);
  assert.match(meldingen.at(-1).contextMessage, /proef/);
  // Een vervalste vastgezette school telt niet: dan de laatst geopende.
  Object.assign(opslag.local, { schoolVast: "https://kwaad.example", gemeld: {} });
  gevraagd.length = 0;
  await ronde({ handmatig: true });
  assert.ok(gevraagd.every((o) => o === "https://tweede.smartschool.be"), gevraagd);
  globalThis.fetch = oud;
  console.log("ok  twee scholen: vastgezet, en in de melding");
}

