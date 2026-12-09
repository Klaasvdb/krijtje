# Krijtje in de Chrome Web Store en de Edge-winkel

Alles wat de winkels vragen, klaar om te plakken. Het indienen zelf moet de
eigenaar van het account doen.

## Accounts

| winkel | kost | waar |
|---|---|---|
| Chrome Web Store | eenmalig 5 dollar | https://chrome.google.com/webstore/devconsole |
| Microsoft Edge Add-ons | gratis | https://partner.microsoft.com/dashboard/microsoftedge |

Een privé-Google-account volstaat. Een schoolaccount kan ook, maar dan hangt
de extensie aan de school.

## Pakket

`krijtje-winkel.zip` uit de nieuwste release
(https://github.com/Klaasvdb/krijtje/releases/latest). Daarin staat
`manifest.json` bovenaan, zoals de winkels willen.

## Vermelding

**Naam:** Krijtje voor Smartschool

**Korte omschrijving** (max. 132 tekens):
Extra's voor leerkrachten in Smartschool: berichten als gesprekken, afdrukken naar de kopiedienst, aanwezigheidsmelding.

**Categorie:** Productiviteit (Chrome: *Workflow & planning*)

**Taal:** Nederlands

**Uitgebreide omschrijving:**

Krijtje voegt extra's toe aan Smartschool voor leerkrachten.

GESPREKKEN
Je berichten als gesprekken, zoals in elke mailclient: Postvak in, het archief, je eigen mappen en Verzonden samen, per onderwerp. Antwoorden in het venster zelf, bijlagen bovenaan elk gesprek, sorteren en filteren (ongelezen, met bijlage, niet beantwoord), alles in één keer gelezen zetten, en gesprekken naar een map slepen. Handmatige en slimme mappen beheren.

STUUR NAAR AFDRUKDIENST
Een printerknop naast elk vakdocument, elke bijlage en in Mijn documenten. Kies je voorkeur uit het afdrukcentrum, het aantal exemplaren en de leverdatum, en bestel.

AANWEZIGHEIDSMELDING
Bij het begin van elk lesuur een melding: "Iedereen aanwezig bij 4B?", met wie gewettigd afwezig is. Ja vult het uurregister in, Nee opent het afwezigheidsscherm. Wat al ingevuld is, blijft staan.

PRIVACY
Krijtje draait in je eigen browser en praat alleen met je eigen Smartschool. Er gaat niets naar de makers of naar een andere dienst. Broncode: https://github.com/Klaasvdb/krijtje

Krijtje is een onafhankelijk project en is niet verbonden aan Smartschool of Smartbit.

**Privacybeleid (url):** https://github.com/Klaasvdb/krijtje/blob/main/PRIVACY.md

**Website / ondersteuning:** https://github.com/Klaasvdb/krijtje

## Privacyvragen in het formulier (Chrome)

- *Single purpose:* Leerkrachten helpen met berichten, afdrukken en aanwezigheden in Smartschool.
- *host permission (`*.smartschool.be`):* De functies werken in de Smartschool-pagina en gebruiken dezelfde aanroepen als Smartschool zelf, met de aanmelding van de gebruiker.
- *notifications:* De aanwezigheidsmelding bij het begin van een lesuur.
- *alarms:* Elke minuut nagaan of er een lesuur begint.
- *storage:* Het adres van de school en de instellingen van de gebruiker.
- *remote code:* Nee.
- *Gegevensgebruik:* vink aan dat de extensie "persoonlijke communicatie" en "persoonsgegevens" verwerkt (berichten, namen van leerlingen), en dat die **niet** verkocht, niet doorgegeven en niet voor iets anders gebruikt worden.

## Prenten

De winkels willen 1280×800 of 640×400. Die staan in `winkel/prenten/`.
Het icoon (128×128) is `iconen/icoon-128.png`.

## Na goedkeuring

Zet de winkellink bovenaan de README, bij Installeren. Een nieuwe versie:
versie in `manifest.json` verhogen, tag `vX.Y.Z` pushen, en de nieuwe
`krijtje-winkel.zip` uploaden in de console. Gebruikers krijgen de update
vanzelf.
