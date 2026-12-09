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

![Gesprekken: de lijst met gesprekken en een geopend gesprek met de bijlagen bovenaan](docs/gesprekken.png)

Een schakelaar **Gesprekken** linksboven in je berichten. Aan: je berichten
staan als gesprekken, zoals in elke mailclient. Postvak in, het archief, je
eigen mappen en Verzonden komen samen, per onderwerp, het nieuwste gesprek
bovenaan.

- Openklappen zet een bericht op gelezen; **Markeer als ongelezen** draait
  dat om. **Alles gelezen** doet het voor de hele lijst.
- **Antwoorden in het venster**: een tekstvak onder het bericht, Ctrl+Enter
  verstuurt. Voor opmaak of bijlagen is er het gewone venster.
- Het geciteerde vorige bericht onder een antwoord staat dicht, achter `•••`.

![Antwoorden in het venster, onder het laatste bericht van het gesprek](docs/antwoorden.png)

- **Bijlagen** bovenaan elk gesprek, en een overzicht van alle bijlagen.
- **Sorteren en filteren**: nieuwste, oudste, ongelezen eerst, naam,
  onderwerp, langste gesprek; alle, ongelezen, met bijlage, met vlag, niet
  beantwoord.
- **Mappen**: sleep een gesprek op een map, of kies *Verplaats naar...*.
  **Mappen beheren** maakt, hernoemt en verwijdert handmatige en slimme
  mappen.
- De lijst is versleepbaar en onthoudt zijn breedte.

![Mappen beheren: handmatige en slimme mappen](docs/mappen.png)

Smartschool kent zelf geen gesprekken. Een gesprek is een reconstructie op
onderwerp, deelnemers en tijd; zie `gesprekken/logica.js`.

### Stuur naar Afdrukdienst

![Het venster Stuur naar Afdrukdienst, geopend vanaf een bijlage](docs/afdrukken.png)

Een printerknop naast elk vakdocument, naast elke bijlage in Gesprekken, en
in **Mijn documenten** een knop met een kiezer. Je kiest een voorkeur uit je
afdrukcentrum, het aantal exemplaren, de leverdatum en een opmerking.
**Bestellen** plaatst een echte opdracht op jouw naam; annuleren kan nadien
in het afdrukcentrum.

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

<img src="docs/instellingen.png" width="520" alt="De instellingenpagina van Krijtje">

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
vast met de punaise; een klik op het icoon opent de instellingen.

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
| `gesprekken/` | de gespreksweergave in het postvak |
| `afdrukken/` | Stuur naar Afdrukdienst |
| `aanwezigheid/` | de aanwezigheidsmelding (achtergrondproces) |
| `instellingen/` | de instellingenpagina |
| `iconen/` | het logo |
| `docs/` | de prenten in deze README, gemaakt met verzonnen gegevens |
| `test/` | `node test/gesprekken.test.cjs`, `node test/aanwezigheid.test.mjs` |

Elke functie staat in een eigen map, zodat ze later apart aan en uit kan.

## Een fout melden

Smartschool verandert af en toe zijn pagina's. Open een issue met wat je zag;
zet er geen namen of berichten van leerlingen in.

## Licentie

MIT, zie `LICENSE`.
