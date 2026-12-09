// Het optionele taalmodel (uit DocCloak.Core). Staat standaard uit; pas na een klik wordt het geladen.
// De keuze wordt onthouden (localStorage), zodat het de volgende keer vanzelf uit de browsercache komt.
// De modelbestanden staan in Cache Storage en worden bij elke keer laden gecontroleerd met hun SHA-256.
import type { BlobCache, DetectedEntity } from "@doccloak/core";
import { MODELLEN, STANDAARD_MODEL, type ModelId, type Taalmodel } from "@privacy-lab/ner";

export { MODELLEN };
const SLEUTEL = "privacy-lab-ner";
const MODEL_SLEUTEL = "privacy-lab-ner-model";
const CACHE = "privacy-lab-modellen";
/** Na een automatische herlaadbeurt (nieuwe versie online) het taalmodel meteen weer aanzetten. */
const OPNIEUW = "privacy-lab-ner-opnieuw";

/** Fout van de browser als de pagina een onderdeel ophaalt dat in de nieuwe versie een andere naam heeft. */
function verouderdePagina(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(m);
}

function bewaardModel(): ModelId {
  try {
    const m = localStorage.getItem(MODEL_SLEUTEL);
    if (m === "bardsai" || m === "gliner") return m;
  } catch {
    // geen opslag
  }
  // Zoals DocCloak: weinig geheugen of een telefoon, dan het kleine model.
  const geheugen = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return (typeof geheugen === "number" && geheugen <= 4) || /Mobi|Android/i.test(navigator.userAgent) ? "gliner" : STANDAARD_MODEL;
}

export const ner = $state({
  status: "uit" as "uit" | "laden" | "klaar" | "fout",
  model: bewaardModel(),
  voortgang: 0,
  fout: "",
});

let instantie: Taalmodel | null = null;

function cacheStorage(): BlobCache {
  return {
    async match(url) {
      const r = await (await caches.open(CACHE)).match(url);
      return r ? r.blob() : undefined;
    },
    async put(url, blob) {
      try {
        await (await caches.open(CACHE)).put(url, new Response(blob));
        return true;
      } catch {
        return false;
      }
    },
    async delete(url) {
      await (await caches.open(CACHE)).delete(url);
    },
  };
}

export function nerStondAan(): boolean {
  try {
    if (sessionStorage.getItem(OPNIEUW) === "1") {
      sessionStorage.removeItem(OPNIEUW);
      return true;
    }
    return localStorage.getItem(SLEUTEL) === "1";
  } catch {
    return false;
  }
}

export function kiesModel(m: ModelId) {
  if (ner.status === "laden") return;
  ner.model = m;
  try {
    localStorage.setItem(MODEL_SLEUTEL, m);
  } catch {
    // niets
  }
  if (ner.status === "klaar") {
    instantie = null;
    ner.status = "uit";
    void zetNerAan();
  }
}

export async function zetNerAan() {
  if (ner.status === "laden" || ner.status === "klaar") return;
  ner.status = "laden";
  ner.voortgang = 0;
  ner.fout = "";
  try {
    const { laadTaalmodel } = await import("@privacy-lab/ner");
    instantie = await laadTaalmodel(ner.model, {
      modelCache: cacheStorage(),
      fetch: globalThis.fetch.bind(globalThis),
      wasmPad: new URL("./ort/", location.href).href,
      voortgang: (p) => (ner.voortgang = Math.max(ner.voortgang, Math.round(p))),
    });
    ner.status = "klaar";
    try {
      sessionStorage.removeItem(OPNIEUW + "-gedaan");
      localStorage.setItem(SLEUTEL, "1");
    } catch {
      // geen opslag: dan vraagt hij het de volgende keer opnieuw
    }
  } catch (e) {
    instantie = null;
    // Er staat een nieuwere versie online dan deze pagina: één keer herladen en het opnieuw proberen.
    if (verouderdePagina(e)) {
      try {
        if (!sessionStorage.getItem(OPNIEUW + "-gedaan")) {
          sessionStorage.setItem(OPNIEUW, "1");
          sessionStorage.setItem(OPNIEUW + "-gedaan", "1");
          location.reload();
          return;
        }
      } catch {
        // geen sessionStorage: dan gewoon de melding
      }
      ner.status = "fout";
      ner.fout = "Er staat een nieuwere versie van deze pagina online. Herlaad de pagina en zet het taalmodel opnieuw aan.";
      return;
    }
    ner.status = "fout";
    const m = (e as Error).message ?? String(e);
    ner.fout = /SHA-256|integrity/i.test(m)
      ? "Het gedownloade model klopt niet met de vingerafdruk (SHA-256) en is geweigerd. Probeer het later opnieuw."
      : navigator.onLine
        ? `Het taalmodel kon niet geladen worden: ${m}`
        : "Je bent offline en het taalmodel is nog niet eerder gedownload.";
  }
}

export function zetNerUit() {
  instantie = null;
  ner.status = "uit";
  try {
    localStorage.removeItem(SLEUTEL);
  } catch {
    // niets
  }
}

export async function vindMetNer(tekst: string): Promise<DetectedEntity[]> {
  return instantie && tekst.trim() ? instantie.vind(tekst) : [];
}
