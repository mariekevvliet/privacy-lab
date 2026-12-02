<script lang="ts">
  import { ontgrendel, wisAlles } from "./staat.svelte";

  let ww = $state("");
  let fout = $state("");
  let bezig = $state(false);

  async function open(e: SubmitEvent) {
    e.preventDefault();
    bezig = true;
    fout = "";
    try {
      await ontgrendel(ww);
    } catch (x) {
      fout = (x as Error).message;
    } finally {
      bezig = false;
    }
  }

  async function opnieuw() {
    if (confirm("De opgeslagen sessie en woordenlijst wissen en opnieuw beginnen?")) await wisAlles();
  }
</script>

<section class="paneel ontgrendel" aria-labelledby="og-kop">
  <h2 id="og-kop">Opslag ontgrendelen</h2>
  <p>Je sessie en woordenlijst zijn versleuteld bewaard. Voer het wachtwoord in.</p>
  <form onsubmit={open}>
    <label for="ogw">Wachtwoord</label>
    <!-- svelte-ignore a11y_autofocus -->
    <input id="ogw" type="password" autocomplete="current-password" bind:value={ww} autofocus />
    <div class="rij" style="margin-top:.6rem">
      <button class="hoofd" type="submit" disabled={!ww || bezig}>{bezig ? "Bezig…" : "Ontgrendelen"}</button>
      <button type="button" class="gevaar" onclick={opnieuw}>Wachtwoord kwijt: opnieuw beginnen</button>
    </div>
    {#if fout}<p class="melding fout" role="alert">{fout}</p>{/if}
  </form>
</section>

<style>
  .ontgrendel { max-width: 32rem; }
</style>
