// Optionele herkenning met een taalmodel, in de browser en in Node.
//
// De modellen en de code die ze draait komen uit DocCloak.Core (Apache-2.0, https://github.com/WLojek/DocCloak.Core).
// Een model wordt pas geladen als iemand daar expliciet om vraagt. Het komt eenmalig van Hugging Face, van een
// vaste versie, en wordt gecontroleerd met een vaste SHA-256-vingerafdruk: een gewijzigd of beschadigd bestand
// wordt geweigerd. Daarna staat het lokaal (browsercache of de map models/). Alleen het model komt binnen; de
// tekst die je controleert gaat nergens heen, het model draait op je eigen computer.
import type { BlobCache, CoreEnv, DetectedEntity } from "@doccloak/core";

export type ModelId = "bardsai" | "gliner";

export const MODELLEN: Record<ModelId, { naam: string; mb: number; uitleg: string }> = {
  bardsai: {
    naam: "BardS.ai EU PII",
    mb: 279,
    uitleg: "Kent 24 Europese talen, ook Nederlands, en herkent naast namen ook organisaties, plaatsen, adressen, nummers en bedragen. Het sterkste model in de test van DocCloak.",
  },
  gliner: {
    naam: "GLiNER PII Small",
    mb: 83,
    uitleg: "Kleiner en sneller, voor computers met weinig geheugen. Vindt minder en haalt soorten vaker door elkaar.",
  },
};

export const STANDAARD_MODEL: ModelId = "bardsai";

export interface TaalmodelOmgeving {
  /** Waar de modelbestanden bewaard worden. */
  modelCache: BlobCache;
  /** Voor de eenmalige download. Geef een fetch die weigert als downloaden niet mag. */
  fetch: typeof fetch;
  /** Map (URL) met de ONNX-runtimebestanden ort-wasm-simd-threaded.{mjs,wasm}. */
  wasmPad: string;
  voortgang?: (procent: number) => void;
}

export interface Taalmodel {
  model: ModelId;
  /** Ruwe treffers in het formaat van DocCloak.Core; geef ze aan vindPersoonsgegevens({ taalmodel }). */
  vind(tekst: string): Promise<DetectedEntity[]>;
}

export async function laadTaalmodel(model: ModelId, omgeving: TaalmodelOmgeving): Promise<Taalmodel> {
  const [{ BardsaiProvider, GlinerProvider, memoryKV }, { PreTrainedTokenizer }] = await Promise.all([
    import("@doccloak/core"),
    import("@huggingface/transformers"),
  ]);
  const env: CoreEnv = {
    kv: memoryKV(),
    modelCache: omgeving.modelCache,
    fetch: omgeving.fetch,
    wasm: { paths: omgeving.wasmPad, numThreads: 1 }, // zonder cross-origin isolation (GitHub Pages) geen threads
    buildTokenizer: (json, config) => new PreTrainedTokenizer(json as object, config as object),
  };
  const provider = model === "bardsai" ? new BardsaiProvider(env) : new GlinerProvider(env);
  provider.onProgress((binnen, totaal) => {
    if (totaal > 0) omgeving.voortgang?.((binnen / totaal) * 100);
  });
  await provider.load();
  return { model, vind: (tekst) => (tekst.trim() ? provider.detect(tekst) : Promise.resolve([])) };
}
