<p align="center"><img src="iconen/logo-512.png" width="128" alt="Krijtje"></p>

# Krijtje voor Smartschool

Een browserextensie met extra's voor leerkrachten in Smartschool.

- Draait in **je eigen browser**, met **je eigen aanmelding**.
- Gebruikt **dezelfde aanroepen** als de Smartschool-pagina zelf.
- Er gaat **niets naar een andere server**.
- Alles ziet eruit **zoals Smartschool zelf**: dezelfde knoppen, titels en kleuren.

> Krijtje is een onafhankelijk project en is niet verbonden aan Smartschool
> of Smartbit. "Smartschool" is hun merknaam.

**[Installeren](#installeren)** · [Wat het doet](#wat-het-doet) · [Veiligheid](#veiligheid) · [Privacy](PRIVACY.md) · [Website](https://www.klanke.be/krijtje/)

## Wat het doet

- [Gesprekken](#gesprekken): je berichten als gesprekken, zoals in een mailprogramma
- [Berichten schrijven in het venster](#berichten-schrijven-in-het-venster): geen pop-ups meer, concepten meteen bewerkbaar
- [Stuur naar Afdrukdienst](#stuur-naar-afdrukdienst): een printerknop bij elk document
- [Afdrukcentrum op één scherm](#afdrukcentrum-op-één-scherm): een nieuwe afdrukopdracht zonder drie stappen
- [Verkenner voor vakdocumenten](#verkenner-voor-vakdocumenten): vakdocumenten beheren zoals in Windows
- [Alles als één PDF](#alles-als-één-pdf): een hele map of uploadmap in één pdf
- [Word als pdf](#word-als-pdf): een Word-bestand met één klik als pdf, in je browser omgezet
- [Herinnering in de Uploadzone](#herinnering-in-de-uploadzone): wie nog niets indiende een bericht sturen
- [Skore](#skore): een puntenboek dat blijft staan, en vakcommentaar met alle punten
- [Reserveren](#reserveren): lokalen en materiaal in één tabel
- [Aanwezigheidsmelding](#aanwezigheidsmelding): "Iedereen aanwezig?" bij elk lesuur
- [Nieuw in Krijtje](#nieuw-in-krijtje): een korte, bewegende uitleg bij elk scherm

### Gesprekken

![Gesprekken: bovenaan wat je nog moet beantwoorden, de lijst met datumkoppen, en een geopend gesprek met het nieuwste bericht bovenaan](docs/gesprekken.png)

- **Schakelaar Gesprekken** linksboven in je berichten.
- **Aan**: je berichten staan als gesprekken, zoals in elke mailclient.
  - Postvak in, het archief, je eigen mappen, Verzonden en In ontwerp komen samen.
  - Een antwoord dat je nog aan het schrijven bent, staat in zijn gesprek met
    het label **Concept** en een knop **Verder schrijven**.
  - Per onderwerp, het nieuwste gesprek bovenaan.
- **Inlezen**: Smartschool geeft vijftig berichten per keer, en een voor een.
  - Eerst komen van elke map de nieuwste vijftig: na een paar seconden staan
    alle recente gesprekken heel in beeld. Daarna de oudere, op de achtergrond;
    wat je aanklikt, gaat voor.
  - **Vernieuwen** (en na versturen of het sluiten van het opstelvenster) haalt
    alleen de nieuwste vijftig per map opnieuw op; wat elders verwijderd of
    verplaatst werd, valt eruit. **Shift+klik** op Vernieuwen leest alles opnieuw in.
  - Ga je in hetzelfde tabblad terug naar Berichten, dan staat de lijst er
    meteen en wordt alleen het nieuwste opgehaald. Krijtje onthoudt daarvoor de
    koppen (afzender, onderwerp, datum, geen inhoud) in dat tabblad; sluit je
    het, dan zijn ze weg.

**Lezen**

- **Een gesprek lees je zoals in Outlook**:
  - het nieuwste bericht bovenaan, scrollen gaat terug in de tijd;
  - alle berichten staan open; klik op de kop van een bericht om het dicht te klappen;
  - wat al in het antwoord geciteerd staat, zit achter de knop `•••`.
- **Datumkoppen**: Vandaag, Gisteren, Eerder deze week, Vorige week, Eerder deze
  maand, en daarna per maand.
- **Gelezen**:
  - openklappen zet een bericht op gelezen;
  - **Markeer als ongelezen** draait dat om;
  - **Alles gelezen** doet het voor de hele lijst.
- **Alle ontvangers**: Smartschool geeft eerst alleen de eerste ontvanger;
  "en N anderen" haalt de rest op, ook voor Kopie en Bcc.
- **Bijlagen** bovenaan elk gesprek, en een overzicht van alle bijlagen.

**Antwoorden**

- **Beantwoorden, Beantwoord allen, Doorsturen** staan bovenaan elk bericht, onder de kop.
  - Ze openen het volledige opstelvenster in het gesprek zelf, net onder die
    knoppen (zie *Berichten schrijven in het venster*), met opmaak, bijlagen en
    ontvangers, compact: Kopie en Blinde kopie achter **Kopie/Bcc**, en het
    vorige bericht onder je antwoord dicht achter `•••` (het gaat wel mee).
  - Kies je een ander gesprek, dan wordt wat je schreef bewaard als concept.
  - Staat dat uit, dan geeft Beantwoorden een eenvoudig tekstvak onder het
    bericht (Ctrl+Enter verstuurt).

![Antwoorden in het venster, onder het nieuwste bericht van het gesprek](docs/antwoorden.png)

- **Te beantwoorden** bovenaan de lijst:
  - gesprekken van de laatste drie weken waarvan het laatste bericht nog geen antwoord kreeg;
  - alleen als jij bij naam staat, als hoofdgeadresseerde of in CC; een bericht aan een hele groep telt niet;
  - een vraag in het bericht zet het hoger;
  - het kruisje haalt een voorstel weg ("hoeft geen antwoord");
  - in de lijst staat een label "Aan jou" of "CC", en de filter "Te beantwoorden" toont ze allemaal;
  - een antwoord dat je begon maar nog niet verstuurde, staat er ook, in het
    groen en bovenaan, met de knop **Bericht afmaken**.
  - een antwoord dat je inplande (uitgesteld versturen) telt al als antwoord:
    het gesprek verdwijnt uit Te beantwoorden en krijgt het label **Ingepland**.
    Schrap je het ingeplande bericht, dan komt het gesprek terug. Het label zegt
    wanneer het vertrekt; het gesprek zelf blijft in de lijst op de datum van het
    laatste bericht dat er al is. Verwijder je het gesprek, dan zegt Krijtje eerst
    dat het ingeplande bericht niet meer verstuurd wordt.
  - wil je dat niet, zet dan **Gesprekken: Te beantwoorden** uit in het menu van
    Krijtje: dan verdwijnen het vak en de filter, de rest van Gesprekken blijft.

**Ordenen**

- **Sorteren**: nieuwste, oudste, ongelezen eerst, naam, onderwerp, langste gesprek.
- **Filteren**: alle, ongelezen, met bijlage, met vlag, niet beantwoord.
- **Mappen**:
  - sleep een gesprek op een map, of verplaats het via het snelmenu;
  - **Mappen beheren** maakt, hernoemt en verwijdert handmatige en slimme mappen.
- De lijst is versleepbaar en onthoudt zijn breedte.

**De knoppen van Smartschool blijven**

- **De werkbalk**: nieuw bericht (het groene kruisje), ophalen, beantwoorden,
  doorsturen, afdrukken, archiveren, verplaatsen, toevoegen aan het LVS,
  verwijderen, zoeken en de instellingen.
  - Wat een bericht nodig heeft, werkt op het bericht dat je in het gesprek het
    laatst aanklikte (anders het nieuwste van het gesprek).
  - Zoeken zet Gesprekken uit, want Smartschool toont zijn treffers in zijn eigen lijst.
- **Snelmenu**: rechtsklik op een gesprek in de lijst, of op de kop van een bericht.
  - Openen, beantwoorden, doorsturen, afdrukken, archiveren.
  - Opslaan in Mijn documenten, toevoegen aan het LVS.
  - Een gekleurde markering, (on)gelezen, verplaatsen.
  - Een concept bewerken, en verwijderen (naar de prullenmand, na bevestiging).

![Het snelmenu bij een rechtsklik op een gesprek](docs/snelmenu.png)

![Mappen beheren: handmatige en slimme mappen](docs/mappen.png)

Smartschool kent zelf geen gesprekken. Een gesprek is een reconstructie op
onderwerp, deelnemers en tijd; zie `gesprekken/logica.js`.

### Berichten schrijven in het venster

![Een concept, meteen bewerkbaar in het venster: ontvangers, onderwerp, de editor met opmaakknoppen, en bovenaan Opslaan als concept, Verwijderen en Sluiten](docs/opstellen.png)

- **Geen pop-ups meer**: Smartschool opent elk bericht dat je schrijft in een
  pop-up. Met Krijtje schrijf je in de pagina zelf, in een paneel naast de mappenkolom.
- **Een concept opent meteen om verder te schrijven**:
  - klik erop in **In ontwerp** en je zit in het bericht;
  - in Gesprekken staat een antwoord in ontwerp in zijn gesprek, met **Verder schrijven**.
- **Nieuw bericht, Beantwoorden, Beantwoorden aan allen, Doorsturen** openen het
  paneel, vanuit de werkbalk, het rechtsklikmenu en Gesprekken.
  - Staat er al een bericht open, dan vraagt Smartschool niet meer "verder met
    of nieuw bericht?".
  - Het bericht dat open stond, wordt bewaard in **In ontwerp**; het nieuwe opent meteen.
- **Bijlage vergeten?**
  - Schrijf je over een bijlage ("bijlage", "bijgevoegd") zonder er een toe te
    voegen, dan vraagt **Versturen** eerst of dat klopt.
  - Het geciteerde bericht onder een antwoord telt niet mee.
- **Alles van Smartschool zit erin**, want het is het echte opstelvenster:
  - ontvangers (ook co-accounts en uit de Planner), Kopie en Blinde kopie;
  - bijlagen, sjablonen, bewaren in het LVS;
  - **Versturen** en uitgesteld versturen;
  - de editor met opmaakknoppen: vet, cursief, onderlijnd, kleur, lijsten,
    uitlijnen, links, tabellen en afbeeldingen.
- **Opslaan als concept** bewaart meteen; Smartschool bewaart ook vanzelf, om de tien seconden.
- **Sluiten** bewaart eerst als concept. Een leeg bericht wordt geen concept.
- **Verwijderen** haalt het concept weg, na een bevestiging, naar de prullenmand.
- Na versturen gaat het paneel dicht en ververst de lijst.
- Uit in het menu van Krijtje, en alles gaat weer in een pop-up.

### Stuur naar Afdrukdienst

- **Waar**: een printerknop
  - naast elk vakdocument (ook Afdrukken... in de verkenner);
  - naast elke bijlage in Gesprekken;
  - in **Mijn documenten**, met een kiezer.
- **Wat er gebeurt**: het venster van [Afdrukcentrum op één
  scherm](#afdrukcentrum-op-één-scherm) opent, met het bestand al gekozen. Krijtje
  haalt het op en uploadt het meteen; jij kiest voor jezelf, je Mijn groepen en
  je printinstelling.
- Alleen pdf's: dat neemt de afdrukdienst. Een Word-bestand zegt het venster meteen.
- Ook **Alles als één PDF** stuurt zijn pdf naar dit venster.

### Afdrukcentrum op één scherm

![Nieuwe afdrukopdracht op één scherm: het bestand uploadt nog, voor jezelf en een groep zijn al aangevinkt, de printinstelling gekozen](docs/afdrukdienst.png)

- **Waar**: in het afdrukcentrum, de **+** (Nieuwe afdrukopdracht).
  - Linksboven staat de schakelaar **Krijtje**. Uit: weer Smartschools eigen
    venster in drie stappen.
- **Alles op één scherm**, in plaats van bestand, instellingen en ontvangers
  na elkaar:
  - het **bestand**, of meerdere tegelijk (pdf's). Ze uploaden meteen; ondertussen
    vul je de rest in. Elk bestand wordt een eigen opdracht, met dezelfde keuzes.
    Het vak kleurt blauw tijdens het uploaden en groen als het binnen is,
    zoals bij Smartschool;
  - bovenaan **Voor jezelf**, met een aantal. Dat werkt ook zonder groep
    (bij Smartschool werkt "Kopie voor mezelf" pas als je ook een klas of
    persoon kiest);
  - je **Mijn groepen**, met de groene ster zoals in Smartschools
    personenkiezer. Het vakje staat rechts; aangeduid kleurt het groen, met een vink.
    Het aantal staat al op het aantal leden; het is het totaal voor die groep;
  - daaronder een **zoekveld** voor elke andere klas, groep of leerling. Wat je
    kiest, komt als aangevinkte rij erboven te staan (een klas met haar aantal
    leerlingen, een leerling met 1). Enter kiest de eerste treffer en bestelt niet;
  - je **printinstelling**: de afdrukprofielen uit je afdrukcentrum, in een
    keuzelijst, met een korte samenvatting. Krijtje onthoudt je vorige keuze.
    Net als Smartschools eigen venster stuurt Krijtje alleen de instellingen mee
    die je school nu toont; een waarde in een oud profiel die niet meer bestaat,
    wordt de standaard van je school.
    Met **Nieuwe printinstelling** maak je er ter plaatse een bij: een naam en je
    keuzes, vertrekkend van wat gekozen staat. Ze komt als afdrukprofiel in je
    afdrukcentrum, dus ook in Smartschools eigen venster;
  - de **leverdatum** (standaard de volgende werkdag om 8 u) en een
    **opmerking**.
- **Bestellen** plaatst een echte opdracht op jouw naam. Uploadt het bestand
  nog, dan wacht de knop tot het klaar is. Er komt geen venster meer achteraf;
  je ziet meteen wat er besteld is. Weigert het afdrukcentrum iets, dan zegt
  Krijtje waarom, in de woorden van Smartschool.

![Zoeken onder Mijn groepen: een klas en een leerling zijn al gekozen, de treffers voor "4b" staan onder het zoekveld](docs/afdrukdienst-zoeken.png)

![Een nieuwe printinstelling maken onder de keuzelijst: naam, papierformaat, kleur, dubbelzijdig, nietjes, perforeren, verantwoordelijkheid en boekje](docs/afdrukdienst-profiel.png)

- Mijn groepen maak je in Smartschools eigen personenkiezer, onder Mijn groepen.
- **Slepen kan overal**: laat een pdf los waar je wil op het afdrukcentrum, en
  het venster opent met dat bestand. Staat het venster al open, dan neemt heel
  het scherm het bestand aan. Tijdens het slepen zie je Smartschools eigen
  sleepvlak: een blauwe stippelrand met "Bestand hier loslaten om te uploaden."

![Een pdf boven het afdrukcentrum slepen: Smartschools sleepvlak over heel het scherm](docs/afdrukdienst-slepen.png)

### Verkenner voor vakdocumenten

![De verkenner in de documenten van een vak: mappenboom, inhoud en het snelmenu](docs/verkenner.png)

- **Schakelaar Verkenner** bovenaan de documenten van een vak, als je ze beheert
  (de pagina met **Voeg toe**).
  - Aan: de map werkt zoals de verkenner van Windows.
  - Uit: de gewone pagina van Smartschool.

**Bladeren**

- **Mappenboom** links, de inhoud rechts.
- Dubbelklik opent een map; het pad bovenaan en de knop omhoog (of Backspace)
  brengen je terug.
- De pijltjes in de boom klappen een map open en dicht.
- **Selecteren** met Ctrl en Shift, Ctrl+A voor alles.

**Ordenen**

- **Nieuwe map** en **Hernoemen** (F2, of in de lijst zelf).
- **Verplaatsen**:
  - slepen op een map in de lijst, in de boom of in het pad;
  - of **Knippen** en **Plakken** (Ctrl+X, Ctrl+V).
- **Kopiëren**:
  - Ctrl+C en Ctrl+V, of slepen met Ctrl ingedrukt;
  - een map gaat mee met alles erin; het origineel blijft staan;
  - plakken kan meer dan eens;
  - lukt alleen in een vak dat in de kopieerkiezer van Smartschool staat, dus een zichtbaar vak.
- **Volgorde**: sleep een item tussen twee andere; de leerlingen zien dezelfde volgorde.
- **Delete** verwijdert, altijd na een bevestiging. Een map gaat weg met alles erin.

**Uploaden**

- Sleep bestanden en hele mappen van je computer in de lijst of op een map.
- Of kies ze met **Bestanden uploaden** en **Map uploaden**.
- Submappen worden aangemaakt; mappen die er al zijn, worden hergebruikt.
- Staat een bestand er al, dan vraagt Krijtje: overslaan of toch toevoegen?
- Een balk toont de voortgang; **Stoppen** houdt op na het lopende bestand.

**Zichtbaarheid en hulp**

- **Zichtbaar of verborgen**:
  - wat leerlingen niet zien, staat grijs;
  - het knopje **Zichtbaar**/**Verborgen** schakelt om;
  - voor een hele selectie gaat het via het snelmenu.
- **Infokaartje**: hang met de muis over een schakelaar en je ziet hoe hij staat
  en wat een klik doet.
  - Bij **Zichtbaar**: of een map erboven verborgen is (dan vinden leerlingen het toch niet).
  - Bij de schakelaar **Verkenner**: alle sneltoetsen.
- **Snelmenu** met de rechtermuisknop: openen, downloaden, **afdrukken** (via
  Stuur naar Afdrukdienst), hernoemen, knippen, kopiëren en plakken, zichtbaar
  of verborgen, nieuwe map, uploaden, verwijderen.

**Goed om te weten**

- Er verandert pas iets na een klik, een toets of een sleepbeweging van jou.
- Een webpagina die in Smartschool zelf gemaakt is, hernoem je nog via de gewone weergave.

### Alles als één PDF

![Alles als één PDF: de bestanden per leerling, en bovenaan met naam wat niet mee kan](docs/samenvoegen.png)

- **Waar**:
  - in **Documenten** (ook in de verkenner): twee knoppen linksboven bij een map;
  - in de **Uploadzone**: twee symbolen in de werkbalk naast de boom, achter
    Downloaden, zodra je een uploadmap kiest. Linksboven staat daar de
    schakelaar **Krijtje**, die Krijtjes symbolen aan- en uitzet.
- **Download alles als één PDF bestand** haalt alle bestanden op en voegt ze
  samen tot één pdf.
- **Verstuur naar afdrukdienst** doet hetzelfde en opent dan Stuur naar
  Afdrukdienst. Er wordt pas besteld als je daar op **Bestellen** klikt.

**Eerst zie je wat er in de pdf komt**

- Een dubbele of oude versie vink je uit.
- **Pdf's en foto's** (jpg, png en zo) gaan mee. Een foto van een telefoon staat
  rechtop en vult een A4. **Word-bestanden** (.docx) gaan omgezet mee als
  [Word als pdf](#word-als-pdf) aan staat; ze dragen dan "let op: omgezet uit
  Word".
- **Wat niet mee kan, staat met naam bovenaan**:
  - een oud Word-bestand (.doc), een presentatie, een kapotte of beveiligde
    pdf, een bestand zonder toegang;
  - je downloadt het van daar apart;
  - er valt nooit stil een werk weg: telt Smartschool bij een leerling meer
    bestanden dan Krijtje vond, dan staat dat er ook.
- **Dubbelzijdig afdrukken**: elke leerling (of elk bestand) begint op een nieuw
  blad. Dat kan je uitzetten.
- **Volgorde**: op naam van de leerling, of zoals in Smartschool. Een groepswerk
  komt er één keer in.
- **Submappen** zitten er niet in, tenzij je dat aanvinkt.

**Goed om te weten**

- Alles gebeurt in je browser, met [pdf-lib](https://pdf-lib.js.org).
- Een foto in HEIC (iPhone) kan Chrome niet lezen.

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

- **Waar**: de envelop **Herinnering sturen** in de werkbalk van de
  **Uploadzone**, achter de symbolen van Alles als één PDF. Kies eerst een uploadmap.
- **Wie**: Krijtje zoekt wie in het vak zit (zoals onder Studiegenoten) en wie
  in de uploadmap nog **geen enkel bestand** heeft.
- **Per klas**: een uploadmap weet niet voor welke klas ze bedoeld is.
  - Je ziet per klas hoeveel er nog ontbreken.
  - Standaard staan alleen de klassen aan waarin al iemand iets indiende; een
    andere klas vink je zelf aan.
- **Nakijken voor het vertrekt**:
  - elke ontvanger staat er met naam; je kan iemand uitvinken;
  - het onderwerp en de tekst pas je aan zoals je wil.
- **Versturen**:
  - er vertrekt **pas iets als je op Versturen klikt**;
  - elke leerling krijgt een **eigen bericht** van jou: niemand ziet wie nog een herinnering kreeg;
  - de berichten staan daarna in je Verzonden.
- **Veilig**:
  - Krijtje gebruikt Smartschools eigen opstelvenster en kijkt voor elk bericht
    na dat er precies één ontvanger is;
  - loopt er iets mis, dan stopt Krijtje en zie je bij wie;
  - wie al een bericht kreeg, krijgt geen tweede.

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

![Vakcommentaar: de hele klas met alle punten, het commentaar per leerling en rechts de voorbeelden die passen bij het resultaat](docs/vakcommentaar.png)

<img src="docs/skore-knop.png" width="520" alt="De knop Vakcommentaar linksboven in Skore, boven de klassenboom">

**Het blijft staan bij elke zoom**

- De boom, de werkbalk en het puntenboek staan naast elkaar in een flexibele rij.
- Zonder dat schuift het puntenboek bij sommige zoomstanden onder de boom, een
  halve pagina naar beneden.

**Je gekozen periode blijft staan**

- Kies bovenaan een periode (bv. *Examen Kerst*) of een rapport, en open een
  andere klas: je keuze staat er nog. Skore springt anders telkens terug naar
  de periode die de school actief zette, zoals *Dagelijks werk*.
- Ook tussen jaren met een eigen lijst periodes: Krijtje zoekt dan dezelfde
  korte naam (`EX1`). Heeft een klas die periode niet, dan kiest Skore zelf.
- Het geldt voor dit tabblad. In een nieuw tabblad begint Skore weer gewoon.

**Vakcommentaar met alle punten**

- De knop **Vakcommentaar** linksboven, boven de klassenboom, opent een venster
  met de hele klas onder elkaar.
- Per leerling:
  - de rapportcijfers;
  - elke toets en taak van de periodes van dat rapport, met maximum en datum
    (rood onder de helft);
  - een tekstvak voor het commentaar, met een teller tot het maximum van het rapport.
- **Vanzelf bewaard**: wat je typt, bewaart Krijtje zodra je anderhalve
  seconde stopt of het vak verlaat (Ctrl+Enter meteen). Per rij zie je
  *Bewaren...* en *Bewaard*; zolang het niet bewaard is, blijft de rij geel.
- Commentaar dat al bewaard was, pas je gewoon aan in het vak; klik ergens in
  de cel en de cursor staat achteraan.
- Maak je een vak leeg, dan blijft het bewaarde commentaar staan tot je op
  **Wissen** klikt.
- Lukte bewaren niet, dan verschijnt **Bewaren** bij die rij, en bovenaan
  **Alles bewaren**. Sluiten of van rapport wisselen bewaart eerst wat nog
  wachtte.
- Een gesloten rapport toon je alleen.
- Koos je zelf een rapport, dan opent de volgende klas op datzelfde rapport.

**Voorbeeldcommentaren, op maat van de leerling**

- Klik in een tekstvak en rechts verschijnen je voorbeelden uit het archief van
  Skore (Eigen en School).
- Gerangschikt op wat past bij die leerling:
  - het soort rapport: `dw`, `kr`, `t`, `ex`;
  - het semester: `sem1`, `sem2`;
  - het niveau op het rapport: `onvoldoende` onder 50, `krap` tot 60,
    `voldoende` tot 70, `goed` tot 85, `sterk` daarboven.
- Klik op een voorbeeld om het in te voegen; `$voornaam$` en `$familienaam$`
  worden ingevuld.
- Tags pas je aan bij elk voorbeeld. **Huidige tekst als voorbeeld bewaren**
  zet een nieuw voorbeeld in je archief met de tags van die leerling.
- De tags staan in het veld Hints van Skore, dus de filter in Skore zelf werkt
  er ook mee.
- **Voorbeelden beheren** (bovenaan het venster) toont al je voorbeelden onder
  elkaar, met de tekst in een vak en de tags als knoppen per soort, semester,
  niveau en `slot`:
  - pas de tekst aan in het vak, klik op een tag om hem aan of uit te zetten;
    alles wordt vanzelf bewaard in je archief in Skore;
  - filter op een of meer tags, of zoek in de tekst;
  - voeg bovenaan een nieuw voorbeeld toe, meteen met de tags waarop je filtert;
  - **Verwijderen** vraagt eerst; daarna zet *Ongedaan maken* het terug;
  - andere woorden in Hints blijven staan, in het veld *Andere tags*;
  - voorbeelden van de school toon je alleen.
- **Slotzinnen**: een voorbeeld met de tag `slot` ("Veel succes met de
  examens!") staat apart.
  - **achteraan** zet het bij deze leerling, **bij iedereen** bij de hele lijst;
  - bij iedereen vraagt eerst en bewaart dan alles samen.

**Goed om te weten**

- Het venster gebruikt dezelfde aanroepen als de commentaareditor van Skore.
- Kies je er een ander puntenboek, dan herlaadt de pagina bij het sluiten, want
  Skore onthoudt aan de serverkant welk boek open staat.

### Reserveren

![Reserveren: de items naast elkaar, de lesuren en de dagen onder elkaar, met een keuze in het geel en onderaan de knop Reserveer](docs/reserveren.png)

- **Eén tabel**: elk lokaal of toestel is een kolom, elk lesuur een rij, de dagen
  staan onder elkaar.
- **Scroll naar onder voor de volgende dag**, of kies een datum.
- De schakelaar **Reserveren** linksboven toont het scherm van Smartschool zelf.

**Reserveren, verplaatsen, annuleren**

- **Reserveren**: klik op de vrije uren (blauw), of sleep eroverheen.
  - Je mag uren op verschillende dagen en van verschillende items kiezen.
  - **Reserveer** onderaan bewaart ze samen. Pas dan wordt er iets vastgelegd.
- **Herhalen**: kies onderaan "ook de volgende 3 weken". Je ziet eerst welke
  dagen vrij zijn en vinkt uit wat je niet nodig hebt.
- **Verplaatsen**: sleep een groen vak naar een ander uur, een andere dag of een
  ander item, en bevestig.
- **Annuleren**: klik op een groen vak en bevestig.

**Zien wat kan**

- **Wie zit er?** In een grijs vak staan de initialen. Ga erover en je ziet de
  naam en de toelichting.
- **Ruilen?** Klik op een grijs vak om die collega een bericht te sturen.
- **Je lessen** uit de Planner staan bij de lesuren: je ziet meteen wanneer je 4B hebt.
- **Wat is er dan vrij?** Klik op een lesuur: wat dan bezet is, wordt vaag. Klik
  op nog een uur en je ziet wat op beide vrij is.
- **Je limieten**: wat je niet kan reserveren, is vaag, met de reden erbij:
  - defect, te vroeg, te ver vooruit;
  - uren die voorbij zijn;
  - ligt een dag te ver, dan staat er vanaf wanneer het kan.
- **Meerdere stuks**: er staat hoeveel er nog vrij zijn, zodra er een deel weg is.
- **Sleutels en afhalen**: kies je een item, dan staat de uitleg van de school erbij.

**Jouw weergave**

- **Favorieten**: je favorieten van Smartschool staan links.
  - Klik op de ster boven een kolom om er een bij te zetten of weg te halen;
    dat geldt ook in Smartschool zelf.
  - De groene ster in de werkbalk zet ze vooraan of niet.
- Klik op een categorie om ze dicht te klappen. Krijtje onthoudt dat.

### Aanwezigheidsmelding

<img src="docs/melding.png" width="560" alt="De aanwezigheidsmelding, nagebootst">

<sub>Nagebootste weergave; de echte melding volgt de stijl van Windows.</sub>

- **Bij het begin van elk lesuur** een Windows-melding: **"Iedereen aanwezig bij 4B?"**
- Eronder wie die voor- of namiddag een officiële afwezigheid heeft
  (doktersattest, ziekenbriefje, ...).
- **Ja, registreren** vult het uurregister in:
  - aanwezig, en afwezig voor wie gewettigd afwezig is;
  - wie al een registratie heeft (van jou of een collega), blijft onaangeroerd;
  - gelukt geeft geen tweede melding; mislukt wel.
- **Nee, zelf invullen** opent het afwezigheidsscherm.
- **Geen melding** als het uur al ingevuld is of als je geen les hebt.
- **Meer dan één school?** Dan staat de school in de melding, en kies je in het
  menu van Krijtje voor welke school ze komt.

**Goed om te weten**

- Krijtje kent geen schooltijden: Smartschool zegt zelf welk lesuur nu loopt en
  welke klas je dan hebt ("Uit Planner").
- Het werkt zolang Chrome draait en je aangemeld bent, ook zonder open
  Smartschool-tabblad.
- Aan- en uitzetten doe je in de instellingen (klik op het icoon van Krijtje).

<img src="docs/instellingen.png" width="360" alt="Het menu van Krijtje met een schakelaar per functie">

### Nieuw in Krijtje

<img src="docs/nieuw.png" width="520" alt="Nieuw in Krijtje: het Afdrukcentrum, met een bewegend prentje waarin voor jezelf en twee groepen aangevinkt worden">

- **De eerste keer dat je een scherm van Krijtje opent**, toont een venster in
  een paar stappen wat er nieuw is.
- **Elke stap heeft een bewegend prentje**: een muis die klikt, sleept en typt
  in een kleine nabootsing van het scherm.
- **Voor Gesprekken, Berichten schrijven, het Afdrukcentrum, de Verkenner,
  Alles als één PDF, de Uploadzone (één pdf, herinnering, verbeteringen),
  Reserveren en Vakcommentaar.** Twee op dezelfde pagina
  (Gesprekken en Berichten schrijven) komen samen in één venster.
- **Bladeren**: Volgende en Vorige, de stippen onderaan, of de pijltjestoetsen.
  Esc of het kruisje sluit.
- **Eén keer**: sluiten onthoudt dat je het zag. Het komt pas terug als er in
  dat scherm iets nieuws is.
- **Niet meer tonen**: vink het aan in het venster en je krijgt nergens nog
  uitleg. Krijtje onthoudt dat in je browser, ook na een update; alleen
  Krijtje verwijderen wist het.
- **In het menu van Krijtje**: *Uitleg bij nieuwe functies* zet het weer aan of
  uit, en **Alles opnieuw tonen** laat alles nog eens zien.
- Wie in Windows minder beweging gevraagd heeft, krijgt stilstaande prentjes.

## Installeren

- Werkt in **Google Chrome** en **Microsoft Edge**, op Windows, Mac en Chromebook.
- Duurt twee minuten.

> Krijtje staat nog niet in de Chrome Web Store. Daarom gaat het nu via
> "ontwikkelaarsmodus": dat klinkt technischer dan het is, en het is
> dezelfde weg die elke extensie-maker gebruikt.

1. **Download Krijtje**: [**krijtje.zip downloaden**](https://github.com/Klaasvdb/krijtje/releases/latest/download/krijtje.zip)
   - Open de map Downloads, klik met de rechtermuisknop op `krijtje.zip` en
     kies **Alles uitpakken**.
   - Zet de map `krijtje` op een plek waar ze kan blijven staan, bijvoorbeeld in
     Documenten. Chrome laadt Krijtje elke keer uit die map: verwijder je ze,
     dan verdwijnt Krijtje.
2. **Open de extensiepagina**: typ in de adresbalk `chrome://extensions` en druk
   op Enter. In Edge is dat `edge://extensions`.
3. **Zet Ontwikkelaarsmodus aan**:
   - Chrome: de schakelaar rechtsboven;
   - Edge: in de kolom links, onderaan.
4. **Laad Krijtje**: klik op **Uitgepakte extensie laden** en kies de map
   `krijtje` (de map waarin `manifest.json` staat, niet de zip).
5. **Klaar**:
   - open Smartschool en ga naar je berichten: linksboven staat de schakelaar **Gesprekken**;
   - klik op het puzzelstukje rechtsboven in Chrome en zet Krijtje vast met de punaise.

**Het menu van Krijtje** (klik op het icoon):

- Elke functie heeft een eigen schakelaar: Gesprekken, Berichten schrijven in het venster, Afdrukdienst,
  Documentenverkenner, Alles als één PDF, Word als pdf, de herinnering en de verbeteringen in de Uploadzone,
  Skore-Vakcommentaar, de zoomreparatie van Skore, de gekozen periode in Skore, Reserveren en de
  aanwezigheidsmelding.
- Standaard staat alles aan.
- Een wijziging geldt vanaf het volgende laden van de pagina; de knop
  "Smartschool-tabblad herladen" doet dat meteen.
- Gebruik je de aanwezigheidsmelding, kijk dan of Windows meldingen van Chrome
  toelaat: *Instellingen > Systeem > Meldingen > Google Chrome*.

### Bijwerken

1. Download de nieuwste [krijtje.zip](https://github.com/Klaasvdb/krijtje/releases/latest/download/krijtje.zip).
2. Pak hem uit **over** de oude map heen (bestanden vervangen).
3. Klik op `chrome://extensions` bij Krijtje op het ronde pijltje.
4. Herlaad Smartschool.

### Verwijderen

1. Op `chrome://extensions` bij Krijtje op **Verwijderen**.
2. Verwijder daarna de map.

### Werkt het niet?

- **Geen schakelaar Gesprekken?** Herlaad de Smartschool-pagina (F5).
- **Chrome meldt "Extensies in ontwikkelaarsmodus uitschakelen"?** Klik op het
  kruisje; Chrome vraagt dat soms bij het opstarten. Kies niet *Uitschakelen*.
- **Je school beheert Chrome** en de knop *Uitgepakte extensie laden*
  ontbreekt? Dan laat je ICT-beheerder dit niet toe. Vraag het hen, of wacht
  op de versie in de Chrome Web Store.

## Veiligheid

Wat er kan misgaan, wat Krijtje ertegen doet, en wie wat kan uitlezen.
Nagekeken in december 2026 (versie 0.11.3), map per map.

### Wat Krijtje schrijft, en wat je vooraf bevestigt

Krijtje schrijft alleen in je eigen Smartschool, met dezelfde aanroepen als
de pagina zelf, en alleen na een klik van jou.

- **Berichten** (Gesprekken: snel antwoorden; Berichten schrijven in het
  venster). Snel antwoorden gaat alleen naar de afzender van het bericht:
  Krijtje haalt het antwoordvenster van Smartschool op en verstuurt niets als
  dat niet bij dit bericht hoort. *Versturen* (of Ctrl+Enter) staat daarna uit
  tot het antwoord weg is, dus een dubbele klik stuurt niet twee keer. Het
  venster in de pagina is het echte opstelvenster van Smartschool; Krijtje
  voegt alleen de bijlagechecker toe en de knoppen Opslaan, Verwijderen (met
  een vraag vooraf) en Sluiten (dat eerst als concept bewaart).
- **Herinnering in de Uploadzone.** Je ziet vooraf wie een bericht krijgt en
  de tekst, en kan beide aanpassen. Elk bericht heeft precies één ontvanger:
  Krijtje telt dat na in het opstelvenster en verstuurt anders niets. Bij de
  eerste fout stopt het, en het zegt wie al een bericht kreeg.
- **Reserveren.** Bewaren pas na *Reserveer …*; wekelijks herhalen toont eerst
  alle dagen. Na elke dag leest Krijtje opnieuw wat er echt staat. Annuleren
  en een bericht aan wie het lokaal heeft, gaan via een venster met een eigen
  knop (en de tekst om aan te passen).
- **Afdrukcentrum en Stuur naar Afdrukdienst.** Een echte opdracht bij de
  kopiedienst, pas na *Bestellen*; de knop staat uit tot er een antwoord is.
  Valt de verbinding net dan weg, dan kijkt Krijtje in de lijst van het
  afdrukcentrum: staat er een nieuwe opdracht sinds je het venster opende, dan
  zegt het dat ze misschien toch besteld is, en vraagt het eerst voor je
  opnieuw bestelt.
- **Verkenner (Documenten).** Verwijderen vraagt altijd eerst (met "een map
  gaat weg met alles wat erin zit"). Slepen verplaatst zonder vraag, zoals in
  Windows. Bij meer items tegelijk stopt Krijtje bij de eerste fout; wat al
  verwijderd of verplaatst was, blijft dat, en de lijst toont daarna wat er
  echt staat.
- **Gesprekken.** Openen zet een bericht op gelezen, zoals in Smartschool.
  *Alles gelezen* (bij meer dan één) en verwijderen (naar de prullenmand)
  vragen eerst; verplaatsen naar een map en archiveren niet.
- **Skore, Vakcommentaar.** Krijtje schrijft nooit punten, alleen
  vakcommentaar, en voorbeelden in je eigen archief (die zien leerlingen
  niet; aanpassingen in *Voorbeelden beheren* worden vanzelf bewaard). Commentaar wordt
  vanzelf bewaard terwijl je typt, maar vlak voor elke bewaring leest Krijtje
  opnieuw wat er in Skore staat: heeft een collega (of jij in een ander
  venster) het intussen veranderd, dan zie je die tekst en vraagt Krijtje
  eerst of het mag vervangen. Zeg je nee, dan blijft dat staan en vraagt
  Krijtje het pas opnieuw als je op *Bewaren* klikt. Een leeg vak wist niets
  zonder een klik op *Wissen*; een slotzin bij iedereen vraagt eerst.
- **Aanwezigheidsmelding.** *Ja, registreren* vult het uurregister in:
  aanwezig, behalve wie het secretariaat al als afwezig zette. Vlak voor het
  schrijven leest Krijtje alles opnieuw, en wie al een uurrij heeft (van jou of
  een collega) blijft onaangeroerd; nog eens klikken schrijft dus niets dubbel.
  Lukt het niet, dan komt er een tweede melding. Let op: een leerling die
  afwezig is maar nog niet bij het secretariaat gemeld, zet *Ja* als aanwezig.
  Werk je in meer dan één school, dan staat de school in de melding, en kies
  je in het menu van Krijtje voor welke school de melding komt (anders de
  school die je het laatst opende).
- **Alles als één PDF** leest alleen. Het samenvoegen gebeurt in je browser,
  met de meegeleverde bibliotheek pdf-lib; die voert niets uit wat in een pdf
  staat.

### Tekst uit Smartschool in de pagina

Onderwerpen, namen, bestandsnamen en berichten komen van anderen (leerlingen,
ouders, collega's). Krijtje zet ze als tekst in de pagina (`textContent`),
nooit als html. De inhoud van een bericht toont het in een afgeschermd kader
(`iframe` met `sandbox`, zonder scripts): een script in een bericht loopt
niet. Afbeeldingen in een bericht laadt de browser, zoals in Smartschool zelf.
Links uit Smartschool (documenten, bijlagen) gaan alleen naar adressen van
Smartschool zelf.

### De brug met de pagina

Drie kleine stukken draaien in de pagina zelf (`gesprekken/brug.js`,
`berichten/brug.js`, `berichten/kader.js`), omdat ze aan de JavaScript van
Smartschool moeten. De rest van Krijtje praat ermee via gebeurtenissen op de
pagina (`krijtje:…`). Elk script van de pagina kan die ook sturen.

- Daar wint zo'n script niets mee: wat de brug kan (een venster van
  Smartschool openen, een concept bewaren of verwijderen), kan het al zelf,
  want het draait in dezelfde pagina.
- Omgekeerd vertrouwt Krijtje niet blind wat terugkomt: het paneel opent
  alleen het opstelvenster van je eigen school (geen `javascript:` of andere
  site), meldingen komen er als tekst in, en de brug van Gesprekken neemt alleen
  berichtnummers aan.
- Krijtje gebruikt geen `postMessage` tussen vensters, en de pagina kan geen
  bestanden van Krijtje laden (geen `web_accessible_resources`).

### Wie kan wat uitlezen?

- **Wat Krijtje ziet**: wat jij in Smartschool ook ziet op de pagina's waar het
  werkt (berichten, leerlingen van je vakken, vakcommentaar en punten in Skore,
  afwezigheden van je lesuur, documenten, ingediend werk, reservaties).
- **Waar het blijft**: alleen in het geheugen van het tabblad, zolang je kijkt.
  De aanwezigheidsmelding houdt de leerlingen van het lopende lesuur (namen en
  reden van afwezigheid) bij in `chrome.storage.session`: in het geheugen van de
  browser, weg als je hem sluit. Gesprekken houdt de koppen van je berichten
  (afzender of ontvangers, onderwerp, datum, gelezen of niet; geen inhoud) bij
  in de `sessionStorage` van dat Smartschool-tabblad, zodat Berichten meteen
  klaarstaat als je terugkomt: weg als je het tabblad sluit, hoogstens twaalf
  uur gebruikt, en niet getoond aan iemand anders die zich in hetzelfde
  tabblad aanmeldt (dan wordt het gewist).
- **Wat bewaard wordt**: in `chrome.storage.local` je schakelaars, het adres
  van je school, welke lesuren vandaag al een vraag kregen, en bij Reserveren
  je favoriete en dichtgeklapte categorieën. In de `localStorage` van
  Smartschool kleine standen (schakelaars, sortering, breedte, je laatste
  puntenboek, je voorkeur in het afdrukcentrum) en de nummers (geen inhoud)
  van berichten die je bij de voorstellen om te beantwoorden wegklikte.
- **Wie erbij kan**:
  - `chrome.storage` kan alleen Krijtje zelf lezen, geen andere extensie en
    geen website.
  - De `localStorage` en `sessionStorage` van Smartschool kan Smartschool zelf
    lezen, en elke andere extensie die op Smartschool mag.
  - Iedereen die aan je computer kan met je aanmelding, kan alles: dat geldt
    voor Smartschool zelf net zo.
- **Naar buiten**: niets. Krijtje praat alleen met `*.smartschool.be`. Het
  achtergrondproces stuurt je aanmelding alleen naar een adres van de vorm
  `https://<school>.smartschool.be`.
- **Rechten** (`manifest.json`), zo klein als het kan:
  - `https://*.smartschool.be/*`: de enige site;
  - `storage`: de instellingen hierboven;
  - `alarms` en `notifications`: elke minuut kijken of een lesuur begint, en
    de melding tonen;
  - geen `tabs`, geen `scripting`, geen toegang tot andere sites, geen
    `web_accessible_resources`.
- **CSRF**: Krijtje opent zelf niets naar buiten. Het gebruikt de aanroepen van
  Smartschool met jouw sessie, en Smartschools eigen bescherming blijft gelden.

## Opbouw

Elke functie staat in een eigen map, zodat ze apart aan en uit kan.

- `berichten/`: berichten schrijven in de pagina; `brug.js` vangt de pop-ups
  op in de pagina zelf, `kader.js` draait in het paneel.
- `gesprekken/`: de gespreksweergave in het postvak; `brug.js` draait in de
  pagina zelf voor de vensters van Smartschool.
- `afdrukken/`: Stuur naar Afdrukdienst: de printerknoppen.
- `afdrukdienst/`: het venster Nieuwe afdrukopdracht op één scherm (`venster.js`,
  voor heel Krijtje) en de + met de schakelaar in het afdrukcentrum.
- `documenten/`: de verkenner voor de documenten van een vak.
- `samenvoegen/`: alle bestanden van een map of uploadmap als één pdf.
  `pdf-lib.min.js` is [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1 (MIT),
  ongewijzigd op de verwijzing naar de source map na.
- `wordpdf/`: een Word-bestand als pdf downloaden; `word.js` zet een .docx in
  de browser om, met pdf-lib.
- `herinnering/`: in de Uploadzone wie nog niets indiende een bericht sturen.
- `verbeteren/`: in de Uploadzone een map met verbeterde pdf's bij de juiste leerlingen zetten.
- `skore/`: de schikking van het puntenboek, de gekozen periode die blijft
  staan (`periode.js`) en het venster Vakcommentaar.
- `reserveren/`: lokalen en materiaal reserveren in één tabel.
- `aanwezigheid/`: de aanwezigheidsmelding (achtergrondproces).
- `nieuw/`: Nieuw in Krijtje. `uitleg.js` is de inhoud (per functie de stappen
  en hun prentjes), `nieuw.js` het venster en de speler van de prentjes.
- `instellingen/`: het menu met de schakelaars.
  - `aan.js` vraagt per functie of ze aan staat;
  - `venster.css` is het venster in de stijl van Smartschool, voor Alles als
    één PDF, de herinnering en het afdrukcentrum;
  - `uploadzone.js` is de schakelaar Krijtje linksboven in de Uploadzone.
- `iconen/`: het logo.
- `docs/`: de prenten in deze README, gemaakt met verzonnen gegevens.
- `test/`: de tests, zie hieronder.

### Testen

Alles met verzonnen gegevens. De nepservers laden `test/smartschool-stijl.css`,
een uittreksel van Smartschools eigen stijl.

- **Unit-tests** (Node):
  - `node test/gesprekken.test.cjs`
  - `node test/berichten.test.cjs`
  - `node test/aanwezigheid.test.mjs`
  - `node test/documenten.test.cjs`
  - `node test/reserveren.test.cjs`
  - `node test/samenvoegen.test.cjs`
  - `node test/herinnering.test.cjs`
  - `node test/afdrukdienst.test.cjs`
  - `node test/verbeteren.test.cjs`
  - `node test/wordpdf.test.cjs`
  - `node test/skore.test.cjs`
- **In Chrome tegen een nepserver** (Python, Playwright):
  - Verkenner: `python test/documenten-e2e/verkenner_test.py`
  - Reserveren: `python test/reserveren-e2e/reserveren_test.py`
  - Alles als één PDF: `python test/samenvoegen-e2e/samenvoegen_test.py`
    (ook pypdf, PyMuPDF, Pillow)
  - Herinnering: `python test/herinnering-e2e/herinnering_test.py` (dezelfde
    nepserver; er vertrekt niets)
  - Verbeteringen uploaden: `python test/verbeteren-e2e/verbeteren_test.py` (dezelfde
    nepserver; er wordt niets geüpload)
  - Word als pdf: `python test/wordpdf-e2e/wordpdf_test.py` (dezelfde nepserver)
  - Afdrukcentrum op één scherm: `python test/afdrukdienst-e2e/afdrukdienst_test.py`
    (er wordt niets besteld)
  - Nieuw in Krijtje: `python test/nieuw-e2e/nieuw_test.py` (`--toon` opent
    de proefpagina om mee te kijken)
  - Skore, vanzelf bewaren en niet overschrijven wat intussen veranderde: `python test/skore-e2e/skore_test.py`
  - Skore met verzonnen punten: `python test/skore-e2e/nepserver.py`, dan
    http://127.0.0.1:8766/SkoreGradebook

## Een fout melden

- Smartschool verandert af en toe zijn pagina's.
- Open een issue met wat je zag.
- Zet er geen namen of berichten van leerlingen in.

## Licentie

- Krijtje: MIT, zie `LICENSE`.
- De meegeleverde bibliotheek pdf-lib is ook MIT, zie `samenvoegen/pdf-lib.LICENSE.md`.
