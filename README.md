# Privacy-lab

Werken met gevoelige gegevens en AI, zonder dat die gegevens je computer verlaten.

**Webapp:** https://mariekevvliet.github.io/privacy-lab/ (werkt na één keer laden ook offline; je gegevens worden niet geüpload)

Eén tool met twee onderdelen:

- **Privacyfilter.** Je wilt een AI-assistent laten werken met je eigen tekst, zonder dat die namen en nummers ziet.
  Persoonsgegevens worden vervangen door plaatsvervangers als `[PERSOON_1]` en `[EMAIL_1]`. Het antwoord van de AI zet je
  daarna terug: de echte waarden komen weer op hun plek.
- **Dummydatabouwer.** Je wilt een tool bouwen of testen op data die op de jouwe lijkt, of iets delen zonder echte gegevens.
  Uit je Excel-, CSV- of JSON-bestand maakt hij een nieuw bestand met dezelfde kolommen en verhoudingen, maar met
  verzonnen mensen. Bedoeld om een dashboard, rapport of tool te bouwen met je echte kolommen en categorieën. Niet voor
  analyse: wat je in de nepdata vindt, geldt niet voor je echte gegevens. Elke kolom lijkt op zichzelf op het origineel;
  verbanden tussen kolommen gaan standaard verloren (alleen koppelingen tussen tabbladen en formules blijven). Met
  "Verbanden nabootsen" of `--samenhang` kun je een deel ervan toch laten nabootsen.

## Het verschil

| | Privacyfilter | Dummydatabouwer |
|---|---|---|
| Wat je krijgt | je eigen tekst, met de persoonsgegevens verborgen | een nieuw bestand met verzonnen gegevens |
| Zit er echte inhoud in? | ja: alles wat geen persoonsgegeven is blijft staan | nee: elke rij is nieuw gemaakt |
| Terug te draaien? | ja, met de sessie die op je computer blijft | nee, bewust niet |
| Veilig om te delen? | met een AI-assistent om mee te werken; niet om rond te sturen | ja |
| Bestanden | tekst (.txt, .md); Excel en CSV volgen | Excel, CSV en JSON |

Beide draaien helemaal lokaal: in de browser (werkt offline) of op de commandoregel. Je gegevens worden nergens
heen gestuurd. De pagina mag alleen verbinding maken met Hugging Face, en doet dat alleen als je zelf het taalmodel
aanzet (zie hieronder).

## Waar het op voortbouwt

Privacy-lab is gebaseerd op het idee van [Privacy Maker](https://privacymaker.app)
([broncode](https://github.com/RemseyMailjard/privacy-maker)), een gratis open-source tool die weer voortbouwt op
[DocCloak](https://github.com/WLojek/DocCloak).

Met die tools plak je een tekst of upload je een document. De tool zoekt namen, e-mailadressen, telefoonnummers en andere
persoonsgegevens en vervangt ze door labels als `[PERSON_1]`. Die tekst geef je aan ChatGPT, Claude of een andere
AI-assistent. Het antwoord plak je terug, en de tool zet de echte namen weer op hun plek. Alles gebeurt in je eigen
browser; er gaat niets naar een server.

Die werkwijze heb ik overgenomen, en een paar ideeën:
- labels waarin staat wat voor gegeven het was (`[PERSOON_1]`, `[EMAIL_1]`), zodat de AI nog snapt waar het over gaat;
- terugzetten ook als de AI een label een beetje verandert (`[persoon_1]`, `PERSOON_1`);
- een eigen woordenlijst met termen die altijd gemaskeerd worden;
- het taalmodel pas downloaden als je daar zelf voor kiest.

De code is nieuw geschreven; er is niets uit Privacy Maker of DocCloak gekopieerd. Daardoor kon ik zelf de licentie
kiezen (EUPL-1.2; beide voorbeelden gebruiken AGPL-3.0) en het richten op wat ik nodig had: Nederlandse gegevens,
Excel-bestanden en nepdata om tools op te bouwen.

### Wat anders is

| | Privacy Maker en DocCloak | Privacy-lab |
|---|---|---|
| Gericht op | Engels en zeven andere Europese talen, met regels voor nummers uit negentien landen, waaronder Nederland | Nederlands eerst: BSN met elfproef, IBAN, postcode, KvK, kenteken, Nederlandse telefoonnummers |
| Namen zonder download | nee, namen vinden gaat met een taalmodel dat je eerst downloadt | ja: Nederlandse namenlijsten en signaalwoorden ("Beste …", "dhr. …", "Met vriendelijke groet,") werken meteen; het taalmodel is een extra knop |
| Taalmodellen | DocCloak: negen om uit te kiezen; Privacy Maker: twee | één, dat ook Nederlands kent |
| Nepdata maken | nee | ja, de Dummydatabouwer: een nieuw bestand met dezelfde vorm, zonder echte records |
| Bestanden maskeren | Privacy Maker: Word en afbeeldingen; DocCloak ook PDF, Excel en meerdere bestanden tegelijk | nu alleen tekst; Excel en CSV volgen |
| Vervangingstabel bewaren | DocCloak: als leesbaar JSON-bestand | export altijd versleuteld met een wachtwoord |
| Commandoregel | DocCloak heeft er een | `pfilter` en `dummy`; `pfilter` schrijft echte waarden alleen naar een bestand, zodat je hem veilig vanuit een AI-assistent als Claude Code kunt gebruiken |
| Licentie | AGPL-3.0 | EUPL-1.2 |

Wil je nu PDF's, scans of Word-bestanden met opmaak maskeren, of kiezen uit meerdere taalmodellen, dan is DocCloak
verder. Privacy-lab is kleiner en Nederlandser, en heeft met de Dummydatabouwer een tweede kant die de voorbeelden niet
hebben.

## Gebruiken

De webapp hierboven werkt zonder installatie. Op je eigen computer heb je [Node.js](https://nodejs.org) 22 of nieuwer nodig.

```sh
git clone https://github.com/mariekevvliet/privacy-lab.git
cd privacy-lab
corepack enable
pnpm install
pnpm web            # webapp met beide onderdelen op http://localhost:8866
```

Commandoregel (op Windows ook `pfilter.cmd` en `dummy.cmd`):

```sh
# privacyfilter
pnpm pfilter mask brief.txt --sessie brief.session.json -w woordenlijst.txt > brief.gemaskeerd.txt
pnpm pfilter unmask antwoord.txt -o antwoord.hersteld.txt --sessie brief.session.json

# dummydatabouwer
pnpm dummy profile klanten.xlsx --schema beschrijving.md
pnpm dummy synth klanten.xlsx --rijen 10000 --seed 1
```

`pfilter unmask` schrijft alleen naar een bestand en `pfilter scan` toont nooit gevonden waarden, zodat echte gegevens niet
in een terminal of bij een AI-assistent belanden die de uitvoer meeleest. Het sessiebestand bevat de echte waarden: houd
het lokaal (`*.session.json` staat in `.gitignore`).

## Meer uitleg

- [Dummydatabouwer](docs/dummydatabouwer.md): hoe profileren, nepdata maken en controleren werken, en wat (nog) niet kan.
  Dezelfde uitleg staat in de webapp onder "Hoe werkt het precies?".
- [Plan](PLAN.md) en [changelog](docs/CHANGELOG.md).

## Privacyfilter: wat werkt en wat nog niet

- Werkt: tekst maskeren en exact terugzetten, ook als de AI een plaatsvervanger een beetje verandert. Herkent e-mail,
  telefoon, BSN (elfproef), IBAN (mod-97), postcode, KvK, kenteken, datum, adres, IP, URL's met persoonsgegevens en je
  eigen woordenlijst. Sessie export met wachtwoord (AES-GCM).
- Namen: herkend met lijsten van Nederlandse voor- en achternamen (ook van Turkse, Marokkaanse, Surinaamse en andere
  herkomst) en aan signaalwoorden: "Beste …", "dhr./mevr. …", "collega …", "Met vriendelijke groet," op de regel erboven.
  Een losse voornaam krijgt een vraagteken (minder zeker); woorden die ook gewone woorden zijn (Roos, Mei, Storm) tellen
  alleen mee met een achternaam of signaalwoord erbij. Noem je later alleen de voornaam of achternaam, dan blijft het
  dezelfde persoon: `[PERSOON_1]` en `[PERSOON_1.2]`. Ongewone namen zonder signaalwoord mist hij nog; die voeg je toe
  door ze te selecteren of in de eigen woordenlijst te zetten.
- Taalmodel (optioneel): met de knop "Taalmodel aanzetten" herkent hij ook ongewone namen, organisaties en plaatsen,
  aan hoe ze in de zin staan. Het model (`Xenova/distilbert-base-multilingual-cased-ner-hrl`, ongeveer 135 MB) wordt
  eenmalig gedownload van Hugging Face en daarna in je browser bewaard, zodat het ook offline werkt. Alleen het model komt
  binnen; je tekst gaat niet mee, want het model draait op je eigen computer. Op de commandoregel: eenmalig
  `pnpm pfilter model`, daarna `--ner` bij `mask` of `scan`.
- Nog niet: Excel en CSV maskeren (fase 3), Word met opmaak en scans (fase 7).

## Ontwikkelen

```sh
pnpm check      # lint, typecheck, tests en svelte-check
pnpm fixtures   # nep-testbestanden opnieuw maken
```

```
packages/
  shared/              herkenners, lezen en schrijven van xlsx/csv/json, nepgenerators
  privacyfilter/core   maskeren, sessie, terugzetten, versleuteling
  privacyfilter/cli    pfilter
  dummydata/core       profileren, genereren, controleren
  dummydata/cli        dummy
  web/                 één webapp met beide onderdelen (Svelte 5)
```

Licentie: [EUPL-1.2](LICENSE).
