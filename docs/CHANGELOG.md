# Changelog

## DocCloak.Core als motor (2026-12-09)

- De privacyfilter draait op [DocCloak.Core](https://github.com/WLojek/DocCloak.Core) 0.18.1 (Apache-2.0). Onze Nederlandse herkenners, namenlijsten en woordenlijst gaan samen met de regels van DocCloak.Core en de treffers van het taalmodel door hun pijplijn (`vindPersoonsgegevens` in `privacyfilter/core/src/motor.ts`).
- Wat daardoor nieuw is: een gevonden naam of waarde wordt in de hele tekst opnieuw opgezocht (ook de achternaam alleen; Nederlandse achternamen die ook gewone woorden zijn, zoals "bakker", alleen met een hoofdletter); bij overlap wordt het restje van de verliezer ook gemaskeerd; creditcards, bedragen, API-sleutels en wachtwoorden, bedrijfsnamen met rechtsvorm en nummers met een label worden herkend. Nieuwe typen: CREDITCARD, BEDRAG, GEHEIM, OVERIG.
- Terugzetten volgt DocCloak.Core: meer vormen herkend (`[EMAIL-1]`, `**[EMAIL_1]**`, `` `EMAIL_1` ``, `[EMAIL_1.]`, placeholders binnen haken met meer tekst), alleen bij een eenduidige match, en kaal in kleine letters (`email_1`) niet meer.
- Taalmodel: het distilbert-model is vervangen door de modellen van DocCloak.Core, BardS.ai EU PII (279 MB, standaard) en GLiNER PII Small (83 MB). Downloads komen van een vaste versie en worden gecontroleerd met SHA-256. In de webapp kies je het model; `pfilter model --klein` voor het kleine.
- Webapp: alleen de pijplijn van DocCloak.Core zit in de hoofdbundel; modellen en ONNX Runtime laden pas als je het taalmodel aanzet. Overbodige kopieën van de runtime (66 MB) worden niet meer meegeleverd. `NOTICE.txt` en de Apache-licentie staan in de gebouwde site.
- Bronvermelding op de site, in de README en in `NOTICE` bijgewerkt.

## Fase 4b: taalmodel als knop (2026-12-02)

- Nieuw pakket `@privacy-lab/ner`: namen, organisaties en plaatsen herkennen met `Xenova/distilbert-base-multilingual-cased-ner-hrl` (ONNX, ~135 MB, tien talen waaronder Nederlands) via transformers.js. Het model wordt pas geladen als je daarom vraagt; de uitkomst gaat als extra herkenner mee in `detecteer()`. Modelstukjes worden terug naar de tekst gebracht, opgerekt tot hele woorden en samengevoegd (persoon wint van organisatie bij aangrenzende stukken). Plaatsen krijgen lagere zekerheid.
- Webapp: knop "Taalmodel aanzetten" in de privacyfilter, met uitleg vooraf (eenmalig downloaden van Hugging Face, je tekst gaat niet mee). Daarna bewaard in de browser en ook offline bruikbaar; de keuze wordt onthouden. De rekenmotor (ONNX runtime) wordt meegeleverd in `ort/` maar pas geladen als iemand het model aanzet.
- Content-Security-Policy: `connect-src 'self'` plus Hugging Face (alleen voor het model) en `'wasm-unsafe-eval'` voor WebAssembly. Teksten op de pagina en in de README aangepast.
- CLI: `pfilter model` downloadt het model naar `models/`; `pfilter mask/scan --ner` gebruikt het, zonder internet.
- Namenlijst: voorzetsels als "bij" en "in" tellen alleen als tussenvoegsel met een lidwoord erna ("in 't Veld"), zodat "Sanne bij Rabobank in Utrecht" geen naam meer wordt.
- Getest in de browser met de echte beveiligingsregels, ook offline met de server uit.

## Fase 4a: namen zonder taalmodel (2026-12-02)

- Namenherkenner in `shared`: lijsten van Nederlandse voor- en achternamen (Faker nl plus een aanvullende lijst met oudere namen en namen van Turkse, Marokkaanse, Surinaamse en andere herkomst) en signaalwoorden (aanspreekvormen, titels, rollen als collega of huisarts, afsluitingen als "Met vriendelijke groet,"). Tussenvoegsels, initialen, dubbele achternamen en Sr./Jr. gaan mee. Een losse voornaam krijgt zekerheid 0,6; woorden die ook gewone woorden zijn (Roos, Mei, Storm, Ben) tellen alleen mee met een achternaam of signaalwoord.
- Varianten van een naam koppelen: na "Ingrid Bakker" worden "Ingrid" en "mevrouw Bakker" `[PERSOON_1.2]` en `[PERSOON_1.3]`, mits er maar één eerdere persoon past. Terugzetten blijft exact.
- Acceptatie: de nepbrief haalt nu zonder woordenlijst 19 van de 20 (alleen de organisatie ontbreekt). Kanttekening: die namen komen uit dezelfde Faker-lijst; echte teksten met ongewone namen scoren lager.
- Privacyfilter: tekst blijft staan bij wisselen van tabblad.
- De dummydatabouwer herkent namenkolommen nu ook aan de waarden, niet alleen aan de kolomkop.

## Eén tool (2026-12-02)

- Privacyfilter en Dummydatabouwer samen in één webapp (`packages/web`): startscherm "Wat wil je doen?" met twee kaarten en een tabel met het verschil (echte inhoud of niet, omkeerbaar of niet, veilig om te delen of niet). Wisselen tussen de onderdelen bewaart je invoer.
- De nieuwste dummydatabouwer-code overgenomen uit de losse repo: veilige e-maildomeinen (example.com/.net/.org), per kolom waarom iets herkend wordt, uitklapbare uitleg, duidelijkere beschrijving voor een AI-assistent, losse profile.json openen.
- Privacyfilter spreekt van "AI-assistent" in plaats van "Claude"; "Herstellen" heet nu "Terugzetten", met een let-op dat het gemaskeerde resultaat nog echte inhoud bevat.
- De aparte webapps `privacyfilter/web` en `dummydata/web` zijn vervangen door `web`.

## Fase 6 — dummydatamaker: generator en controle (2026-12-01)

- `genereer(profiel, { seed, schaal, rijen })`: getallen en datums via een Gaussian copula (correlaties op normal scores, terug via 21 kwantielen), categorieën uit de frequenties met afhankelijkheden uit de kruistabellen, persoonsgegevens nep in de vorm van de echte kolom (namen met passende e-mail, geldige BSN's en IBANs, telefoon in het gemeten patroon), identifiers met dezelfde prefix en breedte maar nieuwe nummers, sleutels naar bestaande nep-ouders met een vergelijkbaar aantal per ouder, ontbrekende waarden in dezelfde verhouding, formules binnen een rij opnieuw uitgerekend (eigen kleine rekenaar, geen eval). Zelfde seed + zelfde profiel = zelfde dataset, ook op een andere dag.
- `controleer(echt, synthetisch, profiel)`: gelijke rijen (moet 0), afstand tot de dichtstbijzijnde echte rij (Gower, steekproef, vergeleken met echte rijen onderling), zeldzame combinaties van kenmerken, persoonsgegevens die toevallig ook in de echte data staan, en per kolom KS- of TVD-afstand. Oordeel ok / let op / probleem. Het rapport bevat geen echte waarden.
- Schrijvers in `shared/io`: .xlsx (tabbladen, kolomvolgorde, formules met resultaat, getalnotatie, verborgen kolommen en tabbladen), .csv (puntkomma, decimale komma, dd-mm-jjjj), .json.
- `rapportHtml` (zelfstandige rapportpagina) en `leesMij` (README met seed en instellingen).
- CLI `dummy synth <bron of profile.json> [-o map] [--seed] [--schaal] [--rijen N | Tabel=N] [--formaat xlsx,csv,json]`: schrijft data, profile.json, schema.md, rapport.html, rapport.json en README.md. Exitcode 2 bij oordeel "probleem".
- Webapp: genereren met seed en aantal rijen, oordeel en bevindingen, voorbeeldrijen met afstand per kolom, downloads (xlsx, csv per tabel, json, rapport, README). Offline getest met de server uit.
- Acceptatie: 10.000 rijen inlezen uit .xlsx, profileren en genereren in 0,7 s; geen echte rij in de uitvoer; sleutels kloppen. 263 tests groen.
- Fixtures en generator gebruiken nu een vaste referentiedatum voor Faker (geboortedatums schoven per dag op).
- Bekende grenzen: samenhang tussen getallen en categorieën wordt niet nagebootst; vrije tekst is opvultekst (Latijn); formules die naar andere tabbladen verwijzen rekent Excel zelf uit bij openen. Na een nieuwe build heeft de webapp één extra herlaadbeurt nodig voordat de service worker de nieuwe versie toont.

## Fase 5 — dummydatamaker: profiler (2026-12-01)

Op verzoek naar voren gehaald, vóór fase 3 (Excel in de filter) en 4 (NER).

- `@privacy-lab/shared/io`: één tabelmodel voor .xlsx (alle tabbladen, verborgen kolommen en tabbladen, formules als sjabloon met `{r}`), .csv (puntkomma of komma, Nederlandse getallen en datums; voorloopnullen en lange cijferreeksen blijven tekst) en .json (lijst van objecten, of object met lijsten; geneste velden platgeslagen). Oude .xls wordt geweigerd met uitleg. Deze lezers gebruikt de filter straks ook.
- `profileer(bron)`: per kolom soort (geheel, decimaal, datum, boolean, categorie, tekst, identifier), ontbrekend, uniek, persoonsgegeven (via de gedeelde herkenners), 21 kwantielen, histogram, datumverdeling per maand en weekdag, categorieën met k-samenvoeging tot "Overig", patronen als `AA-999-A` (alleen bij k of meer), identifiers met prefix en cijferbreedte, formules. Per tabel: correlaties op normal scores (klaar voor de copula), kruistabellen met Cramér's V en onderdrukte kleine cellen. Tussen tabellen: sleutels (Orders.KlantID → Klanten.KlantID) met aantal per ouder.
- Privacyregels in het profiel: geen waarden uit persoonsgegevenskolommen, geen vrije tekst, geboortedatums afgerond op de maand. Test: geen enkel van de 372 geplante gegevens uit de fixture staat in `profile.json` of in het schema.
- Bekende grens: tabel- en kolomnamen gaan letterlijk mee. Het profiel waarschuwt daarvoor en tabellen kun je hernoemen (`--hernoem`, of in de webapp).
- `schemaVoorClaude(profiel)`: Markdown met tabellen, kolommen, typen en koppelingen om in een prompt te plakken.
- CLI `dummy profile <bestand> [-o] [--schema] [--k] [--hernoem]`, `dummy.cmd` voor Windows.
- Webapp (Svelte 5, :8863): bestand erin, profiel per tabel met verdelingsstaafjes, hernoemen, k instellen, profile.json en schema downloaden of kopiëren. CSP zonder netwerk en een eigen service worker; offline getest met de server uit.
- 10.000 rijen × 10 kolommen profileren: ruim binnen 4 seconden (test).
- `pnpm check` draait nu svelte-check op beide webapps. 228 tests groen.

## Fase 2 — privacyfilter voor tekst (2026-12-01)

- Core: `Sessie` (mapping, `[TYPE_n]`, schrijfwijzen als `[TYPE_n.v]`), `maskeerTekst`, `herstelTekst` (herstelt ook placeholders die Claude veranderde, met rapport), versleutelde export (PBKDF2 + AES-GCM), woordenlijst als tekst.
- CLI `pfilter` (mask, unmask alleen naar bestand, scan zonder waarden, sessie export/import/info). `pfilter.cmd` voor Windows.
- Webapp (Svelte 5): markeren met aan/uit, zelf selecteren, kopiëren voor Claude, herstellen met rapport, woordenlijst, sessiebeheer, optioneel versleutelde opslag. CSP `connect-src 'none'`, eigen service worker. In de browser getest: werkt offline met de server uit.
- Fixture `fixtures/brief.txt` (20 gegevens): zonder woordenlijst 15/20 (namen wachten op NER), met woordenlijst 20/20.
- `pnpm check` draait nu ook svelte-check op de webapp. Alles groen: 201 tests, 0 fouten.

## Fase 1 — gedeelde herkenners (2026-12-01)

- `@privacy-lab/shared` heeft regex-herkenners met validatie voor e-mail, telefoon (NL en internationaal, genormaliseerd naar E.164), BSN (elfproef; zonder elfproef alleen bij het woord "BSN", met lage zekerheid), IBAN (mod-97 plus lengte per land; een NL-IBAN met tikfout wordt gemarkeerd met lage zekerheid), postcode, KvK (alleen met contextwoord, of binnen een KvK-kolom), kenteken (alle 14 sidecodes), datum (numeriek, ISO, NL/EN tekst; geboortedatum met hogere zekerheid), IPv4/IPv6, URL's met persoonsdata (e-mail, gevoelige parameters, profielpagina's) en straat + huisnummer (NL en EN).
- Eigen woordenlijst: hele woorden, hoofdletterongevoelig, langste term eerst, met optioneel type per term.
- `detecteer(tekst, opties)` combineert alles. Bij overlap wint de langste treffer, dan het belangrijkste type, dan de hoogste zekerheid. Elke treffer heeft een `genormaliseerd` veld, zodat varianten straks dezelfde placeholder krijgen.
- `herkenKolomkop` en `kolomVoorstel`: per kolom een voorstel (hele kolom maskeren, cellen scannen of laten) op basis van de kop en een steekproef van de waarden.
- Nep-generators (BSN, IBAN, postcode, telefoon, kenteken, KvK) verhuisd van de fixtures naar `shared/src/nep`, zodat de dummydatamaker ze straks ook gebruikt.
- Tests: 174 groen. Per herkenner bekende vormen, Faker-waarden in een zin en valse positieven. Integratietest: alle 200+ geplante regex-gegevens in de Excel-fixture (cellen, vrije tekst, opmerkingen) worden gevonden; bedragen, order-ID's en segmenten geven geen treffers.
- Bekende grenzen: namen, plaatsen en organisaties alleen via de woordenlijst of de kolomkop (NER komt in fase 4). Straten zonder achtervoegsel ("Dam 1") worden gemist. Kentekens zonder streepjes worden niet herkend.

## Fase 0 — opzet (2026-11-30)

- Monorepo met pnpm workspaces: `@privacy-lab/shared`, privacyfilter (core, cli, web) en dummydata (core, cli, web). De twee tools delen alleen `shared`.
- Beslissingen vastgelegd in `PLAN.md`: EUPL-1.2, Svelte 5, `[TYPE_n]` als standaard, export altijd versleuteld, geen .xls, alles TypeScript.
- Lintregel: `shared` en `*/core` mogen geen netwerkmodules of `fetch`/`XMLHttpRequest`/`WebSocket`/`sendBeacon` gebruiken. Getest in `test/lintregel.test.ts`.
- Netwerkbewaker (`test/netwerkbewaker.ts`) draait voor elke test en laat de test falen bij elk netwerkverzoek, ook als de fout wordt ingeslikt.
- Fixture `fixtures/klantenbestand.xlsx` (Faker nl, seed 20261130) met drie tabbladen, persoonsnaam in een tabbladnaam, verborgen BSN-kolom, celopmerkingen, vrije tekst, formules binnen en tussen tabbladen, benoemd bereik, opmaak en documenteigenschappen. `klantenbestand.manifest.json` zegt waar elk geplant gegeven staat (372 stuks).
- CI (GitHub Actions): lint, typecheck, test.
