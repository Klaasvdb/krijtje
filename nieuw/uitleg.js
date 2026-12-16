// Krijtje: de inhoud van "Nieuw in Krijtje", per scherm.
//
// Per functie (de sleutel van KrijtjeAan): een titel, een editie en een paar
// stappen. Elke stap heeft een kop, een korte tekst en een prentje: een kleine
// nabootsing van het scherm (html met de bouwstenen uit nieuw.css) en een film,
// een lijst van [ms, actie, ...] die nieuw.js afspeelt en herhaalt.
//
// Acties: ["muis", x, y] (x in %, y in px), ["klik", sel?], ["aan"|"uit", sel]
// (de klasse is-aan), ["+"|"-", sel, klasse], ["naar", sel, [x, y]] (x of y
// mag null zijn), ["typ", sel, tekst], ["tekst", sel, tekst].
// <i class="kn-ico" data-svg="..."> krijgt een symbool van Smartschool zelf.
//
// Verander je wat er in een uitleg staat omdat de functie veranderde? Verhoog
// dan de editie: wie de vorige zag, krijgt de nieuwe één keer te zien.
// Namen in de prentjes zijn verzonnen.

const KrijtjeUitleg = (() => {
  // ---------- hulpjes om prentjes te bouwen ----------
  const raam = (stijl, binnen = "", extra = "") => `<div class="kn-raam ${extra}" style="${stijl}">${binnen}</div>`;
  const balk = (tekst) => `<div class="kn-balk">${tekst}</div>`;
  const lijnen = (...breed) => breed.map((b) => `<i class="kn-lijn" style="width:${b}%"></i>`).join("");
  const rij = (binnen, extra = "", stijl = "") => `<div class="kn-rij ${extra}" style="${stijl}">${binnen}</div>`;
  const t = (tekst, extra = "") => `<span class="kn-t ${extra}">${tekst}</span>`;
  const lijn = (breed) => `<i class="kn-lijn" style="flex:none;width:${breed}px"></i>`;
  const knop = (tekst, extra = "", id = "") => `<span ${id ? `id="${id}" ` : ""}class="kn-knop ${extra}">${tekst}</span>`;
  const ico = (svg, maat = 14) => `<i class="kn-ico" data-svg="${svg}" style="display:inline-block;flex:none;width:${maat}px;height:${maat}px;background:center/contain no-repeat"></i>`;
  const map = ico("folder/folder_24x24.svg");
  const op = (x, y, binnen, extra = "", id = "") => `<div ${id ? `id="${id}" ` : ""}class="kn-a ${extra}" style="left:${x}%;top:${y}px">${binnen}</div>`;
  const menu = (x, y, items, id) => `<div id="${id}" class="kn-menu kn-pop" style="left:${x}%;top:${y}px">${items.map((i) => `<div>${i}</div>`).join("")}</div>`;
  // Een rooster van vakjes voor Reserveren: kol x rij, met per vakje een soort.
  const rooster = (soorten, extra = () => "") => {
    const kop = ["Lokaal 12", "Lokaal 14", "Beamer", "Laptopkar"].map((n, k) => op(20 + k * 19, 8, t(n, "kn-vet"))).join("")
      + [1, 2, 3, 4, 5].map((u) => op(5, 30 + (u - 1) * 30, t(u + "e uur", "kn-grijs"), "", `uur${u}`)).join("");
    let cellen = "";
    soorten.forEach((r, ri) => [...r].forEach((s, ki) => {
      const cls = s === "b" ? " kn-cel--bezet" : s === "m" ? " kn-cel--mijn" : "";
      cellen += `<div id="c${ki}${ri}" class="kn-cel${cls} ${extra(ki, ri)}" style="left:${19 + ki * 19}%;top:${26 + ri * 30}px;width:17%;height:24px"></div>`;
    }));
    return kop + cellen;
  };

  const uitleg = {
    // ===================== Gesprekken =====================
    gesprekken: {
      titel: "Gesprekken", editie: 2,
      stappen: [
        {
          kop: "Je berichten als gesprekken",
          tekst: "Postvak in, Verzonden en In ontwerp komen samen, per onderwerp. Zo lees je een heel gesprek in één keer, het nieuwste bericht bovenaan.",
          prent: {
            html: raam("left:52%;top:30px;width:44%;height:150px", balk("Ouderavond · 3 berichten"), "kn-in", ).replace('class="kn-raam ', 'id="g-draad" class="kn-raam ')
              + raam("left:6%;top:20px;width:34%;height:40px", balk("Postvak in") + lijnen(70), "kn-beweeg").replace('class="kn-raam', 'id="g-a" class="kn-raam')
              + raam("left:8%;top:80px;width:34%;height:40px", balk("Verzonden") + lijnen(55), "kn-beweeg").replace('class="kn-raam', 'id="g-b" class="kn-raam')
              + raam("left:5%;top:140px;width:34%;height:40px", balk("In ontwerp") + lijnen(80), "kn-beweeg").replace('class="kn-raam', 'id="g-c" class="kn-raam')
              + `<span id="g-teller" class="kn-a kn-knop kn-knop--hoofd kn-pop" style="left:90%;top:22px">3</span>`,
            film: [[700, "aan", "#g-draad"], [900, "naar", "#g-a", [57, 56]], [1150, "naar", "#g-b", [57, 98]], [1400, "naar", "#g-c", [57, 140]], [2300, "aan", "#g-teller"]],
          },
        },
        {
          kop: "Te beantwoorden staat bovenaan",
          tekst: "Wat jou bij naam aanspreekt en nog geen antwoord kreeg, staat bovenaan de lijst. Een vraag zet het hoger; het kruisje haalt het weg. Plande je al een antwoord in, dan staat het er niet meer bij en zie je Ingepland.",
          prent: {
            html: raam("left:18%;top:12px;width:64%;height:176px",
              op(0, 4, t("&nbsp;&nbsp;Te beantwoorden", "kn-vet kn-grijs"))
              + `<div id="g2-vak" class="kn-a kn-licht" style="left:4px;right:4px;top:22px;height:24px;border-radius:4px"></div>`
              + rij(t("Nieuwsbrief december", "kn-grijs") + "<i class='kn-lijn'></i>", "kn-a", "left:0;right:0;top:56px")
              + rij(t("Vraag over de taak?", "kn-vet") + "<i class='kn-lijn'></i>" + `<span id="g2-label" class="kn-knop kn-pop">Aan jou</span>`, "kn-a kn-beweeg", "left:0;right:0;top:78px").replace('class="kn-rij', 'id="g2-r2" class="kn-rij')
              + rij(t("Sportdag", "kn-grijs") + "<i class='kn-lijn'></i>", "kn-a kn-beweeg", "left:0;right:0;top:100px").replace('class="kn-rij', 'id="g2-r3" class="kn-rij')
              + rij(t("Rapportvergadering", "kn-grijs") + "<i class='kn-lijn'></i>", "kn-a kn-beweeg", "left:0;right:0;top:122px").replace('class="kn-rij', 'id="g2-r4" class="kn-rij')
              + rij(t("Toetsenrooster", "kn-grijs") + "<i class='kn-lijn'></i>", "kn-a", "left:0;right:0;top:144px")),
            film: [[600, "aan", "#g2-vak"], [900, "naar", "#g2-r2", [null, 23]], [1400, "naar", "#g2-r3", [null, 78]], [1400, "naar", "#g2-r4", [null, 100]], [2200, "aan", "#g2-label"]],
          },
        },
        {
          kop: "Antwoorden staat bovenaan elk bericht",
          tekst: "Beantwoorden, Beantwoord allen en Doorsturen staan meteen onder de kop van het bericht. Ze openen het opstelvenster in de pagina zelf.",
          prent: {
            html: raam("left:3%;top:12px;width:62%;height:176px", balk("Ouderavond")
              + rij(t("Van: An Peeters", "kn-grijs"))
              + `<div style="display:flex;gap:4px;padding:6px 8px">${knop("Beantwoorden", "", "g3-knop")}${knop("Beantwoord allen")}${knop("Doorsturen")}</div>`
              + lijnen(90, 80, 85, 60, 75))
              + raam("left:50%;top:8px;width:47%;height:184px", balk("Re: Ouderavond")
                + `<div style="display:flex;gap:3px;padding:4px 8px">${knop("<b>B</b>")}${knop("<i>I</i>")}${knop("<u>U</u>")}${knop("≡")}</div>`
                + `<div id="g3-typ" class="kn-caret" style="padding:4px 8px;min-height:16px"></div>` + lijnen(40, 70, 55), "kn-schuif").replace('class="kn-raam', 'id="g3-paneel" class="kn-raam'),
            film: [[300, "muis", 12, 68], [1200, "klik", "#g3-knop"], [1400, "aan", "#g3-paneel"], [2300, "typ", "#g3-typ", "Dag An, ik kom graag!"]],
          },
        },
        {
          kop: "Rechtsklik voor alles",
          tekst: "Rechtsklik op een gesprek of op de kop van een bericht: beantwoorden, verplaatsen, markeren, opslaan in Mijn documenten, verwijderen.",
          prent: {
            html: raam("left:6%;top:12px;width:52%;height:176px", balk("Postvak in")
              + rij(t("Ouderavond", "kn-vet") + "<i class='kn-lijn'></i>")
              + rij(t("Sportdag") + "<i class='kn-lijn'></i>", "kn-licht", "").replace('class="kn-rij', 'id="g4-r" class="kn-rij')
              + rij(t("Toetsenrooster") + "<i class='kn-lijn'></i>") + rij(t("Nieuwsbrief") + "<i class='kn-lijn'></i>") + rij(t("Rapport") + "<i class='kn-lijn'></i>"))
              + menu(36, 66, ["Openen", "Beantwoorden", "Doorsturen", "Verplaatsen naar…", "Markeren", "Opslaan in Mijn documenten", "Verwijderen"], "g4-menu"),
            film: [[300, "muis", 30, 62], [1200, "klik"], [1250, "aan", "#g4-r"], [1400, "aan", "#g4-menu"], [2400, "muis", 40, 98]],
          },
        },
        {
          kop: "De schakelaar linksboven",
          tekst: "Met de schakelaar Gesprekken linksboven wissel je tussen gesprekken en de gewone lijst van Smartschool.",
          prent: {
            html: op(4, 10, `${t("Gesprekken", "kn-vet")} <i id="g5-s" class="kn-schakel is-aan"></i>`)
              + `<div id="g5-v" class="kn-a" style="left:4%;top:38px;width:92%;height:150px">`
              + `<div class="kn-wissel-a kn-a" style="inset:0">${raam("left:0;top:0;width:40%;height:150px", balk("Gesprekken") + rij(t("Ouderavond (3)", "kn-vet")) + rij(t("Sportdag (2)")) + rij(t("Rapport (4)")))}${raam("left:43%;top:0;width:57%;height:150px", balk("Ouderavond") + lijnen(90, 70) + "<div style='height:8px'></div>" + lijnen(80, 60, 85))}</div>`
              + `<div class="kn-wissel-b kn-a" style="inset:0">${raam("left:0;top:0;width:100%;height:150px", balk("Postvak in") + rij(t("Re: Ouderavond") + "<i class='kn-lijn'></i>") + rij(t("Sportdag") + "<i class='kn-lijn'></i>") + rij(t("Ouderavond") + "<i class='kn-lijn'></i>") + rij(t("Re: Rapport") + "<i class='kn-lijn'></i>") + rij(t("Re: Sportdag") + "<i class='kn-lijn'></i>"))}</div></div>`,
            film: [[300, "muis", 24, 16], [1100, "klik"], [1150, "uit", "#g5-s"], [1150, "aan", "#g5-v"], [3100, "klik"], [3150, "aan", "#g5-s"], [3150, "uit", "#g5-v"]],
          },
        },
      ],
    },

    // ===================== Berichten schrijven in het venster =====================
    opstellen: {
      titel: "Berichten schrijven", editie: 1,
      stappen: [
        {
          kop: "Geen pop-ups meer",
          tekst: "Een nieuw bericht, een antwoord of een doorgestuurd bericht schrijf je in de pagina zelf, in een paneel naast je mappen.",
          prent: {
            html: raam("left:2%;top:8px;width:23%;height:184px", balk("Berichten") + rij(t("Postvak in")) + rij(t("Verzonden")) + rij(t("In ontwerp")) + rij(t("Archief")))
              + `<span id="b1-plus" class="kn-a kn-knop kn-plus" style="left:20%;top:12px">+</span>`
              + raam("left:27%;top:8px;width:71%;height:184px", balk("Postvak in") + lijnen(90, 80, 85, 70, 90, 75, 60))
              + raam("left:27%;top:8px;width:71%;height:184px", balk("Nieuw bericht")
                + rij(t("Aan:", "kn-grijs") + `<span id="b1-aan" class="kn-t"></span>`) + rij(t("Onderwerp:", "kn-grijs"))
                + `<div style="display:flex;gap:3px;padding:4px 8px">${knop("<b>B</b>")}${knop("<i>I</i>")}${knop("<u>U</u>")}${knop("•≡")}${knop("Bijlagen")}</div>` + lijnen(60, 75, 40), "kn-schuif").replace('class="kn-raam', 'id="b1-p" class="kn-raam'),
            film: [[300, "muis", 22, 20], [1100, "klik", "#b1-plus"], [1300, "aan", "#b1-p"], [2300, "typ", "#b1-aan", "An Peeters"]],
          },
        },
        {
          kop: "Opmaakknoppen",
          tekst: "Vet, cursief, onderlijnd, kleur, lijsten, links en tabellen: het is het echte opstelvenster van Smartschool, met alles erop en eraan.",
          prent: {
            html: raam("left:10%;top:12px;width:80%;height:176px",
              `<div style="display:flex;gap:3px;padding:6px 8px;border-bottom:1px solid var(--bp-border-default,#ccc)">${knop("<b>B</b>", "", "b2-b")}${knop("<i>I</i>")}${knop("<u>U</u>")}${knop("A")}${knop("•≡", "", "b2-li")}${knop("🔗")}</div>`
              + `<div class="kn-a kn-licht" id="b2-sel" style="left:10px;top:42px;width:60%;height:12px;border-radius:2px"></div>`
              + `<i id="b2-l1" class="kn-lijn kn-a" style="left:8px;top:41px;width:60%;margin:3px 2px"></i>`
              + `<div class="kn-a" style="left:0;right:0;top:64px">${[70, 55, 62].map((b, i) => `<div style="display:flex;align-items:center"><i class="kn-pop b2-bol" style="margin-left:10px;font-style:normal">•</i><i class="kn-lijn" style="width:${b}%"></i></div>`).join("")}</div>`
              + `<div class="kn-a" style="left:0;right:0;top:130px">${lijnen(85, 50)}</div>`),
            film: [[300, "muis", 40, 52], [900, "aan", "#b2-sel"], [1500, "muis", 13.5, 26], [2200, "klik", "#b2-b"], [2300, "aan", "#b2-l1"], [2300, "uit", "#b2-sel"], [3000, "muis", 33.5, 26], [3700, "klik", "#b2-li"], [3800, "aan", ".b2-bol"]],
          },
        },
        {
          kop: "Een concept schrijf je meteen verder",
          tekst: "Klik op een concept in In ontwerp, of op Verder schrijven in Gesprekken, en je zit meteen in je bericht.",
          prent: {
            html: raam("left:2%;top:8px;width:28%;height:184px", balk("Berichten") + rij(t("Postvak in")) + rij(t("Verzonden")) + rij(t("In ontwerp", "kn-vet"), "kn-licht is-aan"))
              + raam("left:32%;top:8px;width:66%;height:184px", balk("In ontwerp")
                + rij(t("Re: Sportdag", "kn-vet") + "<i class='kn-lijn'></i>" + knop("Concept"), "kn-licht").replace('class="kn-rij', 'id="b3-r" class="kn-rij')
                + rij(t("Uitstap mei") + "<i class='kn-lijn'></i>" + knop("Concept")))
              + raam("left:32%;top:8px;width:66%;height:184px", balk("Re: Sportdag")
                + `<div style="display:flex;gap:3px;padding:4px 8px">${knop("<b>B</b>")}${knop("<i>I</i>")}${knop("<u>U</u>")}${knop("Opslaan als concept")}${knop("Versturen", "kn-knop--hoofd")}</div>`
                + `<div style="padding:4px 8px">Dag iedereen, de sportdag gaat door op vrijdag.<br><span id="b3-typ" class="kn-caret"></span></div>`, "kn-schuif").replace('class="kn-raam', 'id="b3-p" class="kn-raam'),
            film: [[300, "muis", 46, 32], [1100, "klik"], [1150, "aan", "#b3-r"], [1500, "aan", "#b3-p"], [2400, "typ", "#b3-typ", "Breng je sportkledij mee!"]],
          },
        },
        {
          kop: "Bijlage vergeten?",
          tekst: "Schrijf je over een bijlage zonder er een toe te voegen, dan vraagt Versturen eerst of dat klopt.",
          prent: {
            html: raam("left:8%;top:8px;width:84%;height:184px", balk("Nieuw bericht")
              + rij(t("Aan:", "kn-grijs") + t("4EW1")) + rij(t("Onderwerp:", "kn-grijs") + t("Planning"))
              + `<div style="padding:6px 8px"><span id="b4-typ" class="kn-caret"></span></div>`
              + op(78, 152, knop("Versturen", "kn-knop--hoofd", "b4-knop")))
              + `<div id="b4-vraag" class="kn-raam kn-pop" style="left:26%;top:52px;width:48%;padding:8px 10px;box-shadow:var(--bp-shadow-overlay,0 4px 10px rgba(0,0,0,.3))">`
              + `<div class="kn-vet" style="font-size:11px">Bijlage vergeten?</div><div class="kn-grijs" style="margin:3px 0 8px">Je schrijft over een bijlage, maar er is er geen.</div>`
              + `<div style="display:flex;gap:4px;justify-content:flex-end">${knop("Toch versturen")}${knop("Bijlage toevoegen", "kn-knop--hoofd")}</div></div>`,
            film: [[200, "typ", "#b4-typ", "Zie bijlage voor de planning."], [1900, "muis", 85, 168], [2700, "klik", "#b4-knop"], [2850, "aan", "#b4-vraag"]],
          },
        },
      ],
    },

    // ===================== Afdrukcentrum op één scherm =====================
    afdrukdienst: {
      titel: "Afdrukcentrum", editie: 2,
      stappen: [
        {
          kop: "Een afdrukopdracht op één scherm",
          tekst: "De + opent één venster met alles samen: een of meer bestanden, voor wie, printinstelling en leverdatum. Met de schakelaar Krijtje linksboven krijg je Smartschools eigen drie stappen terug.",
          prent: {
            html: op(3, 8, `${t("Krijtje", "kn-vet")} <i class="kn-schakel is-aan"></i>`)
              + `<span id="a1-plus" class="kn-a kn-knop kn-plus" style="left:3%;top:32px">+</span>`
              + raam("left:12%;top:30px;width:84%;height:160px", lijnen(80, 60, 70, 50, 75, 65))
              + `<div id="a1-v" class="kn-raam kn-pop" style="left:18%;top:10px;width:66%;height:182px;padding:6px 0;box-shadow:var(--bp-shadow-overlay,0 4px 10px rgba(0,0,0,.3))">`
              + `<div class="kn-vet" style="padding:0 10px 4px;font-size:11px">Nieuwe afdrukopdracht</div>`
              + rij(`<i class="kn-pdf" style="position:static;width:14px;height:17px;font-size:5px">PDF</i>` + t("lesbrief.pdf") + "<i class='kn-lijn'></i>", "kn-in a1-d1")
              + rij(t("Voor jezelf", "kn-vet") + "<i class='kn-lijn'></i><i class='kn-vak is-aan'></i>", "kn-in a1-d2")
              + rij(`<span class="kn-ster">★</span>` + t("4EW1") + "<i class='kn-lijn'></i><i class='kn-vak is-aan'></i>", "kn-in a1-d3")
              + rij(t("Printinstelling", "kn-grijs") + knop("Recto-verso, geniet ▾"), "kn-in a1-d4")
              + rij(t("Levering", "kn-grijs") + t("morgen 8u"), "kn-in a1-d5")
              + `<div style="display:flex;justify-content:flex-end;padding:6px 10px">${knop("Bestellen", "kn-knop--hoofd kn-in a1-d5")}</div></div>`,
            film: [[300, "muis", 5.3, 42], [1000, "klik", "#a1-plus"], [1150, "aan", "#a1-v"], [1500, "aan", ".a1-d1"], [1800, "aan", ".a1-d2"], [2100, "aan", ".a1-d3"], [2400, "aan", ".a1-d4"], [2700, "aan", ".a1-d5"]],
          },
        },
        {
          kop: "Voor jezelf en je groepen, met één klik",
          tekst: "Voor jezelf staat bovenaan en werkt ook zonder groep. Je Mijn groepen vink je aan; het aantal staat al op het aantal leden. Een andere klas, groep of leerling vind je met het zoekveld eronder.",
          prent: {
            html: raam("left:16%;top:12px;width:68%;height:176px",
              rij(t("Voor jezelf", "kn-vet") + "<i class='kn-lijn' style='opacity:0'></i>" + t("1", "kn-grijs") + "<i id='a2-v1' class='kn-vak'></i>", "", "height:28px")
              + rij(`<span class="kn-ster">★</span>` + t("4EW1") + "<i class='kn-lijn' style='opacity:0'></i>" + t("22", "kn-grijs") + "<i id='a2-v2' class='kn-vak'></i>", "", "height:28px")
              + rij(`<span class="kn-ster">★</span>` + t("5WEWI") + "<i class='kn-lijn' style='opacity:0'></i>" + t("18", "kn-grijs") + "<i id='a2-v3' class='kn-vak'></i>", "", "height:28px")
              + rij(`<span class="kn-ster">★</span>` + t("Vakgroep wiskunde") + "<i class='kn-lijn' style='opacity:0'></i>" + t("9", "kn-grijs") + "<i class='kn-vak'></i>", "", "height:28px")
              + `<div id="a2-som" class="kn-in kn-vet" style="padding:10px 8px">Samen 41 exemplaren</div>`),
            film: [[300, "muis", 80.5, 22], [1000, "klik"], [1050, "aan", "#a2-v1"], [1500, "muis", 80.5, 50], [2100, "klik"], [2150, "aan", "#a2-v2"], [2600, "muis", 80.5, 78], [3200, "klik"], [3250, "aan", "#a2-v3"], [3600, "aan", "#a2-som"]],
          },
        },
        {
          kop: "Je printinstelling in een keuzelijst",
          tekst: "Kies een afdrukprofiel uit je afdrukcentrum; je ziet meteen een korte samenvatting. Met Nieuwe printinstelling maak je er hier een bij.",
          prent: {
            html: raam("left:16%;top:12px;width:68%;height:176px",
              op(3, 12, t("Printinstelling", "kn-vet"))
              + `<div id="a3-keuze" class="kn-raam" style="left:3%;top:30px;width:70%;height:24px;padding:5px 8px"><span class="kn-wissel-a kn-a" style="left:8px">Zwart-wit, recto ▾</span><span class="kn-wissel-b kn-a" style="left:8px">Recto-verso, geniet ▾</span></div>`
              + `<div id="a3-sam" class="kn-a kn-grijs" style="left:3%;top:62px">A4 · zwart-wit · <span class="kn-wissel-a">recto</span></div>`
              + `<div id="a3-menu" class="kn-menu kn-pop" style="left:3%;top:56px;width:70%"><div>Zwart-wit, recto</div><div id="a3-o2" class="kn-licht">Recto-verso, geniet</div><div>Kleur, A3</div></div>`),
            film: [[300, "muis", 50, 54], [1000, "klik"], [1100, "aan", "#a3-menu"], [1700, "muis", 40, 92], [2100, "aan", "#a3-o2"], [2700, "klik"], [2750, "uit", "#a3-menu"], [2750, "aan", "#a3-keuze"], [2750, "tekst", "#a3-sam", "A4 · recto-verso · links geniet"]],
          },
        },
        {
          kop: "Slepen kan overal",
          tekst: "Laat een pdf los waar je wil op het afdrukcentrum: het venster opent met dat bestand en het uploadt meteen. Blauw tijdens het uploaden, groen als het binnen is.",
          prent: {
            html: raam("left:3%;top:8px;width:94%;height:184px", balk("Afdrukcentrum") + lijnen(80, 60, 70, 50, 75, 65, 55))
              + `<div id="a4-vlak" class="kn-sleepvlak"><div class="kn-bubbel">Bestand hier loslaten om te uploaden.</div></div>`
              + `<div id="a4-v" class="kn-raam kn-pop" style="left:22%;top:40px;width:56%;height:110px;padding:8px 10px;box-shadow:var(--bp-shadow-overlay,0 4px 10px rgba(0,0,0,.3))"><div class="kn-vet" style="font-size:11px;margin-bottom:8px">Nieuwe afdrukopdracht</div>`
              + `<div id="a4-zone" style="padding:8px;border:1px dashed var(--bp-color-blue-500,#007aca);border-radius:6px;text-align:center"><span id="a4-naam">lesbrief.pdf</span><div id="a4-balk" class="kn-balkje" style="position:relative;margin-top:6px"><i></i></div></div></div>`
              + `<div id="a4-pdf" class="kn-pdf kn-beweeg kn-weg" style="left:4%;top:210px">PDF</div>`,
            muis: [9, 230],
            film: [[200, "naar", "#a4-pdf", [44, 70]], [200, "muis", 49, 92], [900, "aan", "#a4-vlak"], [1900, "uit", "#a4-vlak"], [1900, "aan", "#a4-pdf"], [2000, "aan", "#a4-v"], [2000, "muis", 88, 175], [2400, "aan", "#a4-balk"], [3700, "+", "#a4-balk", "is-klaar"], [3700, "tekst", "#a4-naam", "lesbrief.pdf ✓"]],
          },
        },
        {
          kop: "Een printerknop bij elk document",
          tekst: "Naast vakdocumenten, bijlagen in Gesprekken en in Mijn documenten staat een printerknop. Die opent hetzelfde venster, met het bestand al gekozen.",
          prent: {
            html: raam("left:6%;top:12px;width:88%;height:176px", balk("Documenten · Wiskunde")
              + rij(map + t("Hoofdstuk 1") + "<i class='kn-lijn'></i>")
              + rij(`<i class="kn-pdf" style="position:static;width:12px;height:15px;font-size:5px">PDF</i>` + t("Oefeningen breuken.pdf") + "<i class='kn-lijn'></i>" + `<span id="a5-p" class="kn-knop" style="padding:0 3px">${ico("printer/printer_24x24.svg", 12)}</span>`)
              + rij(`<i class="kn-pdf" style="position:static;width:12px;height:15px;font-size:5px">PDF</i>` + t("Toets H1.pdf") + "<i class='kn-lijn'></i>" + `<span class="kn-knop" style="padding:0 3px">${ico("printer/printer_24x24.svg", 12)}</span>`))
              + `<div id="a5-v" class="kn-raam kn-pop" style="left:24%;top:70px;width:52%;height:100px;padding:8px 10px;box-shadow:var(--bp-shadow-overlay,0 4px 10px rgba(0,0,0,.3))"><div class="kn-vet" style="font-size:11px">Nieuwe afdrukopdracht</div><div style="margin:6px 0 4px">Oefeningen breuken.pdf</div><div id="a5-balk" class="kn-balkje" style="position:relative;width:100%"><i></i></div></div>`,
            film: [[300, "muis", 89, 56], [1100, "klik", "#a5-p"], [1300, "aan", "#a5-v"], [1700, "aan", "#a5-balk"], [3000, "+", "#a5-balk", "is-klaar"]],
          },
        },
      ],
    },

    // ===================== Verkenner =====================
    documenten: {
      titel: "Verkenner", editie: 1,
      stappen: [
        {
          kop: "Je vakdocumenten zoals in Windows",
          tekst: "Links de mappenboom, rechts de inhoud. Dubbelklik opent een map; het pad bovenaan brengt je terug. Met de schakelaar Verkenner krijg je de gewone pagina.",
          prent: {
            html: raam("left:2%;top:8px;width:28%;height:184px", balk("Wiskunde") + rij(map + t("Hoofdstuk 1")) + rij(map + t("Hoofdstuk 2"), "kn-licht").replace('class="kn-rij', 'id="v1-t" class="kn-rij') + rij(map + t("Toetsen")))
              + raam("left:32%;top:8px;width:66%;height:184px", `<div class="kn-balk">Wiskunde <span id="v1-pad" class="kn-in">› Hoofdstuk 2</span></div>`
                + `<div id="v1-w" style="position:relative;height:160px"><div class="kn-wissel-a kn-a" style="inset:0">${rij(map + t("Hoofdstuk 1"))}${rij(map + t("Hoofdstuk 2"), "kn-licht").replace('class="kn-rij', 'id="v1-r" class="kn-rij')}${rij(map + t("Toetsen"))}${rij(t("📄 Jaarplan.pdf"))}</div>`
                + `<div class="kn-wissel-b kn-a" style="inset:0">${rij(t("📄 Breuken.pdf"))}${rij(t("📄 Oefeningen.pdf"))}${rij(t("📄 Oplossingen.pdf"))}</div></div>`),
            film: [[300, "muis", 42, 51], [1100, "aan", "#v1-r"], [1100, "klik"], [1350, "klik"], [1500, "aan", "#v1-w"], [1500, "aan", "#v1-pad"], [1500, "aan", "#v1-t"]],
          },
        },
        {
          kop: "Slepen om te ordenen",
          tekst: "Sleep een bestand op een map in de lijst, de boom of het pad. Ctrl+C en Ctrl+V kopiëren, Ctrl+X knipt, en een item tussen twee andere slepen zet de volgorde.",
          prent: {
            html: raam("left:2%;top:8px;width:28%;height:184px", balk("Wiskunde") + rij(map + t("Hoofdstuk 1")) + rij(map + t("Toetsen"), "kn-licht").replace('class="kn-rij', 'id="v2-doel" class="kn-rij'))
              + raam("left:32%;top:8px;width:66%;height:184px", balk("Wiskunde") + rij(map + t("Hoofdstuk 1")) + rij(map + t("Toetsen"))
                + rij(t("📄 Toets breuken.pdf"), "kn-weg").replace('class="kn-rij', 'id="v2-r" class="kn-rij') + rij(t("📄 Jaarplan.pdf")))
              + `<div id="v2-g" class="kn-raam kn-beweeg kn-pop" style="left:34%;top:68px;width:30%;height:22px;padding:4px 8px;box-shadow:var(--bp-shadow-overlay,0 4px 10px rgba(0,0,0,.3))">📄 Toets breuken.pdf</div>`,
            film: [[300, "muis", 40, 76], [1000, "aan", "#v2-g"], [1000, "aan", "#v2-r"], [1200, "naar", "#v2-g", [6, 56]], [1200, "muis", 10, 64], [2000, "aan", "#v2-doel"], [2400, "uit", "#v2-g"]],
          },
        },
        {
          kop: "Uploaden door te slepen",
          tekst: "Sleep bestanden en hele mappen van je computer in de lijst of op een map. Submappen worden mee aangemaakt; een balk toont hoe ver het staat.",
          prent: {
            html: raam("left:4%;top:8px;width:72%;height:184px", balk("Hoofdstuk 2") + rij(t("📄 Breuken.pdf")) + rij(t("📄 Oefeningen.pdf"))
              + rij(map + t("Foto's bord"), "kn-in v3-n") + rij(t("📄 Samenvatting.pdf"), "kn-in v3-n")
              + `<div id="v3-balk" class="kn-balkje" style="left:8px;right:8px;top:168px"><i></i></div>`, "kn-licht").replace('class="kn-raam', 'id="v3-lijst" class="kn-raam')
              + `<div id="v3-a" class="kn-pdf kn-beweeg kn-weg" style="left:86%;top:30px">PDF</div><div id="v3-b" class="kn-pdf kn-pdf--foto kn-beweeg kn-weg" style="left:90%;top:80px">MAP</div>`,
            muis: [94, 120],
            film: [[300, "naar", "#v3-a", [40, 90]], [450, "naar", "#v3-b", [46, 100]], [300, "muis", 46, 110], [900, "aan", "#v3-lijst"], [1500, "aan", "#v3-a"], [1500, "aan", "#v3-b"], [1500, "uit", "#v3-lijst"], [1600, "aan", "#v3-balk"], [2900, "aan", ".v3-n"], [2900, "+", "#v3-balk", "is-klaar"]],
          },
        },
        {
          kop: "Zichtbaar of verborgen",
          tekst: "Wat leerlingen niet zien, staat grijs. Het knopje Zichtbaar of Verborgen schakelt om; voor een hele selectie gaat het via het snelmenu.",
          prent: {
            html: raam("left:8%;top:12px;width:84%;height:176px", balk("Hoofdstuk 2")
              + rij(t("📄 Breuken.pdf") + "<i class='kn-lijn' style='opacity:0'></i>" + knop("Zichtbaar"))
              + `<div id="v4-r" class="kn-rij" style="transition:opacity .4s">${t("📄 Oplossingen.pdf")}<i class='kn-lijn' style='opacity:0'></i><span id="v4-k" class="kn-knop" style="position:relative;width:62px"><span class="kn-wissel-a kn-a">Zichtbaar</span><span class="kn-wissel-b kn-a">Verborgen</span></span></div>`
              + rij(t("📄 Oefeningen.pdf") + "<i class='kn-lijn' style='opacity:0'></i>" + knop("Zichtbaar"))),
            film: [[300, "muis", 82, 52], [1100, "klik", "#v4-k"], [1200, "+", "#v4-r", "kn-half"], [1200, "aan", "#v4-k"], [1200, "aan", "#v4-r"]],
          },
        },
        {
          kop: "Rechtsklik voor alles",
          tekst: "Openen, downloaden, afdrukken, hernoemen, knippen, kopiëren en plakken, nieuwe map, uploaden en verwijderen. Verwijderen vraagt altijd eerst.",
          prent: {
            html: raam("left:6%;top:12px;width:56%;height:176px", balk("Hoofdstuk 2") + rij(t("📄 Breuken.pdf")) + rij(t("📄 Oefeningen.pdf"), "kn-licht").replace('class="kn-rij', 'id="v5-r" class="kn-rij') + rij(t("📄 Oplossingen.pdf")))
              + menu(36, 64, ["Openen", "Downloaden", "Afdrukken", "Hernoemen (F2)", "Knippen", "Kopiëren", "Verwijderen"], "v5-menu"),
            film: [[300, "muis", 30, 60], [1100, "klik"], [1150, "aan", "#v5-r"], [1300, "aan", "#v5-menu"], [2300, "muis", 40, 104]],
          },
        },
      ],
    },

    // ===================== Alles als één PDF =====================
    samenvoegen: {
      titel: "Alles als één PDF", editie: 2,
      stappen: [
        {
          kop: "Een hele map in één pdf",
          tekst: "Download alles als één PDF bestand haalt alle bestanden van een map of uploadmap op en voegt ze samen. Pdf's en foto's gaan mee; elke leerling begint op een nieuw blad.",
          prent: {
            html: [[6, 20, "PDF", ""], [18, 120, "JPG", "kn-pdf--foto"], [10, 70, "PDF", ""], [24, 30, "PDF", ""], [4, 140, "PNG", "kn-pdf--foto"], [28, 90, "PDF", ""]]
              .map(([x, y, s, k], i) => `<div id="s1-${i}" class="kn-pdf ${k} kn-beweeg kn-weg" style="left:${x}%;top:${y}px">${s}</div>`).join("")
              + `<div id="s1-groot" class="kn-pdf kn-pdf--groot kn-pop" style="left:60%;top:40px">PDF</div>`
              + `<div id="s1-tekst" class="kn-a kn-in kn-vet" style="left:52%;top:142px;font-size:11px">6 bestanden · 23 bladzijden</div>`,
            film: [0, 1, 2, 3, 4, 5].flatMap((i) => [[500 + i * 150, "naar", `#s1-${i}`, [64, 70]], [1200 + i * 150, "aan", `#s1-${i}`]]).concat([[1500, "aan", "#s1-groot"], [2300, "aan", "#s1-tekst"]]),
          },
        },
        {
          kop: "Eerst zie je wat erin komt",
          tekst: "Een dubbele of oude versie vink je uit. Word-bestanden gaan omgezet mee. Wat niet mee kan, zoals een oud .doc-bestand, staat met naam bovenaan: er valt nooit stil een werk weg.",
          prent: {
            html: raam("left:10%;top:8px;width:80%;height:184px",
              `<div id="s2-niet" class="kn-in" style="padding:6px 8px;border-bottom:1px solid var(--bp-border-default,#ccc)"><b>Kan niet mee:</b> <span class="kn-grijs">Bram Claes · verslag.doc (oud Word)</span></div>`
              + rij("<i class='kn-vak is-aan'></i>" + t("An Peeters") + t("taak.pdf", "kn-grijs"))
              + rij("<i class='kn-vak is-aan'></i>" + t("Bram Claes") + t("foto-bord.jpg", "kn-grijs"))
              + rij("<i id='s2-v' class='kn-vak is-aan'></i>" + t("Chloé Maes") + t("taak-oud.pdf", "kn-grijs"), "").replace('class="kn-rij', 'id="s2-r" class="kn-rij')
              + rij("<i class='kn-vak is-aan'></i>" + t("Chloé Maes") + t("taak.pdf", "kn-grijs"))
              + rij("<i class='kn-vak is-aan'></i>" + t("Daan Wouters") + t("taak.pdf", "kn-grijs"))
              + `<div style="display:flex;justify-content:flex-end;gap:4px;padding:6px 8px">${knop("Download")}${knop("Verstuur naar afdrukdienst", "kn-knop--hoofd")}</div>`),
            film: [[500, "aan", "#s2-niet"], [800, "muis", 13.3, 82], [1700, "klik"], [1750, "uit", "#s2-v"], [1750, "+", "#s2-r", "kn-half"], [1750, "aan", "#s2-r"]],
          },
        },
        {
          kop: "Of meteen naar de afdrukdienst",
          tekst: "Verstuur naar afdrukdienst maakt dezelfde pdf en opent het afdrukvenster. Er wordt pas besteld als jij op Bestellen klikt.",
          prent: {
            html: `<div id="s3-pdf" class="kn-pdf kn-pdf--groot kn-beweeg" style="left:8%;top:40px">PDF</div>`
              + op(4, 150, knop("Verstuur naar afdrukdienst", "kn-knop--hoofd", "s3-k"))
              + `<div id="s3-druk" class="kn-raam kn-licht" style="left:58%;top:36px;width:36%;height:120px;padding:10px"><div style="display:flex;align-items:center;gap:6px">${ico("printer/printer_24x24.svg", 22)}<b style="font-size:11px">Nieuwe afdrukopdracht</b></div><div id="s3-naam" class="kn-in" style="margin:10px 0 6px">Taak hoofdstuk 3.pdf</div><div id="s3-balk" class="kn-balkje" style="position:relative;width:100%"><i></i></div></div>`,
            film: [[300, "muis", 20, 160], [1000, "klik", "#s3-k"], [1200, "naar", "#s3-pdf", [66, 50]], [1200, "+", "#s3-pdf", "kn-weg"], [1900, "aan", "#s3-pdf"], [1900, "aan", "#s3-druk"], [2000, "aan", "#s3-naam"], [2200, "aan", "#s3-balk"], [3500, "+", "#s3-balk", "is-klaar"], [3500, "uit", "#s3-druk"]],
          },
        },
      ],
    },

    // ===================== Reserveren =====================
    reserveren: {
      titel: "Reserveren", editie: 1,
      stappen: [
        {
          kop: "Alles in één tabel",
          tekst: "Elk lokaal of toestel is een kolom, elk lesuur een rij, de dagen staan onder elkaar. Scroll naar onder voor de volgende dag. De schakelaar linksboven toont Smartschools eigen scherm.",
          prent: {
            html: rooster(["vbvv", "vvbv", "bvvb", "vvvv", "vbvv"], (k) => `kn-in r1-k${k}`),
            film: [[300, "aan", ".r1-k0"], [550, "aan", ".r1-k1"], [800, "aan", ".r1-k2"], [1050, "aan", ".r1-k3"]],
          },
        },
        {
          kop: "Klik of sleep over de vrije uren",
          tekst: "De blauwe vakjes zijn vrij. Klik of sleep erover, ook over verschillende dagen en items, en bewaar alles samen met Reserveer.",
          prent: {
            html: rooster(["vbvv", "vvbv", "bvvb", "vvvv", "vbvv"]) + op(80, 172, knop("Reserveer", "kn-knop--hoofd kn-in", "r2-k")),
            film: [[300, "muis", 66, 64], [1000, "+", "#c21", "is-geel"], [1000, "muis", 66, 94], [1700, "+", "#c22", "is-geel"], [1700, "muis", 66, 124], [2400, "+", "#c23", "is-geel"], [2600, "aan", "#r2-k"], [2600, "muis", 85, 180], [3400, "klik", "#r2-k"], [3500, "+", "#c21, #c22, #c23", "is-groen"]],
          },
        },
        {
          kop: "Verplaatsen door te slepen",
          tekst: "Sleep een groen vakje naar een ander uur, een andere dag of een ander item en bevestig. Klik op een groen vakje om te annuleren.",
          prent: {
            html: rooster(["vbvv", "vmbv", "bvvb", "vvvv", "vbvv"])
              + `<div id="r3-g" class="kn-cel kn-cel--mijn kn-beweeg kn-pop" style="left:38%;top:56px;width:17%;height:24px;box-shadow:var(--bp-shadow-overlay,0 4px 10px rgba(0,0,0,.3))"></div>`,
            film: [[300, "muis", 46, 66], [1000, "aan", "#r3-g"], [1000, "-", "#c11", "kn-cel--mijn"], [1200, "naar", "#r3-g", [76, 116]], [1200, "muis", 84, 126], [2100, "+", "#c33", "is-groen"], [2150, "uit", "#r3-g"]],
          },
        },
        {
          kop: "Wat is er dan vrij?",
          tekst: "Klik op een lesuur: wat dan bezet is, wordt vaag. Klik op nog een uur en je ziet wat op beide vrij is. Je lessen uit de Planner staan bij de uren.",
          prent: {
            html: rooster(["vbvv", "vvbv", "bvvb", "vvvv", "vbvv"], (k) => (k === 0 || k === 3 ? "kn-vaag r4-k" : ""))
              .replace('id="uur3" class="kn-a ', 'id="uur3" class="kn-a kn-licht ').replace('<span class="kn-t kn-grijs">3e uur</span>', '<span class="kn-t kn-grijs" style="display:inline-block;padding:2px 4px">3e uur</span>'),
            film: [[300, "muis", 8, 96], [1100, "klik"], [1150, "aan", "#uur3"], [1300, "aan", ".r4-k"]],
          },
        },
      ],
    },

    // ===================== Skore: Vakcommentaar =====================
    skoreCommentaar: {
      titel: "Vakcommentaar", editie: 2,
      stappen: [
        {
          kop: "Vakcommentaar met alle punten",
          tekst: "De knop Vakcommentaar linksboven in Skore opent de hele klas onder elkaar: de rapportcijfers, elke toets en taak, en een tekstvak voor het commentaar.",
          prent: {
            html: raam("left:2%;top:8px;width:24%;height:184px", `<div style="padding:6px">${knop("Vakcommentaar", "", "k1-k")}</div>` + rij(t("4EW1")) + rij(t("5WEWI")))
              + raam("left:28%;top:8px;width:70%;height:184px", lijnen(90, 85, 80, 90, 70, 85, 75))
              + `<div id="k1-v" class="kn-raam kn-pop" style="left:10%;top:6px;width:86%;height:188px;box-shadow:var(--bp-shadow-overlay,0 4px 10px rgba(0,0,0,.3))">${balk("Vakcommentaar · 4EW1")}`
              + [["Lotte Aerts", "14/20", "8/10"], ["Milan Bosmans", "<span style='color:var(--bp-text-error,#d70025)'>8/20</span>", "6/10"], ["Noor Claes", "17/20", "9/10"]]
                .map(([n, a, b], i) => `<div class="kn-in k1-r${i}" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--bp-border-default,#ccc)"><b style="width:90px">${n}</b>${knop(a)}${knop(b)}<div class="kn-raam" style="position:relative;flex:1;height:30px"></div></div>`).join("") + `</div>`,
            film: [[300, "muis", 10, 22], [1000, "klik", "#k1-k"], [1150, "aan", "#k1-v"], [1500, "aan", ".k1-r0"], [1750, "aan", ".k1-r1"], [2000, "aan", ".k1-r2"]],
          },
        },
        {
          kop: "Voorbeelden op maat van de leerling",
          tekst: "Klik in een tekstvak en rechts staan je voorbeeldcommentaren, gerangschikt op wat past bij die leerling. Klik er een aan; de voornaam wordt ingevuld.",
          prent: {
            html: raam("left:2%;top:8px;width:58%;height:184px", balk("Vakcommentaar · 4EW1")
              + `<div style="padding:8px"><b>Lotte Aerts</b> ${knop("14/20")} ${knop("8/10")}<div id="k2-vak" class="kn-raam kn-licht" style="position:relative;margin-top:6px;height:60px;padding:4px 6px"><span id="k2-typ" class="kn-caret"></span></div></div>`)
              + raam("left:62%;top:8px;width:36%;height:184px", balk("Voorbeelden")
                + `<div id="k2-v1" class="kn-licht" style="margin:6px;padding:4px 6px;border:1px solid var(--bp-border-default,#ccc);border-radius:4px">$voornaam$ werkte heel goed dit semester.<div class="kn-grijs">goed · sem1</div></div>`
                + `<div style="margin:6px;padding:4px 6px;border:1px solid var(--bp-border-default,#ccc);border-radius:4px">$voornaam$ mag meer oefenen.<div class="kn-grijs">krap · sem1</div></div>`, "kn-schuif").replace('class="kn-raam', 'id="k2-p" class="kn-raam'),
            film: [[300, "muis", 30, 90], [1000, "klik"], [1050, "aan", "#k2-vak"], [1200, "aan", "#k2-p"], [2000, "muis", 78, 44], [2700, "klik"], [2750, "aan", "#k2-v1"], [2900, "typ", "#k2-typ", "Lotte werkte heel goed dit semester."]],
          },
        },
        {
          kop: "Typen en het is bewaard",
          tekst: "Wat je typt of aanpast, ook commentaar dat al bewaard was, bewaart Krijtje vanzelf zodra je even stopt of het vak verlaat. Veranderde een collega het intussen, dan vraagt Krijtje eerst. Een leeg vak wist pas na een klik op Wissen.",
          prent: {
            html: raam("left:8%;top:8px;width:84%;height:184px", balk("Vakcommentaar · 4EW1")
              + `<div style="display:flex;align-items:center;gap:8px;padding:8px;border-bottom:1px solid var(--bp-border-default,#ccc)"><b style="width:90px">Lotte Aerts</b><span style="flex:1">Lotte werkt nauwkeurig.</span><span class="kn-grijs">Bewaard</span></div>`
              + `<div id="k3-r" class="kn-geel" style="display:flex;align-items:center;gap:8px;padding:8px;border-bottom:1px solid var(--bp-border-default,#ccc)"><b style="width:90px">Milan Bosmans</b><div class="kn-raam" style="position:relative;flex:1;min-height:20px;padding:2px 6px">Milan zet door. <span id="k3-typ" class="kn-caret"></span></div><span id="k3-ok" class="kn-pop kn-grijs">Bewaard</span></div>`
              + `<div style="display:flex;align-items:center;gap:8px;padding:8px"><b style="width:90px">Noor Claes</b><span class="kn-grijs">...</span></div>`),
            film: [[300, "muis", 60, 78], [1000, "klik"], [1100, "aan", "#k3-r"], [1200, "typ", "#k3-typ", "Blijf zo oefenen!"], [3300, "uit", "#k3-r"], [3350, "aan", "#k3-ok"]],
          },
        },
        {
          kop: "Je voorbeelden beheren",
          tekst: "Voorbeelden beheren bovenaan toont al je voorbeeldcommentaren onder elkaar. Pas de tekst aan in het vak, klik op een tag om hem aan of uit te zetten, filter op tags, voeg een nieuw voorbeeld toe of verwijder er een. Alles wordt vanzelf bewaard.",
          prent: {
            html: raam("left:6%;top:8px;width:88%;height:184px", `<div class="kn-balk" style="display:flex;justify-content:space-between">Vakcommentaar ${knop("Voorbeelden beheren", "", "k4-k")}</div>`
              + `<div id="k4-l" class="kn-pop">`
              + [["$voornaam$ werkt zeer nauwkeurig.", ["dw", "sterk"], ""], ["$voornaam$ haalt een mooi resultaat.", ["goed"], "k4-t"]].map(([tk, aan, id]) => `<div style="padding:6px 8px;border-bottom:1px solid var(--bp-border-default,#ccc)"><div class="kn-raam" style="position:relative;padding:2px 6px">${tk}</div><div style="display:flex;gap:4px;margin-top:4px">`
                + ["dw", "sem1", "goed", "sterk"].map((tg) => knop(tg, aan.includes(tg) ? "kn-knop--hoofd" : "kn-grijs", tg === "sem1" ? id : "")).join("") + `<span id="${id ? "k4-ok" : ""}" class="kn-pop kn-grijs">Bewaard</span></div></div>`).join("")
              + `</div>`),
            film: [[300, "muis", 80, 16], [1000, "klik", "#k4-k"], [1100, "aan", "#k4-l"], [1800, "muis", 26, 160], [2500, "klik", "#k4-t"], [2550, "+", "#k4-t", "kn-knop--hoofd"], [2600, "-", "#k4-t", "kn-grijs"], [3000, "aan", "#k4-ok"]],
          },
        },
      ],
    },
    // ===================== Skore: gekozen periode =====================
    skorePeriode: {
      titel: "Skore: je periode blijft staan", editie: 1,
      stappen: [
        {
          kop: "Examen blijft Examen",
          tekst: "Kies bovenaan in Skore een periode of een rapport. Open je daarna een andere klas, dan staat die keuze er nog, in plaats van weer Dagelijks werk.",
          prent: {
            html: raam("left:2%;top:8px;width:26%;height:184px", `<div id="sp-k1" class="kn-rij kn-licht">${t("4B")}</div><div id="sp-k2" class="kn-rij">${t("5A")}</div>`)
              + raam("left:30%;top:8px;width:68%;height:184px", `<div class="kn-balk">Evaluaties · <span id="sp-p">Dagelijks werk 1</span></div>` + lijnen(90, 80, 85, 75, 88, 70))
              + menu(42, 34, ["DW1: Dagelijks werk 1", `<span id="sp-ex">EX1: Examen Kerst</span>`], "sp-menu"),
            film: [[300, "muis", 52, 20], [1000, "klik"], [1100, "aan", "#sp-menu"], [1700, "muis", 52, 66], [2400, "klik", "#sp-ex"], [2500, "uit", "#sp-menu"], [2550, "tekst", "#sp-p", "Examen Kerst"],
              [3300, "muis", 10, 50], [4000, "klik", "#sp-k2"], [4050, "-", "#sp-k1", "kn-licht"], [4050, "+", "#sp-k2", "kn-licht"]],
          },
        },
      ],
    },
    // ===================== Uploadzone =====================
    // Eén uitleg voor alles wat Krijtje in de Uploadzone doet: Alles als één
    // PDF, Herinnering en Verbeteringen uploaden (instellingen/uploadzone.js).
    uploadzone: {
      titel: "Uploadzone", editie: 1,
      stappen: [
        {
          kop: "Krijtje in de werkbalk",
          tekst: "Kies een uploadmap en achter Downloaden verschijnen de symbolen van Krijtje: één pdf, een herinnering en verbeteringen uploaden. De schakelaar Krijtje linksboven zet ze aan en uit.",
          prent: {
            html: op(3, 8, `${t("Krijtje", "kn-vet")} <i class="kn-schakel is-aan"></i>`)
              + raam("left:3%;top:32px;width:26%;height:160px", balk("Uploadzone") + rij(map + t("Taak breuken"), "kn-licht").replace('class="kn-rij', 'id="u1-m" class="kn-rij') + rij(map + t("Verslag"))+ rij(map + t("Poster")))
              + raam("left:31%;top:32px;width:66%;height:160px",
                `<div style="display:flex;gap:4px;padding:6px 8px;border-bottom:1px solid var(--bp-border-default,#ccc)">${knop("Downloaden")}${knop("PDF", "kn-pop u1-i")}${knop("✉", "kn-pop u1-i")}${knop("✓ Verbeteren", "kn-pop u1-i")}</div>`
                + `<div class="kn-in u1-i">${rij(t("Lotte Aerts") + t("taak.pdf", "kn-grijs"))}${rij(t("Milan Bosmans") + t("taak.pdf", "kn-grijs"))}${rij(t("Noor Claes") + t("foto.jpg", "kn-grijs"))}</div>`),
            film: [[300, "muis", 14, 64], [1000, "klik"], [1050, "aan", "#u1-m"], [1300, "aan", ".u1-i"], [2000, "muis", 58, 46]],
          },
        },
        {
          kop: "Alles als één PDF",
          tekst: "Alle ingediende pdf's en foto's van de uploadmap in één pdf, om te downloaden of meteen naar de afdrukdienst te sturen. Eerst zie je wat erin komt.",
          prent: {
            html: [[6, 20, "PDF", ""], [16, 110, "JPG", "kn-pdf--foto"], [9, 66, "PDF", ""], [22, 36, "PDF", ""], [4, 140, "PDF", ""]]
              .map(([x, y, s, k], i) => `<div id="u2-${i}" class="kn-pdf ${k} kn-beweeg kn-weg" style="left:${x}%;top:${y}px">${s}</div>`).join("")
              + `<div id="u2-groot" class="kn-pdf kn-pdf--groot kn-pop" style="left:60%;top:36px">PDF</div>`
              + `<div id="u2-tekst" class="kn-a kn-in kn-vet" style="left:50%;top:140px;font-size:11px">Taak breuken · 24 leerlingen</div>`,
            film: [0, 1, 2, 3, 4].flatMap((i) => [[500 + i * 150, "naar", `#u2-${i}`, [64, 66]], [1200 + i * 150, "aan", `#u2-${i}`]]).concat([[1400, "aan", "#u2-groot"], [2200, "aan", "#u2-tekst"]]),
          },
        },
        {
          kop: "Een herinnering aan wie nog niets indiende",
          tekst: "Krijtje zoekt per klas wie nog geen bestand heeft. Je ziet elke naam en de tekst, en pas na Versturen krijgt elke leerling een eigen bericht.",
          prent: {
            html: raam("left:6%;top:8px;width:58%;height:184px", balk("Herinnering sturen · 4EW1")
              + [["Bram Claes", 1], ["Chloé Maes", 1], ["Daan Wouters", 0], ["Eva Janssens", 1]].map(([n, a], i) => rij(`<i id="u3-v${i}" class="kn-vak${a ? " is-aan" : ""}"></i>` + t(n))).join("")
              + `<div style="padding:6px 8px" class="kn-grijs">Dag $voornaam$, je taak staat nog niet in de Uploadzone.</div>`
              + op(68, 160, knop("Versturen", "kn-knop--hoofd", "u3-k")))
              + [0, 1, 3].map((i, j) => `<div id="u3-b${j}" class="kn-raam kn-beweeg kn-weg" style="left:44%;top:${50 + i * 22}px;width:24px;height:16px;text-align:center;line-height:14px">✉</div>`).join("")
              + raam("left:74%;top:60px;width:22%;height:70px", `<div style="padding:8px;text-align:center"><div style="font-size:20px;line-height:22px">✉</div><div class="kn-vet">Verzonden</div><div id="u3-n" class="kn-in kn-grijs">3 berichten</div></div>`),
            film: [[300, "muis", 9, 86], [1000, "klik"], [1050, "aan", "#u3-v2"], [1600, "muis", 75, 176], [2300, "klik", "#u3-k"], [2400, "naar", "#u3-b0", [80, 80]], [2550, "naar", "#u3-b1", [80, 80]], [2700, "naar", "#u3-b2", [80, 80]], [3200, "aan", "#u3-b0"], [3350, "aan", "#u3-b1"], [3500, "aan", "#u3-b2"], [3500, "aan", "#u3-n"]],
          },
        },
        {
          kop: "Verbeteringen in één keer terug",
          tekst: "Kies de map met je verbeterde pdf's. Krijtje zoekt bij elke pdf de leerling, aan de naam of aan het ingediende bestand. Wat het niet vindt, staat bovenaan. Pas na Opladen gaat er iets naar Smartschool.",
          prent: {
            html: raam("left:4%;top:8px;width:92%;height:184px", balk("Verbeteringen uploaden")
              + `<div class="kn-in u4-a" style="padding:5px 8px;border-bottom:1px solid var(--bp-border-default,#ccc)"><b>Niet gevonden:</b> <span class="kn-grijs">scan 004.pdf</span> ${knop("Kies een leerling ▾")}</div>`
              + [["taak lotte_verbeterd.pdf", "Lotte Aerts"], ["Milan/taak.pdf", "Milan Bosmans"], ["noor claes.pdf", "Noor Claes"]].map(([b, n], i) =>
                `<div class="kn-rij kn-in u4-r${i}">${`<i class="kn-pdf" style="position:static;width:12px;height:15px;font-size:5px">PDF</i>`}${t(b)}<span class="kn-grijs">→</span>${t(n, "kn-vet")}<i class="kn-lijn" style="opacity:0"></i><span class="kn-pop u4-v" style="color:var(--bp-color-green-500,#3bd63d);font-weight:700">✓</span></div>`).join("")
              + `<div style="display:flex;gap:4px;padding:8px">${knop("Map kiezen…", "", "u4-map")}<span style="flex:1"></span>${knop("Opladen", "kn-knop--hoofd", "u4-op")}</div>`
              + `<div id="u4-balk" class="kn-balkje" style="left:8px;right:8px;top:170px"><i></i></div>`),
            film: [[300, "muis", 12, 150], [1000, "klik", "#u4-map"], [1200, "aan", ".u4-r0"], [1400, "aan", ".u4-r1"], [1600, "aan", ".u4-r2"], [1800, "aan", ".u4-a"], [2400, "muis", 88, 150], [3100, "klik", "#u4-op"], [3200, "aan", "#u4-balk"], [4400, "+", "#u4-balk", "is-klaar"], [4400, "aan", ".u4-v"]],
          },
        },
      ],
    },
    // ===================== Word als pdf =====================
    wordpdf: {
      titel: "Word als pdf", editie: 1,
      stappen: [
        {
          kop: "Een Word-bestand als pdf",
          tekst: "Naast de downloadpijl van elk Word-bestand staat nu een pdf-symbool, in Documenten en bij de bestanden van een leerling in de Uploadzone. Eén klik en je krijgt het als pdf.",
          prent: {
            html: raam("left:6%;top:14px;width:88%;height:150px", balk("Documenten")
              + rij(map + t("Toetsen"))
              + rij(`<i class="kn-pdf" style="position:static;width:12px;height:15px;font-size:5px">W</i>` + t("Taak hoofdstuk 3.docx") + `<i class="kn-lijn" style="opacity:0"></i>` + t("⤓", "kn-grijs") + `<span id="w1-i" class="kn-pop" style="font-size:9px;font-weight:700">PDF</span>`, "", "").replace('class="kn-rij', 'id="w1-r" class="kn-rij')
              + rij(`<i class="kn-pdf" style="position:static;width:12px;height:15px;font-size:5px">PDF</i>` + t("Oplossingen.pdf") + `<i class="kn-lijn" style="opacity:0"></i>` + t("⤓", "kn-grijs")))
              + `<div id="w1-pdf" class="kn-pdf kn-pdf--groot kn-beweeg kn-weg" style="left:80%;top:60px">PDF</div>`,
            film: [[300, "aan", "#w1-i"], [500, "muis", 90, 70], [1300, "klik"], [1350, "aan", "#w1-r"], [1500, "naar", "#w1-pdf", [44, 150]], [1500, "aan", "#w1-pdf"]],
          },
        },
        {
          kop: "In je browser omgezet",
          tekst: "Krijtje zet het bestand zelf om, er gaat niets naar een andere server. Tekst, titels, lijsten, tabellen en afbeeldingen komen mee; kop- en voetteksten en sommige wiskundetekens niet. Moet het exact, bewaar dan in Word zelf als pdf. Ook Alles als één PDF neemt Word-bestanden nu mee.",
          prent: {
            html: `<div id="w2-w" class="kn-pdf kn-pdf--groot" style="left:14%;top:44px">W</div>`
              + op(40, 82, t("→", "kn-vet"), "", "w2-p")
              + `<div id="w2-pdf" class="kn-pdf kn-pdf--groot kn-pop" style="left:60%;top:44px">PDF</div>`
              + `<div id="w2-balk" class="kn-balkje" style="left:14%;right:14%;top:170px"><i></i></div>`,
            film: [[400, "aan", "#w2-balk"], [1800, "+", "#w2-balk", "is-klaar"], [1900, "aan", "#w2-pdf"]],
          },
        },
      ],
    },
  };

  // De volgorde als er op één pagina meer dan één uitleg klaarstaat.
  const volgorde = ["gesprekken", "opstellen", "afdrukdienst", "documenten", "samenvoegen", "wordpdf", "uploadzone", "reserveren", "skorePeriode", "skoreCommentaar"];
  return { uitleg, volgorde };
})();

if (typeof module !== "undefined") module.exports = KrijtjeUitleg;
if (typeof globalThis !== "undefined") globalThis.KrijtjeUitleg = KrijtjeUitleg;
