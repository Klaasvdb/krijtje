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
eigen mappen en Verzonden komen samen, per onderwerp, het nieuwste gesprek
bovenaan.

- Openklappen zet een bericht op gelezen; **Markeer als ongelezen** draait
  dat om. **Alles gelezen** doet het voor de hele lijst.
- **Antwoorden in het venster**: een tekstvak onder het bericht, Ctrl+Enter
  verstuurt. Voor opmaak of bijlagen is er het gewone venster.
- Het geciteerde vorige bericht onder een antwoord staat dicht, achter `•••`.

![Antwoorden in het venster, onder het nieuwste bericht van het gesprek](docs/antwoorden.png)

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

### Alles als één PDF

![Alles als één PDF: de bestanden per leerling, en bovenaan met naam wat niet mee kan](docs/samenvoegen.png)

Bij een map in **Documenten** (ook in de verkenner) staan twee knoppen
linksboven. In de **Uploadzone** staan ze als symbolen in de werkbalk naast de
boom, achter Downloaden, zodra je een uploadmap kiest; linksboven staat daar
de schakelaar **Krijtje**, waarmee je Krijtjes symbolen aan- en uitzet.

- **Download alles als één PDF bestand** haalt alle bestanden op en voegt ze
  samen tot één pdf.
- **Verstuur naar afdrukdienst** doet hetzelfde en opent dan het venster Stuur
  naar Afdrukdienst. Er wordt pas besteld als je daar op **Bestellen** klikt.

Eerst zie je wat er in de pdf komt. Een dubbele of oude versie vink je uit.

- **Pdf's en foto's** (jpg, png en zo) gaan mee. Een foto van een telefoon staat
  rechtop en vult een A4. **Word-bestanden** (.docx) gaan omgezet mee als
  [Word als pdf](#word-als-pdf) aan staat; ze dragen dan "let op: omgezet uit
  Word".
- **Wat niet mee kan, staat met naam bovenaan**, in het rood: een oud
  Word-bestand (.doc), een presentatie, een kapotte of beveiligde pdf, een
  bestand zonder toegang. Je downloadt het
  van daar apart. Er valt nooit stil een werk weg: telt Smartschool bij een
  leerling meer bestanden dan Krijtje vond, dan staat dat er ook.
- **Dubbelzijdig afdrukken**: elke leerling (of elk bestand) begint op een nieuw
  blad. Dat kan je uitzetten.
- **Volgorde**: op naam van de leerling, of zoals in Smartschool. Een groepswerk
  komt er één keer in.
- **Submappen** zitten er niet in, tenzij je dat aanvinkt.

Alles gebeurt in je browser, met [pdf-lib](https://pdf-lib.js.org). Een foto in
HEIC (iPhone) kan Chrome niet lezen.

### Word als pdf

![Een Word-bestand in Documenten met het pdf-icoon ernaast, en de pdf die eruit komt](docs/wordpdf.png)

Naast de downloadpijl van elk Word-bestand (.docx) staat een **pdf-icoon**: in
**Documenten** en bij de ingediende bestanden van een leerling in de
**Uploadzone**. In de verkenner staat **Download als pdf** in het menu van de
rechtermuisknop. Ook [Alles als één PDF](#alles-als-één-pdf) neemt
Word-bestanden zo mee.

Smartschool kan zelf geen Word naar pdf omzetten, en Krijtje stuurt niets naar
een andere server. Daarom zet Krijtje het bestand **in je browser** om. Dat
benadert Word, maar is niet exact:

- wel: tekst met vet, cursief, onderlijnd, grootte en kleur, titels,
  uitlijning, inspringen, opsommingen en nummering, tabellen, afbeeldingen
  (png en jpg), paginagrootte, marges en pagina-einden;
- niet: kop- en voetteksten, tekstvakken, kolommen, formules (hun tekst wel),
  en tekens buiten de westerse tekenset: die worden "?" (een wortelteken
  wordt V, ≤ wordt <=). Het lettertype wordt
  Helvetica, Times of Courier.

Moet de pdf er precies uitzien als in Word, bewaar hem dan in Word zelf als pdf
(Bestand, Opslaan als, PDF). Een oud Word-bestand (.doc) kan Krijtje niet
lezen.

### Herinnering in de Uploadzone

![Herinnering sturen: per klas wie nog niets indiende, de ontvangers en de tekst, voor er iets vertrekt](docs/herinnering.png)

In de **Uploadzone**: de envelop **Herinnering sturen** in de werkbalk naast
de boom, achter de symbolen van Alles als één PDF. Kies eerst een uploadmap.
De schakelaar **Krijtje** linksboven zet de symbolen aan en uit.

- Krijtje zoekt wie in het vak zit (zoals onder Studiegenoten) en wie in de
  uploadmap nog **geen enkel bestand** heeft.
- Een uploadmap weet niet voor welke klas ze bedoeld is. Daarom zie je per
  klas hoeveel er nog ontbreken. Standaard staan alleen de klassen aan waarin
  al iemand iets indiende; een andere klas vink je zelf aan.
- Je ziet elke ontvanger met naam en kan iemand uitvinken. Het onderwerp en de
  tekst pas je aan zoals je wil.
- Er vertrekt **pas iets als je op Versturen klikt**. Elke leerling krijgt een
  **eigen bericht** van jou: niemand ziet wie nog een herinnering kreeg. De
  berichten staan daarna in je Verzonden.
- Krijtje gebruikt Smartschools eigen opstelvenster en kijkt voor elk bericht
  na dat er precies één ontvanger is. Loopt er iets mis, dan stopt Krijtje en
  zie je bij wie; wie al een bericht kreeg, krijgt geen tweede.

### Verbeteringen uploaden in de Uploadzone

![Verbeteringen uploaden: elke verbeterde pdf bij een leerling, met commentaar, voor er iets wordt opgeladen](docs/verbeteren.png)

Heb je de ingediende pdf's verbeterd (met je feedback erin), dan zet Krijtje
ze in één keer terug bij de juiste leerlingen. In de **Uploadzone**: het
symbool **Verbeteringen uploaden** in de werkbalk naast de boom (Smartschools
eigen icoon voor Verbeteren), achter de andere symbolen van Krijtje. Kies
eerst een uploadmap.

- Klik op **Map kiezen...** en kies de map met je verbeterde pdf's. Andere
  bestanden slaat Krijtje over.
- Krijtje zoekt bij elke pdf de leerling: aan de **naam van de leerling** in
  de bestandsnaam of in de naam van een map (bijvoorbeeld een map per
  leerling), of aan de **naam van het bestand** dat de leerling indiende
  ("taak lotte.pdf" vindt "taak lotte_verbeterd.pdf" terug).
- Wat Krijtje niet vindt, staat bovenaan: daar kies je zelf de leerling.
  Diende iemand meer bestanden in, dan staat er "kijk na" en kies je zo nodig
  het juiste bestand. Een pdf vink je uit als hij niet mee moet.
- Het commentaar (niet verplicht) krijgt elke leerling, en je kiest zoals in
  Smartschool of de leerling nog één nieuw bestand mag uploaden.
- Er gaat **pas iets naar Smartschool als je op Opladen klikt**. Krijtje doet
  per leerling wat de knop Verbeteren doet; loopt er iets mis, dan stopt het
  en zie je bij wie. Wat al opgeladen is, gaat geen tweede keer.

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

De schakelaar **Reserveren** linksboven toont het scherm van Smartschool zelf.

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
(Gesprekken, Afdrukdienst, Documentenverkenner, Alles als één PDF, Word als pdf, de herinnering en de verbeteringen in de Uploadzone, Skore-Vakcommentaar, de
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
| `gesprekken/` | de gespreksweergave in het postvak; `brug.js` draait in de pagina zelf voor de vensters van Smartschool |
| `afdrukken/` | Stuur naar Afdrukdienst |
| `documenten/` | de verkenner voor de documenten van een vak |
| `herinnering/` | in de Uploadzone wie nog niets indiende een bericht sturen |
| `verbeteren/` | in de Uploadzone een map met verbeterde pdf's bij de juiste leerlingen zetten |
| `wordpdf/` | een Word-bestand als pdf downloaden; `word.js` zet een .docx in de browser om, met pdf-lib |
| `samenvoegen/` | alle bestanden van een map of uploadmap als één pdf; `pdf-lib.min.js` is [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 (MIT), ongewijzigd op de verwijzing naar de source map na |
| `skore/` | de schikking van het puntenboek en het venster Vakcommentaar |
| `reserveren/` | lokalen en materiaal reserveren in één tabel |
| `aanwezigheid/` | de aanwezigheidsmelding (achtergrondproces) |
| `instellingen/` | het menu met de schakelaars; `aan.js` vraagt per functie of ze aan staat; `venster.css` is het venster in de stijl van Smartschool, voor Alles als één PDF, de herinnering en de verbeteringen; `uploadzone.js` is de schakelaar Krijtje linksboven in de Uploadzone |
| `iconen/` | het logo |
| `docs/` | de prenten in deze README, gemaakt met verzonnen gegevens |
| `test/` | `node test/gesprekken.test.cjs`, `node test/aanwezigheid.test.mjs`, `node test/documenten.test.cjs`; de verkenner in Chrome tegen een nepserver: `python test/documenten-e2e/verkenner_test.py` (Playwright); Skore met verzonnen punten: `python test/skore-e2e/nepserver.py`, dan http://127.0.0.1:8766/SkoreGradebook; Reserveren: `node test/reserveren.test.cjs` en `python test/reserveren-e2e/reserveren_test.py` (Playwright); Alles als één PDF: `node test/samenvoegen.test.cjs` en `python test/samenvoegen-e2e/samenvoegen_test.py` (Playwright, pypdf, PyMuPDF, Pillow); Herinnering: `node test/herinnering.test.cjs` en `python test/herinnering-e2e/herinnering_test.py` (Playwright, tegen dezelfde nepserver; er vertrekt niets); Verbeteren: `node test/verbeteren.test.cjs` en `python test/verbeteren-e2e/verbeteren_test.py` (idem); Word als pdf: `node test/wordpdf.test.cjs` en `python test/wordpdf-e2e/wordpdf_test.py` (idem). De nepservers laden `test/smartschool-stijl.css`, een uittreksel van Smartschools eigen stijl. |

Elke functie staat in een eigen map, zodat ze later apart aan en uit kan.

## Een fout melden

Smartschool verandert af en toe zijn pagina's. Open een issue met wat je zag;
zet er geen namen of berichten van leerlingen in.

## Licentie

MIT, zie `LICENSE`. De meegeleverde bibliotheek pdf-lib is ook MIT, zie
`samenvoegen/pdf-lib.LICENSE.md`.
