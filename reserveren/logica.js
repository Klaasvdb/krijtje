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

  // Wat is er met één uur van één item? Een blok heet {ssID}_{itemID}_{hourID}.
  // `nu` = { iso, tijd: "HH:MM:SS" }.
  function toestand(d, item, uur, nu) {
    const ding = `${item.ssID}_${item.itemID}`, blok = `${ding}_${uur.hourID}`;
    if (d.mijn.has(blok)) return { soort: "mijn", blok };
    for (const bron of ["brokenblocks", "minadvblocks", "maxadvblocks"]) {
      if (heeft(d.data[bron], ding)) return { soort: "dicht", blok, reden: d.data[bron][ding].text };
    }
    if (d.geblokkeerd.has(blok)) return { soort: "blok", blok, reden: "Geblokkeerd door de school" };
    const meer = heeft(d.data.capacityItems, blok) && +d.data.capacityItems[blok] > 0;
    if (d.ander.has(blok) && !meer) return { soort: "ander", blok };
    if (voorbij(d, uur, nu)) return { soort: "dicht", blok, reden: "Voorbij" };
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

  const L = { indeling, opdracht, dag, toestand, grens, opsomming, naam, iso, lijst };
  if (typeof module !== "undefined" && module.exports) module.exports = L;
  else g.KrijtjeReserveren = L;
})(globalThis);
