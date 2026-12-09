<script lang="ts">
  import type { DetectedEntity } from "@doccloak/core";
  import type { Detectie, PiiType, Term } from "@privacy-lab/shared";
  import { Sessie, leesWoordenlijst, maskeerTekst, formatWoordenlijst, vindPersoonsgegevens } from "@privacy-lab/privacyfilter-core";
  import { app, bewaar, download, huidigeSessie, leesBestand, sessieGewijzigd } from "./staat.svelte";
  import { HANDMATIGE_TYPEN, TYPE_INFO } from "./typen";
  import { onMount } from "svelte";
  import { MODELLEN, kiesModel, ner, nerStondAan, vindMetNer, zetNerAan, zetNerUit } from "./ner.svelte";

  let { naarHerstellen }: { naarHerstellen: () => void } = $props();

  let tekst = $state("");
  let bestandsnaam = $state("tekst");
  let uitgezet = $state(new Set<string>());
  let uitTypes = $state(new Set<PiiType>());
  let extraTermen = $state<Term[]>([]);
  let selectie = $state("");
  let selectieType = $state<PiiType>("PERSOON");
  let selectieBewaren = $state(true);
  let melding = $state<{ soort: "goed" | "fout" | ""; tekst: string }>({ soort: "", tekst: "" });
  let sleep = $state(false);
  // Uitkomsten van het taalmodel horen bij precies één versie van de tekst.
  let nerDetecties = $state<DetectedEntity[]>([]);
  let nerVoor = $state("");

  onMount(() => {
    if (nerStondAan()) zetNerAan();
  });

  $effect(() => {
    const t = tekst;
    if (ner.status !== "klaar" || !t) {
      nerDetecties = [];
      nerVoor = "";
      return;
    }
    const wacht = setTimeout(async () => {
      const ds = await vindMetNer(t);
      if (t === tekst) {
        nerDetecties = ds;
        nerVoor = t;
      }
    }, 250);
    return () => clearTimeout(wacht);
  });

  function taalmodelAanzetten() {
    const ok = confirm(
      `${MODELLEN[ner.model].naam} is ongeveer ${MODELLEN[ner.model].mb} MB en wordt eenmalig gedownload van Hugging Face (huggingface.co). ` +
        "Elk bestand wordt gecontroleerd met een vaste vingerafdruk (SHA-256). Daarna staat het in je browser en werkt het ook offline.\n\n" +
        "Alleen het model wordt gedownload. Je tekst gaat niet mee: het model draait op deze computer.\n\nDoorgaan?",
    );
    if (ok) zetNerAan();
  }

  const sleutel = (d: Detectie) => `${d.start}:${d.eind}`;
  const termen = $derived([...leesWoordenlijst(app.woordenlijst), ...extraTermen]);
  const detecties = $derived(
    tekst ? vindPersoonsgegevens(tekst, { woordenlijst: termen, taalmodel: nerVoor === tekst ? nerDetecties : [] }) : [],
  );
  const actief = $derived(detecties.filter((d) => !uitgezet.has(sleutel(d)) && !uitTypes.has(d.type)));
  const perType = $derived(
    [...detecties.reduce((m, d) => m.set(d.type, (m.get(d.type) ?? 0) + 1), new Map<PiiType, number>())].sort((a, b) => b[1] - a[1]),
  );
  // Voorbeeld op een kopie van de sessie: pas bij kopiëren of opslaan wordt de echte sessie bijgewerkt.
  const voorbeeld = $derived.by(() => {
    void app.sessieVersie;
    return maskeerTekst(tekst, Sessie.vanJSON(huidigeSessie().naarJSON()), { detecties: actief });
  });
  const stukken = $derived.by(() => {
    const uit: { tekst: string; d?: Detectie }[] = [];
    let pos = 0;
    for (const d of detecties) {
      if (d.start > pos) uit.push({ tekst: tekst.slice(pos, d.start) });
      uit.push({ tekst: d.tekst, d });
      pos = d.eind;
    }
    uit.push({ tekst: tekst.slice(pos) });
    return uit;
  });

  function nieuweTekst(t: string) {
    tekst = t;
    uitgezet = new Set();
    melding = { soort: "", tekst: "" };
  }

  function wissel(d: Detectie) {
    const k = sleutel(d);
    const n = new Set(uitgezet);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    uitgezet = n;
  }

  function wisselType(t: PiiType) {
    const n = new Set(uitTypes);
    if (n.has(t)) n.delete(t);
    else n.add(t);
    uitTypes = n;
  }

  async function openBestand(f: File | undefined) {
    if (!f) return;
    try {
      nieuweTekst(await leesBestand(f));
      bestandsnaam = f.name.replace(/\.[^.]+$/, "");
    } catch (e) {
      melding = { soort: "fout", tekst: (e as Error).message };
    }
  }

  function bijSelectie() {
    const s = window.getSelection()?.toString().trim() ?? "";
    selectie = s.length > 0 && s.length <= 120 ? s : "";
  }

  async function voegSelectieToe() {
    const term: Term = { term: selectie, type: selectieType };
    extraTermen = [...extraTermen, term];
    if (selectieBewaren) {
      app.woordenlijst = (app.woordenlijst.trimEnd() ? app.woordenlijst.trimEnd() + "\n" : "") + formatWoordenlijst([term]);
      await bewaar();
    }
    selectie = "";
    window.getSelection()?.removeAllRanges();
  }

  /** Werkt de echte sessie bij (synchroon, zodat het klembord nog binnen de klik valt) en bewaart daarna. */
  function legVast(): string {
    const r = maskeerTekst(tekst, huidigeSessie(), { detecties: actief });
    app.laatstGebruikt = [...new Set(r.vervangingen.map((v) => v.placeholder.replace(/\.\d+\]$/, "]")))];
    sessieGewijzigd();
    void bewaar();
    return r.tekst;
  }

  function kopieerViaSelectie(t: string): boolean {
    const ta = document.createElement("textarea");
    ta.value = t;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }

  async function kopieer() {
    const t = legVast();
    let ok = false;
    try {
      await navigator.clipboard.writeText(t);
      ok = true;
    } catch {
      ok = kopieerViaSelectie(t);
    }
    melding = ok
      ? { soort: "goed", tekst: "Gekopieerd. Plak het in je AI-assistent; plak het antwoord daarna bij Terugzetten." }
      : { soort: "fout", tekst: "Kopiëren lukte niet. Gebruik Opslaan, of selecteer de gemaskeerde tekst en kopieer met Ctrl+C." };
  }

  async function bewaarBestand() {
    download(`${bestandsnaam}.gemaskeerd.txt`, legVast());
    melding = { soort: "goed", tekst: "Opgeslagen. De koppeling naar de echte waarden staat in de sessie." };
  }
</script>

<div class="kolommen">
  <section class="paneel" aria-labelledby="invoer-kop">
    <h2 id="invoer-kop">Je tekst</h2>
    <p class="zacht klein">Plak tekst of sleep een .txt- of .md-bestand hierheen.</p>
    <textarea
      aria-labelledby="invoer-kop"
      class:sleep
      value={tekst}
      oninput={(e) => nieuweTekst(e.currentTarget.value)}
      ondragover={(e) => { e.preventDefault(); sleep = true; }}
      ondragleave={() => (sleep = false)}
      ondrop={(e) => { e.preventDefault(); sleep = false; openBestand(e.dataTransfer?.files[0]); }}
      placeholder="Beste Jan, je kunt me bereiken op 06-12345678…"
    ></textarea>
    <div class="rij" style="margin-top:.6rem">
      <label class="bestand">
        <input type="file" accept=".txt,.md,text/plain,text/markdown" onchange={(e) => openBestand(e.currentTarget.files?.[0])} />
        <span>Bestand openen</span>
      </label>
      <button onclick={() => nieuweTekst("")} disabled={!tekst}>Leegmaken</button>
    </div>
  </section>

  <section class="paneel" aria-labelledby="markeringen-kop">
    <h2 id="markeringen-kop">Wat er gemaskeerd wordt</h2>
    <div class="nerblok klein" role="status">
      {#if ner.status === "uit"}
        <span>Namen worden herkend met namenlijsten. Grondiger, ook ongewone namen, organisaties, plaatsen en bedragen:</span>
        <button onclick={taalmodelAanzetten}>Taalmodel aanzetten</button>
        <span class="zacht">eenmalig ongeveer {MODELLEN[ner.model].mb} MB downloaden</span>
      {:else if ner.status === "laden"}
        <span>{MODELLEN[ner.model].naam} laden… {ner.voortgang}%</span>
        <progress max="100" value={ner.voortgang}></progress>
      {:else if ner.status === "klaar"}
        <span><strong>Taalmodel aan ({MODELLEN[ner.model].naam}):</strong> herkent ook ongewone namen, organisaties en plaatsen. Het draait in je browser.</span>
        <button onclick={zetNerUit}>Uitzetten</button>
      {:else}
        <span class="fout">{ner.fout}</span>
        <button onclick={taalmodelAanzetten}>Opnieuw proberen</button>
      {/if}
      {#if ner.status !== "laden"}
        <details class="modelkeuze">
          <summary>Welk taalmodel?</summary>
          {#each Object.entries(MODELLEN) as [id, m] (id)}
            <label>
              <input type="radio" name="model" checked={ner.model === id} onchange={() => kiesModel(id as keyof typeof MODELLEN)} />
              <strong>{m.naam}</strong> ({m.mb} MB). {m.uitleg}
            </label>
          {/each}
          <p class="zacht">Beide modellen en de code die ze draait komen uit <a href="https://github.com/WLojek/DocCloak.Core">DocCloak.Core</a>. Ze worden gedownload van een vaste versie en gecontroleerd met een SHA-256-vingerafdruk.</p>
        </details>
      {/if}
    </div>
    {#if !tekst}
      <p class="zacht">Hier zie je straks elke gevonden waarde gemarkeerd. Klik op een markering om hem uit of aan te zetten.</p>
    {:else}
      <div class="rij legenda" role="group" aria-label="Typen aan of uit">
        {#each perType as [t, n] (t)}
          <button class="typeknop" style:--k={TYPE_INFO[t].kleur} aria-pressed={!uitTypes.has(t)} onclick={() => wisselType(t)}>
            {TYPE_INFO[t].label} <span class="aantal">{n}</span>
          </button>
        {/each}
        {#if detecties.length === 0}<span class="zacht klein">Niets gevonden. Selecteer zelf wat weg moet.</span>{/if}
      </div>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="uitvoer gemarkeerd" onmouseup={bijSelectie} onkeyup={bijSelectie}>
        {#each stukken as s, i (i)}{#if s.d}<button
              class="mark"
              class:uit={uitgezet.has(sleutel(s.d)) || uitTypes.has(s.d.type)}
              style:--k={TYPE_INFO[s.d.type].kleur}
              title="{TYPE_INFO[s.d.type].label}, zekerheid {Math.round(s.d.zekerheid * 100)}%{s.d.reden ? ` — ${s.d.reden}` : ''}. Klik om aan/uit te zetten."
              aria-pressed={!(uitgezet.has(sleutel(s.d)) || uitTypes.has(s.d.type))}
              onclick={() => wissel(s.d!)}>{s.tekst}<span class="soort">{TYPE_INFO[s.d.type].label}{s.d.zekerheid < 0.8 ? " ?" : ""}</span></button
            >{:else}{s.tekst}{/if}{/each}
      </div>
      {#if selectie}
        <div class="selectiebalk rij" role="group" aria-label="Selectie toevoegen">
          <span>Maskeer “<strong>{selectie}</strong>” als</span>
          <select bind:value={selectieType} aria-label="Type">
            {#each HANDMATIGE_TYPEN as t (t)}<option value={t}>{TYPE_INFO[t].label}</option>{/each}
          </select>
          <label class="vinkje"><input type="checkbox" bind:checked={selectieBewaren} /> ook in woordenlijst</label>
          <button class="hoofd" onclick={voegSelectieToe}>Toevoegen</button>
          <button onclick={() => (selectie = "")}>Annuleren</button>
        </div>
      {:else}
        <p class="zacht klein" style="margin-top:.5rem">Mist er iets? Selecteer het in de tekst hierboven om het toe te voegen.</p>
      {/if}
    {/if}
  </section>
</div>

{#if tekst}
  <section class="paneel" style="margin-top:1.25rem" aria-labelledby="gemaskeerd-kop">
    <h2 id="gemaskeerd-kop">Voor de AI-assistent</h2>
    <div class="uitvoer mono-niet" aria-live="polite">{voorbeeld.tekst}</div>
    {#each voorbeeld.waarschuwingen as w, i (i)}<p class="melding">{w}</p>{/each}
    <div class="rij" style="margin-top:.75rem">
      <button class="hoofd" onclick={kopieer}>Kopieer voor de AI-assistent</button>
      <button onclick={bewaarBestand}>Opslaan als .txt</button>
      <button onclick={naarHerstellen}>Naar terugzetten →</button>
      <span class="zacht klein">{actief.length} van {detecties.length} markeringen worden gemaskeerd.</span>
    </div>
    {#if melding.tekst}<p class="melding {melding.soort}" role="status">{melding.tekst}</p>{/if}
  </section>
{:else if melding.tekst}
  <p class="melding {melding.soort}" role="status">{melding.tekst}</p>
{/if}

<style>
  textarea.sleep { border-color: var(--teal); background: #e9f4f2; }
  .bestand { position: relative; display: inline-block; margin: 0; font-weight: 600; }
  .bestand input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .bestand span { display: inline-block; border: 1.5px solid var(--blauw); border-radius: 6px; padding: 0.35em 0.9em; background: var(--vlak); }
  .bestand:focus-within span { outline: 3px solid var(--geel); outline-offset: 2px; }
  .legenda { margin-bottom: 0.7rem; gap: 0.4rem; }
  .typeknop { border-color: var(--k); color: var(--k); font-size: 0.85rem; padding: 0.15em 0.6em; }
  .typeknop[aria-pressed="false"] { opacity: 0.55; text-decoration: line-through; }
  .aantal { font-weight: 800; }
  .gemarkeerd { max-height: 26rem; border-style: solid; }
  .mark {
    font: inherit; font-weight: 600; padding: 0 0.15em; margin: 0; border: none; border-radius: 3px;
    background: color-mix(in srgb, var(--k) 16%, white); box-shadow: inset 0 -2px 0 var(--k); color: var(--blauw);
  }
  .mark .soort { font-size: 0.68em; font-weight: 800; color: var(--k); margin-left: 0.25em; vertical-align: 0.35em; font-stretch: 75%; text-transform: uppercase; }
  .mark.uit { background: transparent; box-shadow: inset 0 -1px 0 var(--lijn); text-decoration: line-through; text-decoration-color: var(--zacht); }
  .mark.uit .soort { color: var(--zacht); }
  .selectiebalk { margin-top: 0.75rem; padding: 0.6rem; border-radius: 6px; background: #fbf6e6; }
  .selectiebalk select { width: auto; }
  .vinkje { display: inline-flex; gap: 0.35em; align-items: center; font-weight: 400; margin: 0; }
  .nerblok { display: flex; flex-wrap: wrap; gap: 0.4rem 0.7rem; align-items: center; background: #f2f0ea; border-radius: 6px; padding: 0.5rem 0.7rem; margin-bottom: 0.8rem; }
  .nerblok button { font-size: 0.85rem; padding: 0.2em 0.7em; }
  .nerblok progress { width: 10rem; }
  .nerblok .fout { color: var(--roze); }
  .modelkeuze { flex-basis: 100%; }
  .modelkeuze label { display: block; margin: 0.35rem 0; }
  .modelkeuze p { margin: 0.4rem 0 0; }
</style>
