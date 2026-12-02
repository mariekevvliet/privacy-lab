<script lang="ts">
  import { leesWoordenlijst } from "@privacy-lab/privacyfilter-core";
  import { app, bewaar, download } from "./staat.svelte";

  let status = $state("");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const aantal = $derived(leesWoordenlijst(app.woordenlijst).length);

  function gewijzigd(waarde: string) {
    app.woordenlijst = waarde;
    status = "Nog niet bewaard…";
    clearTimeout(timer);
    timer = setTimeout(async () => {
      await bewaar();
      status = "Bewaard.";
    }, 800);
  }
</script>

<section class="paneel" aria-labelledby="wl-kop">
  <h2 id="wl-kop">Eigen woordenlijst</h2>
  <p>
    Namen van klanten, collega's, projecten en codenamen die de herkenners niet kennen. Deze worden altijd gemaskeerd,
    ongeacht hoofdletters. Eén term per regel. Zet er een type voor als je wilt, bijvoorbeeld
    <code>PERSOON: Jan de Vries</code> of <code>ORGANISATIE: Acme bv</code>. Zonder type wordt het <code>[TERM_n]</code>.
    Regels die met <code>#</code> beginnen zijn commentaar.
  </p>
  <textarea aria-labelledby="wl-kop" value={app.woordenlijst} oninput={(e) => gewijzigd(e.currentTarget.value)} spellcheck="false" placeholder={"# klanten\nPERSOON: Jan de Vries\nORGANISATIE: Acme bv\nProject Zeeleeuw"}></textarea>
  <div class="rij" style="margin-top:.6rem">
    <span class="zacht">{aantal} {aantal === 1 ? "term" : "termen"}</span>
    <button onclick={() => download("woordenlijst.txt", app.woordenlijst)} disabled={!aantal}>Opslaan als .txt</button>
    <span class="klein" role="status">{status}</span>
  </div>
  <p class="klein zacht" style="margin-top:.6rem">Ook bruikbaar in de commandoregel: <code>pfilter mask brief.txt -w woordenlijst.txt --sessie s.session.json</code>.</p>
</section>
