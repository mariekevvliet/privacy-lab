<script lang="ts">
  import { onMount } from "svelte";
  import { app, huidigeSessie, laad } from "./staat.svelte";
  import Maskeren from "./Maskeren.svelte";
  import Herstellen from "./Herstellen.svelte";
  import Woordenlijst from "./Woordenlijst.svelte";
  import SessieBeheer from "./SessieBeheer.svelte";
  import Ontgrendel from "./Ontgrendel.svelte";

  type Tab = "maskeren" | "herstellen" | "woordenlijst" | "sessie";
  const TABS: { id: Tab; label: string }[] = [
    { id: "maskeren", label: "1. Maskeren" },
    { id: "herstellen", label: "2. Terugzetten" },
    { id: "woordenlijst", label: "Eigen woordenlijst" },
    { id: "sessie", label: "Sessie" },
  ];
  let tab = $state<Tab>("maskeren");
  const aantal = $derived((app.sessieVersie, huidigeSessie().aantal));

  onMount(() => {
    if (app.status === "laden") laad();
  });
</script>

<div class="onderdeel">
  <section class="paneel onderdeelkop" aria-labelledby="filter-kop">
    <h2 id="filter-kop">Privacyfilter: je eigen tekst maskeren</h2>
    <p class="intro">
      Plak een tekst. Namen, e-mailadressen, telefoonnummers, BSN's en andere persoonsgegevens worden vervangen door
      plaatsvervangers als <code>[PERSOON_1]</code> en <code>[EMAIL_1]</code>. Die tekst geef je aan een AI-assistent. Het antwoord
      plak je terug, en de echte waarden komen weer op hun plek. De koppeling tussen plaatsvervanger en echte waarde blijft in deze browser.
    </p>
    <p class="let-op">
      <strong>Let op:</strong> dit is nog steeds je echte tekst. Alleen wat herkend wordt als persoonsgegeven, bedrag,
      datum, nummer of wachtwoord is verborgen; wat er over iemand gezegd wordt, blijft staan. Wil je iets om veilig te delen, gebruik dan de Dummydatabouwer.
    </p>
    <ul class="status klein" aria-label="Status">
      <li><span class="stip aan"></span>{aantal} {aantal === 1 ? "waarde" : "waarden"} in de sessie</li>
      <li><span class="stip" class:aan={!!app.wachtwoord}></span>Opslag {app.wachtwoord ? "versleuteld" : "niet versleuteld"}</li>
      <li class="zacht">Nu voor tekst (.txt, .md). Excel en CSV volgen.</li>
    </ul>
  </section>

  {#if app.status === "laden"}
    <p>Laden…</p>
  {:else if app.status === "vergrendeld"}
    <Ontgrendel />
  {:else}
    <nav class="tabs" aria-label="Onderdelen van de privacyfilter">
      {#each TABS as t (t.id)}
        <button class="tab" aria-current={tab === t.id ? "page" : undefined} onclick={() => (tab = t.id)}>{t.label}</button>
      {/each}
    </nav>
    <!-- Alle tabbladen blijven bestaan, zodat je tekst niet verdwijnt als je even naar de woordenlijst gaat. -->
    <div hidden={tab !== "maskeren"}><Maskeren naarHerstellen={() => (tab = "herstellen")} /></div>
    <div hidden={tab !== "herstellen"}><Herstellen /></div>
    <div hidden={tab !== "woordenlijst"}><Woordenlijst /></div>
    <div hidden={tab !== "sessie"}><SessieBeheer /></div>
  {/if}
</div>

<style>
  .onderdeel { display: grid; gap: 1.1rem; }
  .onderdeel > * { min-width: 0; }
  .onderdeelkop h2 { margin-bottom: 0.4rem; }
  .intro { font-size: 1.05rem; max-width: 52rem; }
  .let-op { border-left: 4px solid var(--oranje); background: #fbf0e8; padding: 0.5em 0.8em; border-radius: 4px; max-width: 52rem; }
  .status { list-style: none; margin: 0.6rem 0 0; padding: 0; display: flex; gap: 0.4rem 1.2rem; flex-wrap: wrap; }
  .status li { display: flex; align-items: center; gap: 0.45rem; }
  .stip { width: 0.6rem; height: 0.6rem; border-radius: 50%; background: var(--lijn); border: 1.5px solid var(--zacht); }
  .stip.aan { background: var(--teal); border-color: var(--teal); }
  .tabs { display: flex; gap: 0.25rem; border-bottom: 2px solid var(--blauw); flex-wrap: wrap; }
  .tab { border: none; border-radius: 6px 6px 0 0; background: transparent; padding: 0.5em 1em; font-weight: 700; font-stretch: 75%; font-size: 1.05rem; }
  .tab[aria-current="page"] { background: var(--blauw); color: #fff; }
</style>
