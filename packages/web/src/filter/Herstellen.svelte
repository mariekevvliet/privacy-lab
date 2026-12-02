<script lang="ts">
  import { herstelTekst } from "@privacy-lab/privacyfilter-core";
  import { app, download, huidigeSessie, leesBestand } from "./staat.svelte";

  let antwoord = $state("");
  let melding = $state("");

  const resultaat = $derived.by(() => {
    void app.sessieVersie;
    return herstelTekst(antwoord, huidigeSessie(), { verwacht: app.laatstGebruikt });
  });
  const aantalHersteld = $derived(Object.values(resultaat.rapport.hersteld).reduce((a, b) => a + b, 0));

  async function kopieer() {
    try {
      await navigator.clipboard.writeText(resultaat.tekst);
      melding = "Gekopieerd.";
    } catch {
      melding = "Kopiëren lukte niet; gebruik Opslaan.";
    }
  }

  async function openBestand(f: File | undefined) {
    if (!f) return;
    try {
      antwoord = await leesBestand(f);
    } catch (e) {
      melding = (e as Error).message;
    }
  }
</script>

<div class="kolommen">
  <section class="paneel" aria-labelledby="antwoord-kop">
    <h2 id="antwoord-kop">Antwoord van de AI-assistent</h2>
    <p class="zacht klein">Plak hier het antwoord met placeholders zoals [PERSOON_1].</p>
    <textarea aria-labelledby="antwoord-kop" bind:value={antwoord} placeholder="[PERSOON_1] kan het best gebeld worden op [TELEFOON_1]…"></textarea>
    <div class="rij" style="margin-top:.6rem">
      <label class="bestand">
        <input type="file" accept=".txt,.md,text/plain,text/markdown" onchange={(e) => openBestand(e.currentTarget.files?.[0])} />
        <span>Bestand openen</span>
      </label>
      <button onclick={() => (antwoord = "")} disabled={!antwoord}>Leegmaken</button>
    </div>
  </section>

  <section class="paneel" aria-labelledby="hersteld-kop">
    <h2 id="hersteld-kop">Met de echte waarden</h2>
    {#if !antwoord}
      <p class="zacht">De herstelde tekst verschijnt hier. Hij verlaat deze computer niet.</p>
    {:else}
      <div class="uitvoer">{resultaat.tekst}</div>
      <div class="rij" style="margin-top:.75rem">
        <button class="hoofd" onclick={kopieer}>Kopiëren</button>
        <button onclick={() => download("hersteld.txt", resultaat.tekst)}>Opslaan als .txt</button>
        {#if melding}<span class="klein" role="status">{melding}</span>{/if}
      </div>

      <h3 style="margin-top:1.1rem">Rapport</h3>
      <p class="melding goed">{aantalHersteld} {aantalHersteld === 1 ? "placeholder" : "placeholders"} teruggezet.</p>
      {#if resultaat.rapport.aangepast.length}
        <div class="melding">
          <strong>Door de AI-assistent veranderd, toch teruggezet:</strong>
          <ul>{#each resultaat.rapport.aangepast as a, i (i)}<li><code>{a.gevonden}</code> → <code>{a.placeholder}</code></li>{/each}</ul>
        </div>
      {/if}
      {#if resultaat.rapport.onbekend.length}
        <div class="melding fout">
          <strong>Niet gevonden in de sessie, blijven staan:</strong>
          {#each resultaat.rapport.onbekend as o, i (i)}<code>{o}</code>{i < resultaat.rapport.onbekend.length - 1 ? ", " : ""}{/each}
          <br /><span class="klein">Komt het antwoord uit een andere sessie? Importeer die bij Sessie.</span>
        </div>
      {/if}
      {#if resultaat.rapport.ontbrekend.length}
        <p class="klein zacht">Uit je laatste maskering niet in het antwoord: {resultaat.rapport.ontbrekend.join(", ")}. Dat is meestal prima.</p>
      {/if}
    {/if}
  </section>
</div>

<style>
  .bestand { position: relative; display: inline-block; margin: 0; font-weight: 600; }
  .bestand input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .bestand span { display: inline-block; border: 1.5px solid var(--blauw); border-radius: 6px; padding: 0.35em 0.9em; background: var(--vlak); }
  .bestand:focus-within span { outline: 3px solid var(--geel); outline-offset: 2px; }
  ul { margin: 0.3em 0 0; padding-left: 1.2em; }
</style>
