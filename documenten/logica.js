// Documentenverkenner: wat geen DOM en geen netwerk nodig heeft.
//
// De module Documenten van een vak is een oude, server-gerenderde module.
// Alles wat we weten, lezen we uit drie pagina's:
//
//   - de beheerpagina van een map (/Documents/Admin/Index/...): één
//     `<li itemID="...">` per item, in de volgorde van de map;
//   - het formulier "nieuwe map" (/Documents/Map/Index/.../parentID/...): de
//     keuzelijst `parentID` daarin is de hele mappenboom van het vak, in
//     volgorde en met inspringing per niveau;
//   - de formulieren om iets te bewerken, die verkenner.js zelf uitleest.
//
// Puur, zodat het in node te testen is (test/documenten.test.cjs).

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", raquo: "»" };

function ontsnap(t) {
  return String(t || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (heel, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : heel;
    }
    return Object.prototype.hasOwnProperty.call(ENT, e.toLowerCase()) ? ENT[e.toLowerCase()] : heel;
  });
}

const zonderTags = (t) => String(t || "").replace(/<[^>]*>/g, "");
const schoon = (t) => ontsnap(zonderTags(t)).replace(/ /g, " ").replace(/\s+/g, " ").trim();

// Waar zijn we? Ook zonder parentID in de url (dan is het de bovenste map).
function plaats(pad) {
  const m = String(pad || "").match(/^\/Documents\/Admin\/Index\/courseID\/(\d+)(?:\/parentID\/(\d+))?\/ssID\/(\d+)/);
  return m ? { course: m[1], map: m[2] || "0", ss: m[3] } : null;
}

// ---------- de inhoud van een map ----------
//
// Per rij:
//   - de naam staat in de link `smsc_cm_link`; bij een bestand zit daar nog
//     een tweede <a> in voor de downloadpijl, dus stop bij de eerste geneste tag;
//   - een map linkt door naar Admin/Index, een bestand naar Wopi of Download;
//   - zichtbaarheid: `class="ico visible"` of `class="ico not_visible"`. Match
//     op de hele klasse: zoek je naar "visible", dan matcht "not_visible" ook.
function rijen(html) {
  const uit = [];
  const stukken = String(html || "").split(/<li itemID="(\d+)"/);
  for (let i = 1; i < stukken.length; i += 2) {
    const id = stukken[i];
    // Alleen tot het einde van deze rij: na de laatste volgt de rest van de pagina.
    const rij = stukken[i + 1].split(/<\/li>/)[0];
    const naamM = rij.match(/class="smsc_cm_link[^"]*"[^>]*>([\s\S]{0,400}?)(?:<a |<\/a>)/);
    const zicht = rij.match(/class="ico (not_visible|visible)"/);
    const mime = rij.match(/\/smsc\/img\/mime_([a-z0-9_]+)\//i);
    const map = /href="\/Documents\/Admin\/Index\/courseID\//.test(rij);
    // Openen: een gewone link (Wopi), of bij een html-document een window.open.
    const open = rij.match(/href="(\/Documents\/Wopi\/[^"]+)"/) ||
      rij.match(/window\.open\('(\/Documents\/Download\/Index\/[^']+)'/);
    const download = rij.match(/href="(\/Documents\/Download\/Index\/[^"]+)"/);
    // Het bewerkformulier verschilt per soort: Map/Index voor een map,
    // Upload/Index voor een geüpload bestand, File/Index voor een html-document.
    const bewerk = rij.match(/class="ico edit"[^>]*window\.location='([^']+)'/);
    const van = rij.match(/class="from">([^<]*)</);
    const tot = rij.match(/class="until">([^<]*)</);
    const datum = (m) => { const t = m ? schoon(m[1]) : ""; return t === "-" ? "" : t; };
    uit.push({
      id,
      naam: naamM ? schoon(naamM[1]) : "",
      map,
      // null: geen knop, dus geen rechten om het te veranderen.
      zichtbaar: zicht ? zicht[1] === "visible" : null,
      mime: map ? "folder" : (mime ? mime[1].toLowerCase() : ""),
      open: open ? ontsnap(open[1]) : "",
      download: download ? ontsnap(download[1]) : "",
      bewerk: bewerk ? ontsnap(bewerk[1]) : "",
      van: datum(van),
      tot: datum(tot),
    });
  }
  return uit;
}

// Een echte mappagina draagt altijd `actionUrls`, ook als ze leeg is. De
// foutpagina "geen toegang" komt met HTTP 200 en zonder.
const isMappagina = (html) => /actionUrls/.test(html || "") && /<ul id="list"/.test(html || "");

// ---------- de mappenboom ----------
//
// Uit de keuzelijst `parentID` van het formulier "nieuwe map":
//   <option value="0" selected>Top</option>
//   <option value="543554" >&raquo;&nbsp;Aanbevelingsystemen</option>
//   <option value="608326" >&nbsp;&nbsp;&nbsp;&nbsp;&raquo;&nbsp;Submap</option>
// Vier harde spaties per niveau voor de »; volgorde is die van de boom.
function boomUitKeuzelijst(html) {
  const sel = String(html || "").match(/<select[^>]*name="parentID"[^>]*>([\s\S]*?)<\/select>/);
  if (!sel) return null;
  const wortel = { id: "0", naam: "Documenten", ouder: null, kinderen: [], diepte: 0 };
  const alle = new Map([["0", wortel]]);
  const stapel = [wortel];
  const re = /<option[^>]*value="(\d+)"[^>]*>([^<]*)/g;
  let m;
  while ((m = re.exec(sel[1]))) {
    if (m[1] === "0") continue;
    const ruw = ontsnap(m[2]);
    const voor = ruw.split("»")[0];
    const diepte = Math.floor((voor.match(/ /g) || []).length / 4) + 1;
    const naam = ruw.slice(ruw.indexOf("»") + 1).replace(/ /g, " ").trim();
    while (stapel.length > diepte) stapel.pop();
    const ouder = stapel[stapel.length - 1];
    const knoop = { id: m[1], naam, ouder: ouder.id, kinderen: [], diepte };
    ouder.kinderen.push(knoop);
    alle.set(knoop.id, knoop);
    stapel.push(knoop);
  }
  return { wortel, alle };
}

// De keten van de wortel tot en met deze map.
function pad(boom, id) {
  const uit = [];
  let k = boom && boom.alle.get(String(id));
  while (k) { uit.unshift(k); k = k.ouder == null ? null : boom.alle.get(k.ouder); }
  return uit;
}

// Ligt `doel` in (of is het) `map`? Dan kan je map niet naar doel.
function ligtIn(boom, doel, map) {
  return pad(boom, doel).some((k) => k.id === String(map));
}

// ---------- formulieren zoals jQuery ze verstuurt ----------
//
// `$.param` op { selection: [knoop], id: [..], courseid, ssid }:
//   selection[0][id]=..&id[]=1&id[]=2&courseid=..
// Booleans worden `true`/`false` (Python schrijft `True`, en dat komt niet aan).
// Geneste lijsten en objecten in de knoop (children, classes) laten we weg:
// de server leest alleen de gewone velden.
function jqParam(obj) {
  const p = new URLSearchParams();
  const waarde = (v) => (v === true ? "true" : v === false ? "false" : v == null ? "" : String(v));
  for (const [k, v] of Object.entries(obj)) {
    if (Array.isArray(v)) {
      v.forEach((x, i) => {
        if (x && typeof x === "object") {
          for (const [k2, v2] of Object.entries(x)) {
            if (v2 && typeof v2 === "object") continue;
            p.append(`${k}[${i}][${k2}]`, waarde(v2));
          }
        } else p.append(`${k}[]`, waarde(x));
      });
    } else if (v && typeof v === "object") {
      for (const [k2, v2] of Object.entries(v)) {
        if (v2 && typeof v2 === "object") continue;
        p.append(`${k}[${k2}]`, waarde(v2));
      }
    } else p.append(k, waarde(v));
  }
  return p;
}

// `$("#list").sortable("serialize")` op id="row_{docID}": row[]=1&row[]=2.
function volgordeBody(ids) {
  const p = new URLSearchParams();
  for (const id of ids) p.append("row[]", String(id));
  return p;
}

// Items `weg` verhuizen naar plaats `voor` (een id, of null voor achteraan),
// en de nieuwe volgorde teruggeven.
function herschik(ids, weg, voor) {
  const set = new Set(weg.map(String));
  const rest = ids.map(String).filter((i) => !set.has(i));
  const geschoven = ids.map(String).filter((i) => set.has(i));
  let pos = voor == null ? rest.length : rest.indexOf(String(voor));
  if (pos < 0) pos = rest.length;
  rest.splice(pos, 0, ...geschoven);
  return rest;
}

// ---------- antwoorden ----------

// Zichtbaarheid: `1_{docID}` = nu zichtbaar, `0_{docID}` = nu verborgen, `NA` = geen rechten.
function zichtAntwoord(t) {
  const m = String(t || "").trim().match(/^([01])_(\d+)$/);
  return m ? { zichtbaar: m[1] === "1", id: m[2] } : null;
}

// Verplaatsen: `2;{id}_{id}` gelukt, `2;0` mislukt, `NA...` geen rechten.
function verplaatsAntwoord(t) {
  const s = String(t || "").trim().replace(/^"|"$/g, "");
  if (!s || s.startsWith("NA")) return { gelukt: false, reden: "geen rechten" };
  const [soort, rest] = s.split(";");
  if (soort !== "2" || !rest || rest === "0") return { gelukt: false, reden: "Smartschool weigerde het" };
  return { gelukt: true, ids: rest.split("_").filter(Boolean) };
}

// Kopiëren: `1;...` gelukt (`1;RELOAD` laat de pagina herladen), `1;0`
// mislukt, `NA...` geen rechten.
function kopieerAntwoord(t) {
  const s = String(t || "").trim().replace(/^"|"$/g, "");
  if (!s || s.startsWith("NA")) return { gelukt: false, reden: "geen rechten" };
  const [soort, rest] = s.split(";");
  if (soort !== "1" || !rest || rest === "0") return { gelukt: false, reden: "Smartschool weigerde het" };
  return { gelukt: true };
}

// Verwijderen: het docID terug is gelukt.
const verwijderd = (t, id) => String(t || "").trim() === String(id);

// ---------- uploaden ----------

// De naam in de lijst: de bestandsnaam zonder extensie, zoals een leerkracht
// hem meestal intikt. Het echte bestand houdt zijn naam.
function weergavenaam(bestand) {
  const n = String(bestand || "").split(/[\\/]/).pop();
  const punt = n.lastIndexOf(".");
  return (punt > 0 ? n.slice(0, punt) : n).trim() || n;
}

// Van een platte lijst { pad: ["map", "sub"], bestand } naar wat er moet
// gebeuren: eerst de mappen (ouder voor kind), dan de bestanden. Een lege map
// is een item met een pad en zonder bestand.
function uploadPlan(items) {
  const mappen = [];
  const gezien = new Set();
  for (const it of items) {
    for (let i = 1; i <= it.pad.length; i++) {
      const sleutel = it.pad.slice(0, i).join("/");
      if (gezien.has(sleutel)) continue;
      gezien.add(sleutel);
      mappen.push({ sleutel, ouder: it.pad.slice(0, i - 1).join("/"), naam: it.pad[i - 1] });
    }
  }
  const bestanden = items.filter((it) => it.bestand).map((it) => ({ map: it.pad.join("/"), bestand: it.bestand }));
  return { mappen, bestanden };
}

// Een gesleepte map van de computer recursief uitlezen (FileSystemEntry van
// `webkitGetAsEntry`). Een lege map komt mee als pad zonder bestand.
async function itemsUitEntries(entries) {
  const uit = [];
  const lees = async (e, pad) => {
    if (e.isFile) {
      uit.push({ pad, bestand: await new Promise((ok, nok) => e.file(ok, nok)) });
      return;
    }
    const lezer = e.createReader();
    const alle = [];
    // readEntries geeft een map in stukken (100 per keer in Chrome).
    for (;;) {
      const deel = await new Promise((ok, nok) => lezer.readEntries(ok, nok));
      if (!deel.length) break;
      alle.push(...deel);
    }
    const hierPad = [...pad, e.name];
    if (!alle.length) uit.push({ pad: hierPad, bestand: null });
    for (const k of alle) await lees(k, hierPad);
  };
  for (const e of entries) await lees(e, []);
  return uit;
}

function grootte(n) {
  if (!Number.isFinite(n)) return "";
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return Math.round(n / 1024) + " kB";
  return (n / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}

const DocLogica = {
  ontsnap, schoon, plaats, rijen, isMappagina, boomUitKeuzelijst, pad, ligtIn,
  jqParam, volgordeBody, herschik, zichtAntwoord, verplaatsAntwoord, kopieerAntwoord, verwijderd,
  weergavenaam, uploadPlan, itemsUitEntries, grootte,
};
if (typeof module !== "undefined") module.exports = DocLogica;
if (typeof globalThis !== "undefined") globalThis.DocLogica = DocLogica;
