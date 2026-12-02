// Optionele namenherkenning met een taalmodel (NER), in de browser en in Node.
//
// Het model wordt pas geladen als iemand daar expliciet om vraagt (laadNer). Het komt eenmalig van Hugging Face
// en wordt daarna lokaal bewaard: in de browser in de cache, in Node in de map models/. Alleen het model komt
// binnen; de tekst die je controleert gaat nergens heen, het model draait op je eigen computer.
import type { Detectie, Herkenner } from "@privacy-lab/shared";
import { naarDetecties, opdelen, type Modelentiteit } from "./uitlijnen.js";

export { naarDetecties, opdelen, plaatsStukjes, type Modelentiteit } from "./uitlijnen.js";

export const NER_MODEL = "Xenova/distilbert-base-multilingual-cased-ner-hrl";
/** Ongeveer, voor de melding vooraf. */
export const NER_GROOTTE_MB = 135;

export interface NerOpties {
  /** Map waar het model staat of komt te staan (Node). */
  modelMap?: string;
  /** Mag het model gedownload worden als het er nog niet is? */
  downloadToegestaan?: boolean;
  /** Waar de ONNX-runtimebestanden (.wasm/.mjs) staan (browser). */
  wasmPad?: string;
  voortgang?: (procent: number, bestand: string) => void;
}

export interface Ner {
  vind(tekst: string): Promise<Detectie[]>;
}

type Pijplijn = ((tekst: string) => Promise<Modelentiteit[]>) & { tokenizer: { tokenize(t: string): string[] } };

export async function laadNer(opties: NerOpties = {}): Promise<Ner> {
  const tf = await import("@huggingface/transformers");
  const { env, pipeline } = tf;
  if (opties.modelMap) {
    env.cacheDir = opties.modelMap;
    env.localModelPath = opties.modelMap;
  }
  env.allowRemoteModels = opties.downloadToegestaan ?? false;
  env.allowLocalModels = !!opties.modelMap;
  const wasm = env.backends?.onnx?.wasm as { wasmPaths?: string; numThreads?: number } | undefined;
  if (opties.wasmPad && wasm) {
    wasm.wasmPaths = opties.wasmPad;
    wasm.numThreads = 1; // zonder cross-origin isolation (GitHub Pages) geen threads
  }
  const ner = (await pipeline("token-classification", NER_MODEL, {
    dtype: "q8",
    progress_callback: (p: { status?: string; progress?: number; file?: string }) => {
      if (p.status === "progress" && typeof p.progress === "number") opties.voortgang?.(p.progress, p.file ?? "");
    },
  })) as unknown as Pijplijn;

  return {
    async vind(tekst: string) {
      const uit: Detectie[] = [];
      for (const stuk of opdelen(tekst)) {
        if (!stuk.tekst.trim()) continue;
        const entiteiten = await ner(stuk.tekst);
        uit.push(...naarDetecties(stuk.tekst, ner.tokenizer.tokenize(stuk.tekst), entiteiten, stuk.start));
      }
      return uit;
    },
  };
}

/** Kant-en-klare uitkomsten van het model als (synchrone) herkenner voor detecteer(). Alleen voor precies deze tekst. */
export function nerUitkomsten(tekst: string, detecties: Detectie[]): Herkenner {
  return { naam: "ner", type: "PERSOON", vind: (t) => (t === tekst ? detecties : []) };
}
