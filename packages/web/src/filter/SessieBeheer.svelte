<script lang="ts">
  import { exporteerSessie, importeerSessie, isVersleuteld, placeholder } from "@privacy-lab/privacyfilter-core";
  import { app, download, huidigeSessie, wisAlles, zetOpslagWachtwoord, zetSessie, bewaar } from "./staat.svelte";
  import { TYPE_INFO } from "./typen";

  let toonWaarden = $state(false);
  let exportWw = $state("");
  let exportWw2 = $state("");
  let importBestand = $state<File | null>(null);
  let importWw = $state("");
  let opslagWw = $state("");
  let opslagWw2 = $state("");
  let melding = $state<{ soort: "goed" | "fout"; tekst: string } | null>(null);

  const entiteiten = $derived((app.sessieVersie, huidigeSessie().entiteiten));

  function zeg(soort: "goed" | "fout", tekst: string) {
    melding = { soort, tekst };
  }

  async function exporteer() {
    if (exportWw.length < 8) return zeg("fout", "Kies een wachtwoord van minstens 8 tekens.");
    if (exportWw !== exportWw2) return zeg("fout", "De wachtwoorden zijn niet gelijk.");
    const blob = await exporteerSessie(huidigeSessie(), exportWw);
    download(`privacyfilter-sessie-${new Date().toISOString().slice(0, 10)}.pfsessie`, JSON.stringify(blob, null, 2), "application/json");
    exportWw = exportWw2 = "";
    zeg("goed", "Versleutelde sessie opgeslagen. Zonder het wachtwoord is hij niet te openen; bewaar het goed.");
  }

  async function importeer() {
    if (!importBestand) return;
    try {
      const data = JSON.parse(await importBestand.text());
      if (!isVersleuteld(data)) return zeg("fout", "Dit bestand is geen versleutelde sessie-export.");
      const s = await importeerSessie(data, importWw);
      if (huidigeSessie().aantal && !confirm(`De huidige sessie (${huidigeSessie().aantal} waarden) wordt vervangen door de geïmporteerde (${s.aantal}). Doorgaan?`)) return;
      zetSessie(s);
      await bewaar();
      importWw = "";
      zeg("goed", `Geïmporteerd: ${s.aantal} waarden.`);
    } catch (e) {
      zeg("fout", (e as Error).message);
    }
  }

  async function wis() {
    if (!confirm("Sessie en woordenlijst wissen? Antwoorden met deze placeholders kun je daarna niet meer herstellen, tenzij je een export hebt.")) return;
    await wisAlles();
    zeg("goed", "Gewist.");
  }

  async function versleutelOpslag() {
    if (opslagWw.length < 8) return zeg("fout", "Kies een wachtwoord van minstens 8 tekens.");
    if (opslagWw !== opslagWw2) return zeg("fout", "De wachtwoorden zijn niet gelijk.");
    await zetOpslagWachtwoord(opslagWw);
    opslagWw = opslagWw2 = "";
    zeg("goed", "De opslag in deze browser is nu versleuteld. Bij het openen vraagt de app om het wachtwoord.");
  }

  async function ontsleutelOpslag() {
    if (!confirm("Versleuteling van de opslag uitzetten? De sessie staat dan leesbaar in deze browser.")) return;
    await zetOpslagWachtwoord(null);
    zeg("goed", "De opslag is niet meer versleuteld.");
  }
</script>

{#if melding}<p class="melding {melding.soort}" role="status">{melding.tekst}</p>{/if}

<div class="kolommen">
  <section class="paneel" aria-labelledby="inhoud-kop">
    <h2 id="inhoud-kop">Wat er in de sessie staat</h2>
    <p class="zacht klein">De koppeling tussen placeholder en echte waarde. Die heb je nodig om een antwoord te herstellen.</p>
    {#if entiteiten.length === 0}
      <p>Nog leeg.</p>
    {:else}
      <label class="vinkje"><input type="checkbox" bind:checked={toonWaarden} /> Toon de echte waarden</label>
      <table>
        <thead><tr><th>Placeholder</th><th>Type</th><th>Waarde</th></tr></thead>
        <tbody>
          {#each entiteiten as e (placeholder(e.type, e.nummer))}
            <tr>
              <td><code>{placeholder(e.type, e.nummer)}</code></td>
              <td>{TYPE_INFO[e.type].label}</td>
              <td>
                {#if toonWaarden}
                  {e.varianten[0]}{#if e.varianten.length > 1}<span class="zacht klein"> (+{e.varianten.length - 1} schrijfwijze{e.varianten.length > 2 ? "n" : ""})</span>{/if}
                {:else}
                  <span class="zacht">••••••</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <div class="rij" style="margin-top:1rem">
      <button class="gevaar" onclick={wis}>Sessie en woordenlijst wissen</button>
    </div>
  </section>

  <div class="stapel">
    <section class="paneel" aria-labelledby="export-kop">
      <h2 id="export-kop">Exporteren</h2>
      <p class="klein">Om dagen later nog te herstellen, of op een andere computer. Een export is altijd versleuteld.</p>
      <label for="ew1">Wachtwoord</label>
      <input id="ew1" type="password" autocomplete="new-password" bind:value={exportWw} />
      <label for="ew2" style="margin-top:.5rem">Nog een keer</label>
      <input id="ew2" type="password" autocomplete="new-password" bind:value={exportWw2} />
      <div class="rij" style="margin-top:.6rem"><button class="hoofd" onclick={exporteer} disabled={!entiteiten.length}>Versleuteld exporteren</button></div>
    </section>

    <section class="paneel" aria-labelledby="import-kop">
      <h2 id="import-kop">Importeren</h2>
      <label for="if">Bestand (.pfsessie)</label>
      <input id="if" type="file" accept=".pfsessie,application/json" onchange={(e) => (importBestand = e.currentTarget.files?.[0] ?? null)} />
      <label for="iw" style="margin-top:.5rem">Wachtwoord</label>
      <input id="iw" type="password" autocomplete="current-password" bind:value={importWw} />
      <div class="rij" style="margin-top:.6rem"><button onclick={importeer} disabled={!importBestand || !importWw}>Importeren</button></div>
    </section>

    <section class="paneel" aria-labelledby="opslag-kop">
      <h2 id="opslag-kop">Opslag in deze browser</h2>
      {#if app.wachtwoord}
        <p>Versleuteld met een wachtwoord. Je voert het in elke keer dat je de app opent.</p>
        <button onclick={ontsleutelOpslag}>Versleuteling uitzetten</button>
      {:else}
        <p class="klein">Nu niet versleuteld: wie deze browser kan openen, kan de sessie lezen. Met een wachtwoord wordt alles versleuteld bewaard.</p>
        <label for="ow1">Wachtwoord</label>
        <input id="ow1" type="password" autocomplete="new-password" bind:value={opslagWw} />
        <label for="ow2" style="margin-top:.5rem">Nog een keer</label>
        <input id="ow2" type="password" autocomplete="new-password" bind:value={opslagWw2} />
        <div class="rij" style="margin-top:.6rem"><button onclick={versleutelOpslag}>Opslag versleutelen</button></div>
      {/if}
    </section>
  </div>
</div>

<style>
  .stapel { display: grid; gap: 1.25rem; align-content: start; }
  .vinkje { display: inline-flex; gap: 0.4em; align-items: center; font-weight: 400; margin-bottom: 0.5rem; }
</style>
