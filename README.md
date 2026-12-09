<p align="center"><img src="iconen/logo-512.png" width="128" alt="Krijtje"></p>

# Krijtje voor Smartschool

Een browserextensie met extra's voor leerkrachten in Smartschool. Ze draait
in je eigen browser, met je eigen aanmelding, en gebruikt dezelfde aanroepen
als de Smartschool-pagina zelf. Er gaat niets naar een andere server.

> Krijtje is een onafhankelijk project en is niet verbonden aan Smartschool
> of Smartbit. "Smartschool" is hun merknaam.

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

Nog niet in de Chrome Web Store. Tot dan:

1. Download deze repo (*Code > Download ZIP*) en pak hem uit.
2. Ga in Chrome naar `chrome://extensions` (Edge: `edge://extensions`).
3. Zet **Ontwikkelaarsmodus** aan.
4. **Uitgepakte extensie laden** en kies de map met `manifest.json`.
5. Open Smartschool.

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

## Werkt het niet?

Smartschool verandert af en toe zijn pagina's. Open een issue met wat je zag;
zet er geen namen of berichten van leerlingen in.

## Licentie

MIT, zie `LICENSE`.
