// Krijtje, Reserveren: alles wat zonder pagina kan. Getest door
// test/reserveren.test.cjs.
(function (g) {
  const lijst = (x) => (Array.isArray(x) ? x : Object.values(x || {}));
  const heeft = (x, k) => !!x && !Array.isArray(x) && k in x;

  // De oude dispatcher wil XML in CDATA. "]]>" mag daar niet heel in staan.
  function opdracht(actie, params) {
    const cdata = (v) => `<![CDATA[${String(v).split("]]>").join("]]]]><![CDATA[>")}]]>`;
    const p = Object.entries(params).map(([k, v]) => `<param name="${k}">${cdata(v)}</param>`).join("");
    return `<request><command><subsystem>reservation</subsystem><action>${actie}</action><params>${p}</params></command></request>`;
  }

  // Dagantwoord van `createnew` in opzoekbare vorm.
  function dag(data) {
    return {
      data, iso: data.editDate, unix: data.date, uren: lijst(data.times),
      geblokkeerd: new Set(lijst(data.blockItems)),
      mijn: new Set([...lijst(data.exiItemsOwnOther), ...lijst(data.exiItemsOwn)]),
      ander: new Set(lijst(data.exiItemsOther)),
    };
  }

  const voorbij = (d, uur, nu) => d.iso < nu.iso || (d.iso === nu.iso && uur.endHour <= nu.tijd);

  // Waarom kan je dit item die dag niet reserveren: defect, te vroeg, te laat? "" = het kan.
  function gesloten(d, item) {
    const ding = `${item.ssID}_${item.itemID}`;
    const bron = ["brokenblocks", "minadvblocks", "maxadvblocks"].find((b) => heeft(d.data[b], ding));
    return bron ? d.data[bron][ding].text || "Niet reserveerbaar" : "";
  }

  // Ligt die dag te ver vooruit? Dan de eerste dag waarop je wel kan reserveren.
  function vanaf(d, item) {
    const ding = `${item.ssID}_${item.itemID}`, max = d.data.maxadvblocks;
    if (heeft(d.data.brokenblocks, ding) || !heeft(max, ding)) return "";
    const dagen = parseInt(max[ding].days, 10);
    if (!dagen) return "";
    const [j, m, dg] = d.iso.split("-").map(Number);
    return iso(new Date(j, m - 1, dg - dagen));
  }

  // Is er dan geen school? De Vlaamse schoolvakanties en vrije dagen, volgens de
  // vaste regels. Facultatieve dagen kiest elke school zelf; die staan er niet in.
  function vakantie(dagIso) {
    const [j, m, dg] = dagIso.split("-").map(Number), DAG = 86400000;
    const op = (jr, mnd, d) => Date.UTC(jr, mnd - 1, d), dag = op(j, m, dg);
    const weekdag = (t) => (new Date(t).getUTCDay() + 6) % 7; // 0 = maandag
    const maandag = (t) => t - weekdag(t) * DAG;
    const weken = (begin, n) => dag >= begin && dag < begin + n * 7 * DAG;
    const a = j % 19, b = Math.floor(j / 100), c = j % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const r = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
    const pasen = op(j, Math.floor(r / 31), (r % 31) + 1);
    if (m === 7 || m === 8) return "zomervakantie";
    const nov = op(j, 11, 1);
    if (weken(weekdag(nov) === 6 ? nov + DAG : maandag(nov), 1)) return "herfstvakantie";
    for (const jr of [j - 1, j]) {
      const kerst = op(jr, 12, 25);
      if (weken(weekdag(kerst) > 4 ? maandag(kerst) + 7 * DAG : maandag(kerst), 2)) return "kerstvakantie";
    }
    if (weken(pasen - 48 * DAG, 1)) return "krokusvakantie";
    const april = op(j, 4, 1), eerste = april + ((7 - weekdag(april)) % 7) * DAG;
    if (weken(pasen < april ? pasen + DAG : pasen > op(j, 4, 15) ? pasen - 13 * DAG : eerste, 2)) return "paasvakantie";
    const vrij = [pasen + DAG, pasen + 39 * DAG, pasen + 40 * DAG, pasen + 50 * DAG, op(j, 5, 1), op(j, 11, 11)];
    return vrij.includes(dag) ? "vrije dag" : "";
  }

  // Hetzelfde lesuur op een andere dag. De nummers kunnen verschillen van de
  // ene periode van het schooljaar tot de andere, de naam en het uur niet.
  const zelfdeUur = (d, uur) => d.uren.find((u) => String(u.hourID) === String(uur.hourID))
    || d.uren.find((u) => (u.detdesc || u.title) === (uur.detdesc || uur.title));

  // De aaneengesloten uren rond `uur` die in `blokken` staan, als indexen in d.uren.
  function reeks(d, item, uur, blokken) {
    const van = (n) => !!d.uren[n] && blokken.has(`${item.ssID}_${item.itemID}_${d.uren[n].hourID}`);
    let a = d.uren.findIndex((u) => String(u.hourID) === String(uur.hourID));
    if (!van(a)) return [];
    let b = a;
    while (van(a - 1)) a--;
    while (van(b + 1)) b++;
    return Array.from({ length: b - a + 1 }, (_, n) => a + n);
  }

  // De klassen waaraan je dan lesgeeft, uit de Planner. Een les telt mee als ze
  // minstens de helft van het lesuur duurt.
  function klassen(elementen, dagIso, uur) {
    const min = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    const a = min(uur.startHour), b = min(uur.endHour), uit = new Set();
    for (const e of lijst(elementen)) {
      if (!/^planned-(lessons|placeholders)$/.test(e.plannedElementType)) continue;
      const p = e.period || {};
      if (p.wholeDay || String(p.dateTimeFrom).slice(0, 10) !== dagIso) continue;
      const samen = Math.min(b, min(p.dateTimeTo.slice(11))) - Math.max(a, min(p.dateTimeFrom.slice(11)));
      if (samen * 2 < b - a) continue;
      for (const g of lijst((e.participants || {}).groups)) uit.add(g.name);
    }
    return [...uit];
  }

  // Het nummer van de collega, uit de knop "Bericht sturen" van Smartschool.
  const ontvanger = (html) => { const m = /sendMsg\('(\d+)',\s*'(\d+)'/.exec(String(html || "")); return m && { userID: m[1], ssID: m[2] }; };

  // "Jill DE SMET" -> "Jill"
  const voornaam = (n) => { const w = String(n || "").split(" "), k = w.findIndex((x) => x.length > 1 && x === x.toUpperCase()); return k > 0 ? w.slice(0, k).join(" ") : w[0]; };

  // Wat is er met één uur van één item? Een blok heet {ssID}_{itemID}_{hourID}.
  // `nu` = { iso, tijd: "HH:MM:SS" }.
  function toestand(d, item, uur, nu) {
    const blok = `${item.ssID}_${item.itemID}_${uur.hourID}`;
    if (d.mijn.has(blok)) return { soort: "mijn", blok };
    const reden = gesloten(d, item);
    if (reden) return { soort: "dicht", blok, reden };
    if (d.geblokkeerd.has(blok)) return { soort: "blok", blok, reden: "Geblokkeerd door de school" };
    const meer = heeft(d.data.capacityItems, blok) && +d.data.capacityItems[blok] > 0;
    if (d.ander.has(blok) && !meer) return { soort: "ander", blok };
    if (voorbij(d, uur, nu)) return { soort: "voorbij", blok };
    if (!meer) return { soort: "vrij", blok };
    const av = +(heeft(d.data.avcapacity, blok) ? d.data.avcapacity : d.data.capacityItems)[blok];
    return av > 0 ? { soort: "vrij", blok, rest: av } : { soort: "ander", blok };
  }

  // Hoeveel uren mag je van dit item op één dag? 0 = geen grens.
  const grens = (d, item) => {
    const k = `${item.ssID}_${item.itemID}`;
    return heeft(d.data.maxblocks, k) ? +d.data.maxblocks[k] || 0 : 0;
  };

  // ["5e uur", "6e uur", "avond"] -> "5e uur, 6e uur en avond"
  const opsomming = (w) => (w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} en ${w[w.length - 1]}`);

  // "Lena Peeters - Voorbeeldschool" -> "Lena Peeters"
  const naam = (by) => { const s = String(by || ""), i = s.lastIndexOf(" - "); return i > 0 ? s.slice(0, i) : s; };

  // "Lena PEETERS" -> "LP", "Bram DE SMET" -> "BDS"
  const initialen = (n) => String(n || "").split(/[\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase()).join("").slice(0, 3);

  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;

  // De groepen kolommen: de categorieën, met de favorieten er eventueel links voor.
  // Een favoriet staat dan niet nog eens in zijn eigen categorie.
  function indeling(cats, favorieten, vooraan) {
    const fav = (i) => vooraan && favorieten.has(`${i.ssID}_${i.itemID}`);
    const alle = cats.flatMap((c) => lijst(c.items));
    return [
      { sleutel: "favorieten", naam: "★ Favorieten", items: alle.filter(fav) },
      ...cats.map((c) => ({ sleutel: `${c.ssID}_${c.categoryID}`, naam: c.name, items: lijst(c.items).filter((i) => !fav(i)) })),
    ].filter((c) => c.items.length);
  }

  // De lijst voor `savefavoriteswindow` met één favoriet erbij of eraf. `vakjes`
  // zijn de aankruisvakjes van het venster Mijn favorieten: { id, aan, groep },
  // met id "item_77_101" of "cat_77_1" en groep "77_1".
  function favorietenlijst(vakjes, id, aan) {
    const gekozen = new Set(vakjes.filter((x) => x.aan).map((x) => x.id));
    const vakje = vakjes.find((x) => x.id === id);
    if (!vakje) return null;
    // Een aangekruiste categorie staat voor al haar items: eerst uitschrijven.
    if (gekozen.delete(`cat_${vakje.groep}`)) {
      for (const x of vakjes) if (x.groep === vakje.groep && x.id.startsWith("item_")) gekozen.add(x.id);
    }
    if (aan) gekozen.add(id); else gekozen.delete(id);
    return [...gekozen].map((x) => x + "|").join("");
  }

  // Het icoon van een item, zoals Smartschool het nummert.
  const ICONEN = { 101: "house_blue", 102: "flatbuilding", 103: "compasses", 104: "compress", 105: "hammer2", 201: "laptop_black", 202: "workstation_black", 203: "printer5", 204: "camera2", 205: "camcorder", 206: "presentation_screen_piechart", 207: "headset", 208: "transistor_radio", 209: "cd", 210: "film", 211: "violin", 212: "beamer", 301: "potion_yellow", 302: "palette2", 303: "smartphone", 304: "medical_bag", 305: "schoolbord", 306: "book_blue", 307: "books", 308: "calculator", 309: "drawing_utensils", 310: "megaphone", 311: "car_monovolume_orange", 401: "apple", 402: "banana", 403: "die", 404: "basketball", 405: "bullet_ball_red", 406: "bullet_ball_grey", 407: "bullet_ball_green", 408: "bullet_ball_blue", 409: "bullet_ball_yellow", 410: "gamepad", 411: "tablet", 501: "trolley", 502: "suitcase_grey", 503: "cable_usb_vga_hdmi", 504: "speaker_hifi", 505: "theatre", 601: "classroom_blue", 602: "classroom_green", 603: "classroom_yellow", 604: "classroom_red", 605: "classroom_grey", 612: "house_green", 613: "house_yellow", 614: "house_red", 615: "house_grey", 616: "soccer_field", 617: "basketbal_field", 618: "bycicle_orange", 619: "traffic_cone", 620: "spoon_fork", 621: "coffee_cup", 622: "bankcard" };
  const icoon = (nr) => ICONEN[nr] || "";

  const L = { vakantie, vanaf, zelfdeUur, reeks, klassen, ontvanger, voornaam, initialen, gesloten, voorbij, favorietenlijst, icoon, indeling, opdracht, dag, toestand, grens, opsomming, naam, iso, lijst };
  if (typeof module !== "undefined" && module.exports) module.exports = L;
  else g.KrijtjeReserveren = L;
})(globalThis);
