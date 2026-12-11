// Herinnering: wat geen DOM en geen netwerk nodig heeft.
//
//   - wie in een uploadmap nog niets indiende: de leden van het vak (de
//     module Studiegenoten) min wie in de boom van de Uploadzone bestanden
//     heeft;
//   - de voorgestelde tekst;
//   - de stappen van Smartschools eigen opstelvenster: de verborgen velden
//     lezen, een ontvanger toevoegen, tellen, het formulier versturen.
//
// Puur, zodat het in node te testen is (test/herinnering.test.cjs).
(() => {
  "use strict";

  const vergelijk = (a, b) => String(a || "").localeCompare(String(b || ""), "nl", { numeric: true, sensitivity: "base" });

  // ---------- wie ----------
  //
  // Een leerling in de boom van de Uploadzone: `user_<uploadmap>-<userID>-<0>-<ssID>`
  // (gelezen op 2026-12-11). userID en ssID zijn dezelfde als in Studiegenoten.
  function boomLeerling(id) {
    const m = String(id || "").match(/^user_\d+-(\d+)-\d+-(\d+)$/);
    return m ? { userId: m[1], ss: m[2], sleutel: m[2] + ":" + m[1] } : null;
  }

  // Het icoon van een leerling in de boom: met een vierkantje
  // (user_uni_square_blue, _red als er iets nieuws is) heeft hij bestanden
  // ingediend; zonder (user_uni) toont Smartschool hem alleen omdat de map
  // "toon standaard alle leerlingen" heeft. Een ander icoon: onbekend (null),
  // dan kijkt de UI het na op de pagina van de leerling.
  function heeftBestanden(icoon) {
    const naam = String(icoon || "").split("/").pop();
    if (/^user_uni_square_[a-z]+(_\d+x\d+)?\.(png|svg)$/.test(naam)) return true;
    if (/^user_uni(_\d+x\d+)?\.(png|svg)$/.test(naam)) return false;
    return null;
  }

  // GET /classmates/api/v1/courses/<ssID>/<courseID>/overview geeft
  // { teachers, classTitulars, studentGroups: [{ name, type: "class" |
  // "individuals", members: [{ userId, platformId, displayName }] }] }.
  // Een leerling kan in meer dan één groep staan: de eerste telt.
  function leden(overzicht) {
    const uit = new Map();
    for (const g of (overzicht && overzicht.studentGroups) || []) {
      const klas = (g && g.name) || (g && g.type === "individuals" ? "Andere leerlingen" : "Zonder klas");
      for (const m of (g && g.members) || []) {
        if (!m || m.userId == null || m.platformId == null) continue;
        const sleutel = m.platformId + ":" + m.userId;
        if (!uit.has(sleutel)) uit.set(sleutel, { sleutel, userId: String(m.userId), ss: String(m.platformId), naam: String(m.displayName || "").trim(), klas });
      }
    }
    return [...uit.values()];
  }

  // Per klas: wie nog niets indiende. `ingediend`: de sleutels van wie in de
  // boom minstens één bestand heeft. Een uploadmap kent geen doelgroep, dus
  // staan standaard alleen de klassen aan waarin al iemand iets indiende;
  // heeft nog niemand iets ingediend, dan alle klassen.
  function klassen(lijst, ingediend) {
    const per = new Map();
    for (const l of lijst) {
      if (!per.has(l.klas)) per.set(l.klas, { klas: l.klas, leden: 0, ingediend: 0, ontbreekt: [] });
      const k = per.get(l.klas);
      k.leden++;
      if (ingediend.has(l.sleutel)) k.ingediend++;
      else k.ontbreekt.push(l);
    }
    const uit = [...per.values()].sort((a, b) => vergelijk(a.klas, b.klas));
    const iemand = uit.some((k) => k.ingediend > 0);
    for (const k of uit) {
      k.ontbreekt.sort((a, b) => vergelijk(a.naam, b.naam));
      k.aan = k.ontbreekt.length > 0 && (!iemand || k.ingediend > 0);
    }
    return uit;
  }

  // ---------- wat ----------

  function voorstel(map) {
    const naam = String(map || "").trim() || "de uploadmap";
    return {
      onderwerp: `Herinnering: ${naam}`,
      tekst: `Dag,\n\nIn de Uploadzone staat voor "${naam}" nog niets van jou. ` +
        "Wil je je werk zo snel mogelijk indienen?\n\nGroeten",
    };
  }

  // Zoals Smartschools editor het zelf maakt: een alinea per lege regel.
  function alsHtml(tekst) {
    const veilig = String(tekst || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return veilig.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
      .map((x) => "<p>" + x.replace(/\n/g, "<br>") + "</p>").join("");
  }

  // ---------- Smartschools opstelvenster ----------
  //
  // Zo doet het venster ?module=Messages&file=composeMessage&composeType=0 het
  // zelf (compose-built.js, gelezen op 2026-12-11):
  //   1. de pagina laden: verborgen velden, waaronder uniqueUsc, de sleutel van
  //      dit ene venster;
  //   2. per ontvanger POST ?module=Messages&file=searchUsers&function=addUserToSelected
  //      (id, typeId=users, type=0 voor "Aan", parentNodeId, ssid, userlt, uniqueUsc);
  //   3. POST ?module=Messages&file=searchUsers&function=countUsers geeft
  //      {"amountTo":1,"amountCc":0,"amountBcc":0};
  //   4. het formulier posten met send=send.
  // Krijtje stuurt elke leerling een eigen bericht: niemand ziet wie nog meer
  // een herinnering kreeg, en voor het versturen telt Krijtje na dat er precies
  // één ontvanger is.

  const ONTSNAP = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" };
  const ontsnap = (t) => String(t || "").replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e) => ONTSNAP[e]);

  function verborgenVelden(html) {
    const uit = {};
    for (const m of String(html || "").matchAll(/<input\b[^>]*>/gi)) {
      const tag = m[0];
      if (!/type\s*=\s*["']?hidden/i.test(tag)) continue;
      const naam = tag.match(/\bname\s*=\s*["']([^"']*)["']/i);
      if (!naam || !naam[1]) continue;
      const waarde = tag.match(/\bvalue\s*=\s*["']([^"']*)["']/i);
      uit[naam[1]] = ontsnap(waarde ? waarde[1] : "");
    }
    return uit;
  }

  function ontvanger(l, uniqueUsc) {
    return new URLSearchParams({
      id: String(l.userId), typeId: "users", type: "0", parentNodeId: "insertSearchFieldContainer_0_0",
      ssid: String(l.ss), userlt: "0", uniqueUsc: String(uniqueUsc),
    }).toString();
  }

  function telling(json) {
    let j = json;
    if (typeof j === "string") { try { j = JSON.parse(j); } catch (_) { return null; } }
    if (!j || typeof j !== "object") return null;
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);
    const t = { aan: n(j.amountTo), cc: n(j.amountCc), bcc: n(j.amountBcc) };
    return Object.values(t).some(Number.isNaN) ? null : t;
  }
  const preciesEen = (t) => !!t && t.aan === 1 && t.cc === 0 && t.bcc === 0;

  // De velden van het formulier, zoals het venster ze zelf post.
  function verstuurVelden(verborgen, onderwerp, tekst) {
    const v = verborgen || {};
    if (!v.uniqueUsc) throw new Error("het opstelvenster gaf geen sleutel (uniqueUsc)");
    if (String(v.composeAction || "0") !== "0" || String(v.origMsgID || "0") !== "0") {
      throw new Error("het opstelvenster is geen nieuw bericht");
    }
    return {
      encryptedSender: v.encryptedSender || "", send: "send",
      origMsgID: "0", composeAction: "0",
      randomDir: v.randomDir || "", uniqueUsc: v.uniqueUsc,
      showTab: v.showTab || "tab1Container", delFile: v.delFile || "0",
      msgFormSelectedTab: v.msgFormSelectedTab || "", sendDate: v.sendDate || "",
      searchField0: "", searchField1: "", searchField2: "", searchField3: "", searchField4: "", searchField5: "",
      subject: String(onderwerp || "").trim(), copyToLVS: "dontCopyToLVS",
      templatedesc: "", message: alsHtml(tekst), bcc: v.bcc || "0",
    };
  }

  // Na het versturen sluit Smartschool het venster; gaat er iets mis, dan
  // komt het formulier terug. Staat het formulier er nog, dan is het niet weg.
  const verstuurd = (html) => !/name\s*=\s*["']subject["']/i.test(String(html || ""));

  const Herinnering = { boomLeerling, heeftBestanden, leden, klassen, voorstel, alsHtml, verborgenVelden, ontvanger, telling, preciesEen, verstuurVelden, verstuurd };
  if (typeof module !== "undefined") module.exports = Herinnering;
  if (typeof globalThis !== "undefined") globalThis.KrijtjeHerinnering = Herinnering;
})();
