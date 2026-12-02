# Plan: twee lokale tools, privacyfilter en dummydatamaker

Dit document is het startpunt voor Claude Code. Lees het helemaal voordat je code schrijft en werk fase voor fase.

## Waarom deze tools

Ik wil gevoelige tekst en data met Claude kunnen gebruiken zonder dat persoonsgegevens mijn laptop verlaten. Daarvoor bouw ik twee aparte tools die elk op zichzelf bruikbaar zijn:

1. **Privacyfilter.** Alles wat ik naar Claude stuur gaat eerst door dit filter: tekst, Word-bestanden en Excel-bestanden. Persoonsgegevens worden vervangen door placeholders (`[PERSOON_1]`, `[EMAIL_2]`). Het antwoord van Claude, of een bewerkt Excel-bestand, haal ik terug door het filter en de echte waarden komen weer op hun plek.
2. **Dummydatamaker.** Op basis van een echte databron (Excel, CSV, JSON) maakt deze tool offline een synthetische dataset met dezelfde structuur en vergelijkbare verdelingen, zonder echte records. Daarop bouw en test ik tools, ook samen met Claude.

Het verschil: de privacyfilter houdt de echte data en verbergt alleen de gevoelige stukjes, en is omkeerbaar. De dummydatamaker maakt nieuwe data die nergens naar terugwijst, en is bewust niet omkeerbaar.

Inspiratie voor de filter is privacymaker.app (open source, AGPL-3.0, gebaseerd op DocCloak). Die werkt in de browser met ONNX Runtime en Tesseract, maar ondersteunt geen Excel.

## Beslissingen (genomen 2026-11-30)

| # | Vraag | Keuze |
|---|---|---|
| 1 | Licentie | **EUPL-1.2**, eigen code, geen fork van DocCloak |
| 2 | UI-framework | **Svelte 5** (Vite), compileert naar statische bestanden, offline als PWA. De twee tools zijn echt los: elk een eigen app en CLI, ze delen alleen `@privacy-lab/shared` (herkenners en bestands-io). Ze hoeven intern niet hetzelfde gebouwd te zijn. |
| 3 | Placeholders | Standaard `[TYPE_n]`; in Excel per kolom te wisselen naar nepwaarden in hetzelfde formaat |
| 4 | Mapping versleutelen | Optioneel tijdens gebruik; een geëxporteerd sessiebestand is **altijd** versleuteld (AES-GCM, wachtwoord) |
| 5 | Oude .xls | **Niet** ondersteund. Alleen .xlsx en .csv; bij .xls de melding "sla op als .xlsx" |
| 6 | Python | **Alles TypeScript.** Python/SDV eventueel later als optionele extra CLI |

Doel daarnaast: het project op GitHub kunnen delen, zodat anderen het kunnen gebruiken.

## Uitgangspunten voor beide tools

- **Lokaal en offline.** Na de eerste keer laden werkt alles zonder internet. Geen analytics, geen externe requests tijdens verwerking. Een test faalt als er tijdens verwerking een netwerkverzoek gebeurt.
- **Twee apps, één gedeelde bouwsteen.** Elke tool is een eigen webapp (PWA) met een eigen CLI. Ze delen een klein package met de herkenners van persoonsgegevens en het inlezen en wegschrijven van bestanden, zodat de dummydatamaker dezelfde detectie gebruikt als de filter.
- **Nederlands eerst.** BSN, IBAN, postcode, Nederlandse telefoonnummers, KvK-nummers en kentekens moeten goed werken. Engels als tweede taal.
- **Liever te veel dan te weinig maskeren.** Bij twijfel markeren, de gebruiker zet het zelf terug.
- **Eigen code, geen fork** van privacymaker.

## Architectuur

```
privacy-lab/
  packages/
    shared/              # gedeeld, geen UI, geen netwerk
      src/detect/        # regex-herkenners, NER-wrapper, eigen woordenlijst
      src/io/            # Excel, CSV, JSON, DOCX inlezen en wegschrijven
    privacyfilter/
      core/              # maskeren, mapping, herstellen (tekst en tabellen)
      web/               # webapp (Svelte 5)
      cli/               # `pfilter mask`, `pfilter unmask`
    dummydata/
      core/              # profileren, genereren, controleren
      web/               # webapp (Svelte 5)
      cli/               # `dummy profile`, `dummy synth`
  models/                # lokaal NER-model (gitignored, download-script)
  fixtures/              # nep-testdata, nooit echte gegevens
  docs/
```

Stack:

- TypeScript, pnpm workspaces, Vitest
- Vite + Svelte 5 voor beide webapps, service worker voor offline gebruik
- `@huggingface/transformers` (transformers.js) met een meertalig NER-model in ONNX, eenmalig gedownload en lokaal gecachet
- Excel: `exceljs` voor lezen en schrijven met behoud van opmaak, formules en meerdere tabbladen
- `papaparse` voor CSV, `mammoth` voor DOCX-tekst
- `@faker-js/faker` met locale `nl`
- Later: Tesseract.js voor OCR

---

# Tool 1: privacyfilter

## Wat het herkent

| Type | Methode | Controle |
|---|---|---|
| Persoonsnaam | NER-model + eigen lijst | handmatig bevestigen |
| Organisatie | NER-model + eigen lijst | handmatig bevestigen |
| Adres, locatie | NER + regex straat/huisnummer | |
| E-mail | regex | |
| Telefoon (NL, internationaal) | regex | normaliseren |
| BSN | regex | elfproef |
| IBAN | regex | mod-97 |
| Postcode | regex `1234 AB` | |
| KvK-nummer | regex 8 cijfers met context | contextwoord nodig |
| Kenteken | regex NL-sidecodes | |
| Datums, geboortedatum | regex | optioneel |
| IP-adres, URL met persoonsdata | regex | |
| Eigen termen | woordenlijst van de gebruiker | altijd maskeren |

De eigen woordenlijst is belangrijk: namen van klanten, projecten, collega's en interne codenamen die geen model herkent.

## Invoer en uitvoer

| Invoer | Uitvoer voor Claude | Terug na Claude |
|---|---|---|
| Geplakte tekst, .md, .txt | gemaskeerde tekst om te kopiëren | antwoord plakken, echte waarden terug |
| .docx | gemaskeerde .docx of tekst | gemaskeerde .docx terug, herstelde .docx |
| .xlsx, .csv | gemaskeerd .xlsx of .csv, of Markdown-tabel om te plakken | bewerkt .xlsx of .csv terug, herstelde versie |

## Excel in detail

**Detectie per kolom én per cel.**
- Per kolom kijkt de tool naar de kolomkop ("Naam", "E-mail", "BSN", "Klant") en naar een steekproef van waarden, en stelt een regel voor: hele kolom maskeren, cellen scannen, of ongemoeid laten.
- Cellen met vrije tekst (opmerkingen, notities) worden net als gewone tekst gescand, inclusief namen midden in een zin.
- Ik bevestig of wijzig de kolomregels in een overzicht voordat er iets gemaskeerd wordt.

**Wat behouden blijft.**
- Alle tabbladen, kolomvolgorde, opmaak, celtypen en formules. Formules die naar gemaskeerde cellen verwijzen blijven werken.
- Numerieke kolommen zonder persoonsgegevens (bedragen, aantallen) blijven ongewijzigd. Optioneel bedragen afronden of in banden zetten.
- Dezelfde waarde krijgt in het hele werkboek dezelfde placeholder, over tabbladen heen.

**Wat extra aandacht vraagt.**
- Tabbladnamen, kolomkoppen, opmerkingen bij cellen, verborgen kolommen en tabbladen, en documenteigenschappen (auteur, bedrijf) worden ook gescand. Verborgen inhoud wordt standaard gemaskeerd of verwijderd, met een melding.
- Gegevens in grafiektitels en namen van benoemde bereiken worden gemeld.
- Een kolom met een vast formaat (bijvoorbeeld klantnummer `KL-00123`) kan een consistente nepwaarde in hetzelfde formaat krijgen.

**Terug na Claude.**
- De tool zet de placeholders terug in alle cellen waar ze nog staan, ook in nieuwe kolommen en tabbladen.
- Een rapport laat zien welke placeholders niet terug te vinden waren of door Claude zijn veranderd.

**Snel plakken in de chat.** Knop "Kopieer als Markdown-tabel", met de eerste N rijen.

## Placeholders en mapping

- Consistent binnen een sessie en over tabbladen heen. Varianten van een naam ("Jan de Vries", "De Vries", "J. de Vries") worden aan elkaar gekoppeld.
- Formaat `[TYPE_n]`, per Excel-kolom te wisselen naar realistische nepwaarden (Faker).
- De mapping blijft lokaal: in de webapp in IndexedDB, optioneel versleuteld met een wachtwoord (Web Crypto, AES-GCM). In de CLI als JSON-bestand dat standaard in `.gitignore` staat.
- Een sessie kan ik exporteren en importeren; een export is altijd versleuteld.

## Workflow in de webapp

1. Tekst plakken of bestand slepen (.txt, .md, .docx, .xlsx, .csv).
2. Bij tekst: markeringen met kleur per type, per item aan of uit, zelf iets selecteren om toe te voegen. Bij Excel: eerst het overzicht van kolomregels, daarna een voorbeeld van het gemaskeerde blad.
3. Kopiëren voor Claude of gemaskeerd bestand opslaan.
4. Antwoord of bewerkt bestand terug, echte waarden worden hersteld, met een rapport van wat niet lukte.

## Later: in Claude Code

- CLI: `pfilter mask klanten.xlsx -o klanten.masked.xlsx --session s.json` en `pfilter unmask resultaat.xlsx --session s.json`.
- Een Claude Code `UserPromptSubmit`-hook die prompts controleert op BSN, IBAN en woorden uit de eigen lijst. Eerst waarschuwen, later maskeren.

---

# Tool 2: dummydatamaker

## Stap 1: profileren

Lees een echte databron lokaal in (Excel met meerdere tabbladen, CSV, JSON) en maak per kolom een profiel:

- Type: geheel getal, decimaal, datum, boolean, categorie, vrije tekst, identifier, persoonsgegeven (via de gedeelde herkenners)
- Aandeel ontbrekende waarden
- Numeriek: min, max, kwantielen, histogram
- Datum: bereik, verdeling per maand en weekdag
- Categorie: frequenties, zeldzame waarden (minder dan k=5) samengevoegd tot "Overig"
- Tekst: lengteverdeling en patroon (bijvoorbeeld `AA-999-A`), nooit de inhoud
- Relaties: correlaties tussen numerieke kolommen, kruistabellen tussen categorieën, sleutels tussen tabbladen of bestanden

Het profiel komt in `profile.json`. Dat bevat geen echte records en kan ik met Claude delen.

## Stap 2: genereren

- Persoonsgegevens en identifiers volledig nep (Faker `nl`), in hetzelfde formaat
- Numerieke kolommen volgen de gemeten verdeling en correlaties (eerste versie: Gaussian copula)
- Categorieën volgen de gemeten frequenties en onderlinge afhankelijkheden
- Ontbrekende waarden in dezelfde verhouding
- Koppelingen tussen tabbladen blijven kloppen
- Vaste seed: dezelfde instelling geeft dezelfde dataset
- Grootte zelf te kiezen, ook groter dan het origineel

## Stap 3: controleren

- Geen synthetisch record is gelijk aan een echt record
- Afstand tot het dichtstbijzijnde echte record (DCR) niet verdacht klein
- Geen zeldzame combinaties van kenmerken die naar één persoon wijzen
- Vergelijking echt versus synthetisch per kolom, als rapportpagina

## Uitvoer

- Excel (zelfde tabbladen en kolomvolgorde als het origineel), CSV en JSON
- `profile.json` en een `README` met instellingen en seed
- "Schema voor Claude": korte Markdown-beschrijving van tabellen, kolommen en typen

---

## Fases

**Fase 0, opzet.** Monorepo met de twee tools en het gedeelde package, lint, tests, CI die faalt bij netwerkverzoeken. Fixtures met nepdata, waaronder een Excel met meerdere tabbladen, formules, verborgen kolom en opmerkingen.

**Fase 1, gedeelde herkenners.** Alle regex-herkenners met validatie (elfproef, mod-97), kolomkop-herkenning, unit tests per herkenner.

**Fase 2, privacyfilter voor tekst.** Maskeren, mapping, herstellen. CLI en webapp. Eigen woordenlijst. Offline.

**Fase 3, privacyfilter voor Excel en CSV.** Kolomregels, celscan, behoud van opmaak en formules, verborgen inhoud, metadata, herstel van bewerkte bestanden, Markdown-export.

**Fase 4, NER.** Lokaal meertalig model, combineren met regex, varianten van namen koppelen.

**Fase 5, dummydatamaker profiler.** Excel, CSV en JSON inlezen, profiel, `profile.json`, schema-Markdown. Webapp en CLI.

**Fase 6, dummydatamaker generator.** Copula, koppelingen tussen tabbladen, checks, export naar Excel.

**Fase 7, extra's.** DOCX met behoud van opmaak, OCR, Claude Code-hook.

Na elke fase: werkende versie, tests groen, notitie in `docs/CHANGELOG.md`.

## Acceptatiecriteria

Privacyfilter:
- Testtekst met 20 bekende Nederlandse persoonsgegevens: minstens 19 gemaskeerd, geen enkele BSN, IBAN, e-mail, telefoonnummer of postcode in de uitvoer.
- Testwerkboek met 3 tabbladen: alle persoonsgegevens gemaskeerd, ook in verborgen kolommen, opmerkingen, tabbladnamen en eigenschappen. Formules en opmaak ongewijzigd.
- Maskeren en herstellen geeft exact het origineel terug, voor tekst en voor Excel.
- Een bewerkt Excel-bestand met een nieuwe kolom vol placeholders wordt correct hersteld.

Dummydatamaker:
- Excel van 10.000 rijen profileren en 10.000 synthetische rijen genereren in minder dan 10 seconden.
- Geen echt record in de synthetische uitvoer (automatische test).
- Sleutels tussen tabbladen kloppen in de synthetische uitvoer.

Beide:
- Webapp werkt met netwerk uit, na één keer laden.

## Werkafspraken voor Claude Code

- Gebruik nooit echte persoonsgegevens in code, tests of fixtures. Genereer testdata met Faker.
- Het gedeelde package en de core-packages mogen geen `fetch`, `http` of `XMLHttpRequest` importeren. Lintregel die dit afdwingt.
- Eerst tests per herkenner, dan implementatie.
- UI eenvoudig en toegankelijk. Kleuren: teal `#24837B`, roze `#A02F6F`, oranje `#BC5215`, donkerblauw `#0b1f38`, geel `#AD8301`. Noto Sans Condensed, koppen in Noto Sans Condensed Black, lokaal meegeleverd voor offline gebruik.
