<p align="center"><img src="iconen/logo-512.png" width="128" alt="Krijtje"></p>

# Krijtje voor Smartschool

Een browserextensie met extra's voor leerkrachten in Smartschool. Ze draait
in je eigen browser, met je eigen aanmelding, en gebruikt dezelfde aanroepen
als de Smartschool-pagina zelf. Er gaat niets naar een andere server.

> Krijtje is een onafhankelijk project en is niet verbonden aan Smartschool
> of Smartbit. "Smartschool" is hun merknaam.

**[Installeren](#installeren)** · [Wat het doet](#wat-het-doet) · [Privacy](PRIVACY.md)

## Wat het doet

### Gesprekken

![Gesprekken: bovenaan wat je nog moet beantwoorden, de lijst met datumkoppen, en een geopend gesprek met het nieuwste bericht bovenaan](docs/gesprekken.png)

Een schakelaar **Gesprekken** linksboven in je berichten. Aan: je berichten
staan als gesprekken, zoals in elke mailclient. Postvak in, het archief, je
eigen mappen, Verzonden en In ontwerp komen samen, per onderwerp, het
nieuwste gesprek bovenaan. Een antwoord dat je nog aan het schrijven bent,
staat in zijn gesprek met het label **Concept** en een knop **Verder
schrijven**.

- Openklappen zet een bericht op gelezen; **Markeer als ongelezen** draait
  dat om. **Alles gelezen** doet het voor de hele lijst.
- **Beantwoorden, Beantwoord allen, Doorsturen** staan bovenaan elk bericht,
  onder de kop. Ze openen het volledige opstelvenster in de pagina (zie
  *Berichten schrijven in het venster*), met opmaak, bijlagen en ontvangers.
  Staat dat uit, dan geeft Beantwoorden een eenvoudig tekstvak onder het
  bericht (Ctrl+Enter verstuurt).
- Het geciteerde vorige bericht onder een antwoord staat dicht, achter `•••`.

- **Bijlagen** bovenaan elk gesprek, en een overzicht van alle bijlagen.
- **Sorteren en filteren**: nieuwste, oudste, ongelezen eerst, naam,
  onderwerp, langste gesprek; alle, ongelezen, met bijlage, met vlag, niet
  beantwoord.
- **Een gesprek lees je zoals in Outlook**: het nieuwste bericht bovenaan,
  scrollen gaat terug in de tijd, en alle berichten staan open. Klik op de kop
  van een bericht om het dicht te klappen; wat al in het antwoord geciteerd
  staat, zit achter de knop met drie puntjes.
- **Datumkoppen zoals in Outlook**: Vandaag, Gisteren, Eerder deze week,
  Vorige week, Eerder deze maand, en daarna per maand.
- **Te beantwoorden**: bovenaan de lijst de gesprekken van de laatste drie
  weken waarvan het laatste bericht nog geen antwoord kreeg en waarin jij bij
  naam staat, als hoofdgeadresseerde of in CC. Een bericht aan een hele groep
  telt niet. Een vraag in het bericht zet het hoger. Het kruisje haalt een
  voorstel weg ("hoeft geen antwoord"); in de lijst staat bij zulke gesprekken
  een label "Aan jou" of "CC", en de filter "Te beantwoorden" toont ze allemaal.
  Een antwoord dat je begon maar nog niet verstuurde, staat er ook, in het
  groen en bovenaan, met de knop **Bericht afmaken**.
- **Alle ontvangers**: Smartschool geeft eerst alleen de eerste ontvanger;
  "en N anderen" haalt de rest op, ook voor Kopie en Bcc.
- **De werkbalk van Smartschool blijft**: nieuw bericht (het groene kruisje),
  ophalen, beantwoorden, doorsturen, afdrukken, archiveren, verplaatsen,
  toevoegen aan het LVS, verwijderen, zoeken en de instellingen. Wat een
  bericht nodig heeft, werkt op het bericht dat je in het gesprek het laatst
  aanklikte (anders het nieuwste van het gesprek). Zoeken zet Gesprekken uit,
  want Smartschool toont zijn treffers in zijn eigen lijst.
- **Snelmenu**: rechtsklik op een gesprek in de lijst, of op de kop van een
  bericht. Alles uit het menu van Smartschool: openen, beantwoorden,
  doorsturen, afdrukken, archiveren, opslaan in Mijn documenten, toevoegen aan
  het LVS, een gekleurde markering, (on)gelezen, verplaatsen, een concept
  bewerken en verwijderen (naar de prullenmand, na bevestiging).
- **Mappen**: sleep een gesprek op een map, of verplaats het via het snelmenu.
  **Mappen beheren** maakt, hernoemt en verwijdert handmatige en slimme
  mappen.
- De lijst is versleepbaar en onthoudt zijn breedte.

![Het snelmenu bij een rechtsklik op een gesprek](docs/snelmenu.png)

![Mappen beheren: handmatige en slimme mappen](docs/mappen.png)

Smartschool kent zelf geen gesprekken. Een gesprek is een reconstructie op
onderwerp, deelnemers en tijd; zie `gesprekken/logica.js`.

### Berichten schrijven in het venster

![Een concept, meteen bewerkbaar in het venster: ontvangers, onderwerp, de editor met opmaakknoppen, en bovenaan Opslaan als concept, Verwijderen en Sluiten](docs/opstellen.png)

Smartschool opent elk bericht dat je schrijft in een pop-up, en een concept in
**In ontwerp** toont het alleen. Met Krijtje schrijf je in de pagina zelf, in
een paneel naast de mappenkolom.

- **Een concept opent meteen om verder te schrijven**: klik erop in **In
  ontwerp** en je zit in het bericht. In Gesprekken staat een antwoord in
  ontwerp ook in zijn gesprek, met **Verder schrijven**.
- **Nieuw bericht, Beantwoorden, Beantwoorden aan allen, Doorsturen**: de
  knoppen van de werkbalk, het rechtsklikmenu en Gesprekken openen het paneel
  in plaats van een pop-up. Staat er al een bericht open, dan vraagt
  Smartschool niet meer "verder met of nieuw bericht?" in een apart venster:
  het bericht dat open stond, wordt bewaard in **In ontwerp** en het nieuwe
  opent meteen.
- **Bijlage vergeten?** Schrijf je over een bijlage ("bijlage", "bijgevoegd")
  en voegde je er geen toe, dan vraagt **Versturen** eerst of dat klopt. Het
  geciteerde bericht onder een antwoord telt niet mee.
- **Alles van Smartschool zit erin**: het is het echte opstelvenster, dus met
  de ontvangers (ook co-accounts en uit de Planner), Kopie en Blinde kopie,
  bijlagen, sjablonen, bewaren in het LVS, **Versturen** en uitgesteld
  versturen, en de editor met opmaakknoppen: vet, cursief, onderlijnd, kleur,
  lijsten, uitlijnen, links, tabellen en afbeeldingen.
- **Opslaan als concept** bewaart nu meteen. Smartschool bewaart ook vanzelf,
  om de tien seconden.
- **Sluiten** bewaart eerst als concept, zoals het venster van Smartschool
  dat doet. Een leeg bericht wordt geen concept.
- **Verwijderen** haalt het concept weg, na een bevestiging. Het gaat naar de
  prullenmand.
- Na versturen gaat het paneel dicht en ververst de lijst.

Uit in het menu van Krijtje, en alles gaat weer in een pop-up.

### Stuur naar Afdrukdienst

![Het venster Stuur naar Afdrukdienst, geopend vanaf een bijlage](docs/afdrukken.png)

Een printerknop naast elk vakdocument, naast elke bijlage in Gesprekken, en
in **Mijn documenten** een knop met een kiezer. Je kiest een voorkeur uit je
afdrukcentrum, het aantal exemplaren voor jezelf, eventueel een of meer
groepen (een klas, een vakgroep; zoek op naam, en het aantal per groep is het
totaal voor die groep), de leverdatum en een opmerking.
**Bestellen** plaatst een echte opdracht op jouw naam; annuleren kan nadien
in het afdrukcentrum.

### Verkenner voor vakdocumenten

![De verkenner in de documenten van een vak: mappenboom, inhoud en het snelmenu](docs/verkenner.png)

Een schakelaar **Verkenner** bovenaan de documenten van een vak, als je ze
beheert (de pagina met **Voeg toe**). Aan: de map werkt zoals de verkenner van
Windows. Uit: de gewone pagina van Smartschool.

- **Mappenboom** links, de inhoud rechts. Dubbelklik opent een map; het pad
  bovenaan en de knop omhoog (of Backspace) brengen je terug. De pijltjes in
  de boom klappen een map open en dicht.
- **Nieuwe map** en **Hernoemen** (F2, of in de lijst zelf).
- **Verplaatsen** door te slepen: op een map in de lijst, in de boom of in het
  pad. Of met **Knippen** en **Plakken** (Ctrl+X, Ctrl+V).
- **Kopiëren** met Ctrl+C en Ctrl+V, of door te slepen met Ctrl ingedrukt. Een
  map gaat mee met alles erin; het origineel blijft staan. Plakken kan meer dan
  eens. Kopiëren lukt alleen in een vak dat in de kopieerkiezer van Smartschool
  staat, dus een zichtbaar vak.
- **Volgorde**: sleep een item tussen twee andere; de leerlingen zien dezelfde
  volgorde.
- **Uploaden**: sleep bestanden en hele mappen van je computer in de lijst of
  op een map, of kies ze met **Bestanden uploaden** en **Map uploaden**.
  Submappen worden aangemaakt, mappen die er al zijn hergebruikt. Staat een
  bestand er al, dan vraagt Krijtje of het overslaan of toch toevoegen moet.
  Een balk toont de voortgang, en **Stoppen** houdt op na het lopende bestand.
- **Zichtbaar of verborgen**: wat leerlingen niet zien, staat grijs. Het
  knopje **Zichtbaar**/**Verborgen** schakelt om; voor een hele selectie gaat
  het via het snelmenu.
- **Infokaartje**: hang met de muis over een schakelaar en je ziet hoe hij
  staat en wat een klik doet. Bij **Zichtbaar** staat erbij als een map erboven
  verborgen is (dan vinden leerlingen het toch niet), bij de schakelaar
  **Verkenner** alle sneltoetsen.
- **Snelmenu** met de rechtermuisknop: openen, downloaden, **afdrukken** (via
  Stuur naar Afdrukdienst), hernoemen, knippen, kopiëren en plakken, zichtbaar
  of verborgen, nieuwe map, uploaden, verwijderen.
- **Selecteren** met Ctrl en Shift, Ctrl+A voor alles; **Delete** verwijdert,
  altijd na een bevestiging. Een map gaat weg met alles erin.

Er wordt pas iets veranderd na een klik, een toets of een sleepbeweging van
jou. Een webpagina die in Smartschool zelf gemaakt is, hernoem je nog via de
gewone weergave.

### Skore

Twee dingen in het puntenboek: het blijft staan bij elke zoom, en een knop
opent een venster voor het vakcommentaar.

![Vakcommentaar: de hele klas met alle punten, het commentaar per leerling en rechts de voorbeelden die passen bij het resultaat](docs/vakcommentaar.png)

<img src="docs/skore-knop.png" width="520" alt="De knop Vakcommentaar linksboven in Skore, boven de klassenboom">

- **Het blijft staan bij elke zoom.** De boom, de werkbalk en het puntenboek
  staan naast elkaar in een flexibele rij. Zonder dat schuift het puntenboek
  bij sommige zoomstanden onder de boom, een halve pagina naar beneden.
- **Vakcommentaar met alle punten.** De knop **Vakcommentaar** linksboven,
  boven de klassenboom, opent een venster met de hele klas onder elkaar: per
  leerling de rapportcijfers, elke toets en taak van de periodes van dat
  rapport (met maximum en datum, rood onder de helft), en een tekstvak voor het commentaar met een teller tot het
  maximum van het rapport. **Bewaren** per leerling, of **Alles bewaren**;
  Ctrl+Enter bewaart de rij waarin je typt. Een gesloten rapport toon je
  alleen. Wat je niet bewaard hebt, blijft geel, en sluiten vraagt dan eerst.
- **Voorbeeldcommentaren, op maat van de leerling.** Klik in een tekstvak en
  rechts verschijnen je voorbeelden uit het archief van Skore (Eigen en
  School), gerangschikt op wat past bij die leerling: het soort rapport
  (`dw`, `kr`, `t`, `ex`), het semester (`sem1`, `sem2`) en het niveau op het
  rapport (`onvoldoende` onder 50, `krap` tot 60, `voldoende` tot 70, `goed`
  tot 85, `sterk` daarboven). Klik op een voorbeeld om het in te voegen;
  `$voornaam$` en `$familienaam$` worden ingevuld. Tags pas je aan bij elk
  voorbeeld, en **Huidige tekst als voorbeeld bewaren** zet een nieuw voorbeeld
  in je archief met de tags van die leerling. De tags staan in het veld Hints
  van Skore, dus de filter in Skore zelf werkt er ook mee.
- **Slotzinnen.** Een voorbeeld met de tag `slot` ("Veel succes met de
  examens!") staat apart, met **achteraan** voor deze leerling en **bij
  iedereen** voor de hele lijst. Dat vult alleen de tekstvakken; bewaren doe
  je daarna zelf.

Het venster gebruikt dezelfde aanroepen als de commentaareditor van Skore.
Kies je er een ander puntenboek, dan herlaadt de pagina bij het sluiten, want
Skore onthoudt aan de serverkant welk boek open staat.

### Reserveren

![Reserveren: de items naast elkaar, de lesuren en de dagen onder elkaar, met een keuze in het geel en onderaan de knop Reserveer](docs/reserveren.png)

Het reserveervenster als één tabel: elk lokaal of toestel is een kolom, elk
lesuur een rij, en de dagen staan onder elkaar. **Scroll naar onder voor de
volgende dag**, of kies een datum.

- **Reserveren**: klik op de vrije uren (blauw), of sleep eroverheen. Je mag uren op
  verschillende dagen en van verschillende items kiezen; **Reserveer** onderaan
  bewaart ze samen. Pas dan wordt er iets vastgelegd.
- **Wie zit er?** In een grijs vak staan de initialen. Ga erover en je ziet de
  naam en de toelichting.
- **Herhalen**: kies onderaan "ook de volgende 3 weken". Je ziet eerst welke
  dagen vrij zijn en vinkt uit wat je niet nodig hebt.
- **Verplaatsen**: sleep een groen vak naar een ander uur, een andere dag of een
  ander item, en bevestig.
- **Annuleren**: klik op een groen vak en bevestig.
- **Je lessen** uit de Planner staan bij de lesuren: je ziet meteen wanneer je 4B hebt.
- **Wat is er dan vrij?** Klik op een lesuur: wat dan bezet is, wordt vaag. Klik op
  nog een uur en je ziet wat op beide vrij is.
- **Ruilen?** Klik op een grijs vak om die collega een bericht te sturen.
- **Sleutels en afhalen**: kies je een item, dan staat de uitleg van de school erbij.
- **Je limieten**: wat je niet kan reserveren (defect, te vroeg, te ver
  vooruit) is vaag, met de reden erbij. Ook uren die
  voorbij zijn, zijn vaag. Ligt een dag te ver, dan staat er vanaf wanneer het kan.
- Van dingen met meerdere stuks staat er hoeveel er nog vrij zijn, zodra er een
  deel weg is.
- **Favorieten**: je favorieten van Smartschool staan links. Klik op de ster
  boven een kolom om er een bij te zetten of weg te halen; dat geldt ook in
  Smartschool zelf. De groene ster in de werkbalk zet ze vooraan of niet.
- Klik op een categorie om ze dicht te klappen. Krijtje onthoudt dat.

Het blauwe huisje in de werkbalk toont het scherm van Smartschool zelf.

### Aanwezigheidsmelding

<img src="docs/melding.png" width="560" alt="De aanwezigheidsmelding, nagebootst">

<sub>Nagebootste weergave; de echte melding volgt de stijl van Windows.</sub>

Bij het begin van elk lesuur een Windows-melding: **"Iedereen aanwezig bij
4B?"**, met eronder wie die voor- of namiddag een officiële afwezigheid heeft
(doktersattest, ziekenbriefje, ...).

- **Ja, registreren** vult het uurregister in: aanwezig, en afwezig voor wie
  gewettigd afwezig is. Wie al een registratie heeft (van jou of een collega),
  blijft onaangeroerd. Gelukt geeft geen tweede melding; mislukt wel.
- **Nee, zelf invullen** opent het afwezigheidsscherm.
- Geen melding als het uur al ingevuld is of als je geen les hebt.

Krijtje kent geen schooltijden: Smartschool zegt zelf welk lesuur nu loopt en
welke klas je dan hebt ("Uit Planner"). Het werkt zolang Chrome draait en je
aangemeld bent, ook zonder open Smartschool-tabblad. Aan- en uitzetten doe je
in de instellingen (klik op het icoon van Krijtje).

<img src="docs/instellingen.png" width="360" alt="Het menu van Krijtje met een schakelaar per functie">

## Installeren

Krijtje werkt in **Google Chrome** en **Microsoft Edge**, op Windows, Mac en
Chromebook. Het duurt twee minuten.

> Krijtje staat nog niet in de Chrome Web Store. Daarom gaat het nu via
> "ontwikkelaarsmodus": dat klinkt technischer dan het is, en het is
> dezelfde weg die elke extensie-maker gebruikt.

**1. Download Krijtje**

[**krijtje.zip downloaden**](https://github.com/Klaasvdb/krijtje/releases/latest/download/krijtje.zip)

Open de map Downloads, klik met de rechtermuisknop op `krijtje.zip` en kies
**Alles uitpakken**. Zet de map `krijtje` op een plek waar ze kan blijven
staan, bijvoorbeeld in Documenten. Chrome laadt Krijtje elke keer uit die map:
verwijder je ze, dan verdwijnt Krijtje.

**2. Open de extensiepagina**

Typ in de adresbalk van Chrome `chrome://extensions` en druk op Enter.
In Edge is dat `edge://extensions`.

**3. Zet Ontwikkelaarsmodus aan**

Chrome: de schakelaar rechtsboven. Edge: in de kolom links, onderaan.

**4. Laad Krijtje**

Klik op **Uitgepakte extensie laden** en kies de map `krijtje` (de map waarin
`manifest.json` staat, niet de zip). Krijtje staat nu in de lijst.

**5. Klaar**

Open Smartschool en ga naar je berichten. Linksboven staat de schakelaar
**Gesprekken**. Klik op het puzzelstukje rechtsboven in Chrome en zet Krijtje
vast met de punaise. Een klik op het icoon opent het menu: elke functie
(Gesprekken, Berichten schrijven in het venster, Afdrukdienst, Documentenverkenner, Skore-Vakcommentaar, de
zoomreparatie van Skore, Reserveren en de aanwezigheidsmelding) heeft daar een eigen
schakelaar. Standaard staat alles aan; een wijziging geldt vanaf het volgende
laden van de pagina, en de knop "Smartschool-tabblad herladen" doet dat meteen.

Gebruik je de aanwezigheidsmelding, kijk dan of Windows meldingen van Chrome
toelaat: *Instellingen > Systeem > Meldingen > Google Chrome*.

### Bijwerken

Download de nieuwste [krijtje.zip](https://github.com/Klaasvdb/krijtje/releases/latest/download/krijtje.zip),
pak hem uit **over** de oude map heen (bestanden vervangen), en klik op
`chrome://extensions` bij Krijtje op het ronde pijltje. Herlaad daarna
Smartschool.

### Verwijderen

Op `chrome://extensions` bij Krijtje op **Verwijderen**, en daarna de map.

### Werkt het niet?

- **Geen schakelaar Gesprekken?** Herlaad de Smartschool-pagina (F5).
- **Chrome meldt "Extensies in ontwikkelaarsmodus uitschakelen"?** Klik op het
  kruisje; Chrome vraagt dat soms bij het opstarten. Kies niet *Uitschakelen*.
- **Je school beheert Chrome** en de knop *Uitgepakte extensie laden*
  ontbreekt? Dan laat je ICT-beheerder dit niet toe. Vraag het hen, of wacht
  op de versie in de Chrome Web Store.

## Opbouw

| map | wat |
|---|---|
| `berichten/` | berichten schrijven in de pagina; `brug.js` vangt de pop-ups op in de pagina zelf, `kader.js` draait in het paneel |
| `gesprekken/` | de gespreksweergave in het postvak; `brug.js` draait in de pagina zelf voor de vensters van Smartschool |
| `afdrukken/` | Stuur naar Afdrukdienst |
| `documenten/` | de verkenner voor de documenten van een vak |
| `skore/` | de schikking van het puntenboek en het venster Vakcommentaar |
| `reserveren/` | lokalen en materiaal reserveren in één tabel |
| `aanwezigheid/` | de aanwezigheidsmelding (achtergrondproces) |
| `instellingen/` | het menu met de schakelaars; `aan.js` vraagt per functie of ze aan staat |
| `iconen/` | het logo |
| `docs/` | de prenten in deze README, gemaakt met verzonnen gegevens |
| `test/` | `node test/gesprekken.test.cjs`, `node test/berichten.test.cjs`, `node test/aanwezigheid.test.mjs`, `node test/documenten.test.cjs`; de verkenner in Chrome tegen een nepserver: `python test/documenten-e2e/verkenner_test.py` (Playwright); Skore met verzonnen punten: `python test/skore-e2e/nepserver.py`, dan http://127.0.0.1:8766/SkoreGradebook; Reserveren: `node test/reserveren.test.cjs` en `python test/reserveren-e2e/reserveren_test.py` (Playwright) |

Elke functie staat in een eigen map, zodat ze later apart aan en uit kan.

## Een fout melden

Smartschool verandert af en toe zijn pagina's. Open een issue met wat je zag;
zet er geen namen of berichten van leerlingen in.

## Licentie

MIT, zie `LICENSE`.
