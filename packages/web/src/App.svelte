<script lang="ts">
  import { onMount } from "svelte";
  import Privacyfilter from "./filter/Privacyfilter.svelte";
  import Dummydatabouwer from "./dummy/Dummydatabouwer.svelte";

  type Route = "start" | "filter" | "dummy";
  const vanHash = (): Route => (location.hash === "#filter" ? "filter" : location.hash === "#dummy" ? "dummy" : "start");
  let route = $state<Route>(vanHash());
  let offlineKlaar = $state(false);
  let nieuweVersie = $state(false);

  onMount(() => {
    const bij = () => {
      route = vanHash();
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", bij);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready.then(() => (offlineKlaar = true));
      // Neemt een nieuwe versie het over terwijl deze pagina open staat, dan horen pagina en bestanden niet meer bij elkaar.
      const hadVersie = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadVersie) nieuweVersie = true;
      });
    }
    return () => window.removeEventListener("hashchange", bij);
  });
</script>

<div class="pagina">
  <header>
    <div>
      <a class="merk" href="#start"><h1>Privacy-lab</h1></a>
      <p class="zacht">Werken met gevoelige gegevens en AI, zonder dat die gegevens je computer verlaten.</p>
    </div>
    <ul class="status klein" aria-label="Status">
      <li><span class="stip" class:aan={offlineKlaar}></span>{offlineKlaar ? "Werkt offline" : "Nog niet offline beschikbaar"}</li>
      <li><span class="stip aan"></span>Niets wordt geüpload</li>
    </ul>
  </header>

  {#if nieuweVersie}
    <div class="nieuw" role="status">
      <span>Er staat een nieuwe versie van Privacy-lab klaar.</span>
      <button class="hoofd" onclick={() => location.reload()}>Herladen</button>
      <span class="klein zacht">Je ingevoerde tekst gaat dan verloren; kopieer hem eerst als je hem wilt houden.</span>
    </div>
  {/if}

  <nav class="hoofdnav" aria-label="Kies een onderdeel">
    <a href="#start" aria-current={route === "start" ? "page" : undefined}>Start</a>
    <a href="#filter" aria-current={route === "filter" ? "page" : undefined}>Privacyfilter</a>
    <a href="#dummy" aria-current={route === "dummy" ? "page" : undefined}>Dummydatabouwer</a>
  </nav>

  <!-- Beide onderdelen blijven bestaan, zodat je bij wisselen niets kwijtraakt. -->
  <div hidden={route !== "filter"}><Privacyfilter /></div>
  <div hidden={route !== "dummy"}><Dummydatabouwer /></div>
  {#if route === "start"}
    <section class="keuze" aria-labelledby="keuze-kop">
      <h2 id="keuze-kop">Wat wil je doen?</h2>
      <div class="kaarten">
        <a class="kaart filter" href="#filter">
          <h3>Privacyfilter</h3>
          <p class="vraag">Ik wil een AI-assistent laten werken met mijn eigen tekst, zonder dat die namen en nummers ziet.</p>
          <p>
            Persoonsgegevens worden vervangen door plaatsvervangers als <code>[PERSOON_1]</code>. Het antwoord van de AI zet je daarna terug:
            de echte waarden komen weer op hun plek.
          </p>
          <span class="knop">Naar de privacyfilter →</span>
        </a>
        <a class="kaart dummy" href="#dummy">
          <h3>Dummydatabouwer</h3>
          <p class="vraag">Ik wil een tool bouwen of testen op data die op de mijne lijkt, of iets delen zonder echte gegevens.</p>
          <p>
            Uit je Excel-, CSV- of JSON-bestand maakt hij een nieuw bestand met dezelfde kolommen en verhoudingen, maar met verzonnen mensen.
          </p>
          <span class="knop">Naar de dummydatabouwer →</span>
        </a>
      </div>

      <h3 class="verschilkop">Het verschil</h3>
      <div class="scroll">
        <table class="verschil">
          <thead><tr><th></th><th>Privacyfilter</th><th>Dummydatabouwer</th></tr></thead>
          <tbody>
            <tr><th scope="row">Wat je krijgt</th><td>je eigen tekst, met de persoonsgegevens verborgen</td><td>een nieuw bestand met verzonnen gegevens</td></tr>
            <tr><th scope="row">Zit er echte inhoud in?</th><td><strong>ja</strong>: alles wat geen persoonsgegeven is blijft staan</td><td><strong>nee</strong>: elke rij is nieuw gemaakt</td></tr>
            <tr><th scope="row">Terug te draaien?</th><td><strong>ja</strong>, met de sessie die in je browser blijft</td><td><strong>nee</strong>, bewust niet</td></tr>
            <tr><th scope="row">Veilig om te delen?</th><td>met een AI-assistent om mee te werken; niet om rond te sturen</td><td>ja</td></tr>
            <tr><th scope="row">Bestanden</th><td>tekst (.txt, .md); Excel en CSV volgen</td><td>Excel, CSV en JSON</td></tr>
          </tbody>
        </table>
      </div>
      <p class="klein zacht">
        Beide onderdelen draaien helemaal in deze browser; je gegevens worden niet geüpload. De pagina mag maar met één andere plek
        verbinding maken: Hugging Face, en alleen om het taalmodel te downloaden als jij dat in de privacyfilter aanzet.
        Dat staat vast in de Content-Security-Policy van de pagina, die je in de ontwikkelaarstools van je browser kunt nakijken.
      </p>

      <h3 class="verschilkop">Waar komt dit vandaan?</h3>
      <div class="herkomst">
        <p>
          Privacy-lab is gebaseerd op het idee van <a href="https://privacymaker.app">Privacy Maker</a>, een gratis open-source tool die
          weer voortbouwt op <a href="https://github.com/WLojek/DocCloak">DocCloak</a>. Met die tools plak je een tekst of upload je een
          document. De tool zoekt namen, e-mailadressen, telefoonnummers en andere persoonsgegevens en vervangt ze door labels als
          <code>[PERSON_1]</code>. Die tekst geef je aan ChatGPT, Claude of een andere AI-assistent. Het antwoord plak je terug, en de tool
          zet de echte namen weer op hun plek. Alles gebeurt in je eigen browser; er gaat niets naar een server.
        </p>
        <p>
          Eerst nam ik alleen dat idee over en schreef ik de rest zelf. Toen ik later hun code echt las, zag ik dat DocCloak over een paar
          dingen beter had nagedacht dan ik: een naam die je één keer vindt ook verderop in de tekst maskeren, geen restje laten staan als
          twee treffers overlappen, het taalmodel controleren voordat je het gebruikt, en voorzichtiger zijn met terugzetten.
        </p>
        <p>
          Daarom draait de privacyfilter nu op <a href="https://github.com/WLojek/DocCloak.Core">DocCloak.Core</a> van Witold Łojek, de
          motor onder DocCloak. Ook de twee taalmodellen en hun SHA-256-controle komen daaruit. DocCloak.Core heeft een ruime licentie
          (Apache-2.0), en daardoor kan Privacy-lab zelf EUPL-1.2 blijven. De vermelding staat in het
          <a href="./NOTICE.txt">NOTICE-bestand</a>. Uit Privacy Maker en de DocCloak-app (allebei AGPL-3.0) is geen code overgenomen.
        </p>
        <p>
          Wat Privacy-lab er zelf aan toevoegt: Nederlandse herkenners (BSN, KvK, kenteken, postcode), Nederlandse namen ook zonder
          taalmodel, Nederlandse labels, een opgeslagen vervangingstabel die altijd versleuteld is, en de
          Dummydatabouwer. DocCloak kan meer met bestanden, zoals PDF's, scans en Word met opmaak. De volledige vergelijking staat in de
          <a href="https://github.com/mariekevvliet/privacy-lab#waar-het-op-voortbouwt">README</a>.
        </p>
      </div>
    </section>
  {/if}

  <footer class="klein zacht">
    <p>
      Privacy-lab · open source (EUPL-1.2) · <a href="https://github.com/mariekevvliet/privacy-lab">broncode en uitleg op GitHub</a>
    </p>
    <p>
      De privacyfilter draait op <a href="https://github.com/WLojek/DocCloak.Core">DocCloak.Core</a> van Witold Łojek (Apache-2.0,
      <a href="./NOTICE.txt">NOTICE</a>). Het idee komt van <a href="https://privacymaker.app">Privacy Maker</a> en
      <a href="https://github.com/WLojek/DocCloak">DocCloak</a>; zie "Waar komt dit vandaan?" op de startpagina.
    </p>
  </footer>
</div>

<style>
  .pagina { max-width: 1240px; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; display: grid; gap: 1.1rem; }
  .pagina > * { min-width: 0; }
  header { display: flex; gap: 1.5rem; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; }
  header p { margin: 0.2rem 0 0; max-width: 48rem; }
  .merk { color: inherit; text-decoration: none; }
  .merk h1 { margin: 0; }
  .status { list-style: none; margin: 0.3rem 0 0; padding: 0; display: grid; gap: 0.2rem; }
  .status li { display: flex; align-items: center; gap: 0.45rem; }
  .stip { width: 0.6rem; height: 0.6rem; border-radius: 50%; background: var(--lijn); border: 1.5px solid var(--zacht); }
  .stip.aan { background: var(--teal); border-color: var(--teal); }
  .nieuw { display: flex; flex-wrap: wrap; gap: 0.4rem 0.8rem; align-items: center; background: #e9f4f2; border-left: 5px solid var(--teal); border-radius: 6px; padding: 0.6rem 0.9rem; }
  .hoofdnav { display: flex; gap: 0.3rem; flex-wrap: wrap; border-bottom: 2px solid var(--blauw); }
  .hoofdnav a { padding: 0.5em 1.1em; border-radius: 6px 6px 0 0; font-weight: 800; font-stretch: 75%; font-size: 1.1rem; color: var(--blauw); text-decoration: none; }
  .hoofdnav a:hover { background: #ece8dd; }
  .hoofdnav a[aria-current="page"] { background: var(--blauw); color: #fff; }
  .keuze h2 { margin-bottom: 0.8rem; }
  .kaarten { display: grid; gap: 1.1rem; grid-template-columns: repeat(auto-fit, minmax(19rem, 1fr)); }
  .kaart { display: grid; gap: 0.4rem; align-content: start; background: var(--vlak); border: 1px solid var(--lijn); border-top: 6px solid var(--k); border-radius: 10px; padding: 1.1rem 1.25rem; color: var(--blauw); text-decoration: none; }
  .kaart:hover { box-shadow: 0 2px 10px #0b1f3822; }
  .kaart.filter { --k: var(--roze); }
  .kaart.dummy { --k: var(--teal); }
  .kaart h3 { font-size: 1.4rem; margin: 0; }
  .kaart p { margin: 0; }
  .vraag { font-weight: 700; }
  .knop { justify-self: start; margin-top: 0.4rem; font-weight: 800; color: var(--k); }
  .verschilkop { margin-top: 1.6rem; }
  .herkomst p { max-width: 52rem; }
  .herkomst a { color: var(--teal); }
  .verschil { background: var(--vlak); }
  .verschil th[scope="row"] { width: 13rem; }
  footer { margin-top: 1.5rem; }
  footer a { color: inherit; }
  footer p { max-width: 52rem; margin: 0.3rem 0; }
</style>
