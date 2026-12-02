// Het optionele taalmodel voor namenherkenning. Staat standaard uit; pas na een klik wordt het geladen.
// De keuze wordt onthouden (localStorage), zodat het de volgende keer vanzelf uit de browsercache komt.
import type { Detectie } from "@privacy-lab/shared";
import type { Ner } from "@privacy-lab/ner";

export const NER_MB = 135;
const SLEUTEL = "privacy-lab-ner";

export const ner = $state({
  status: "uit" as "uit" | "laden" | "klaar" | "fout",
  voortgang: 0,
  fout: "",
});

let instantie: Ner | null = null;

export function nerStondAan(): boolean {
  try {
    return localStorage.getItem(SLEUTEL) === "1";
  } catch {
    return false;
  }
}

export async function zetNerAan() {
  if (ner.status === "laden" || ner.status === "klaar") return;
  ner.status = "laden";
  ner.voortgang = 0;
  ner.fout = "";
  try {
    const { laadNer } = await import("@privacy-lab/ner");
    instantie = await laadNer({
      downloadToegestaan: true,
      wasmPad: new URL("./ort/", location.href).href,
      voortgang: (p) => (ner.voortgang = Math.max(ner.voortgang, Math.round(p))),
    });
    ner.status = "klaar";
    try {
      localStorage.setItem(SLEUTEL, "1");
    } catch {
      // geen opslag: dan vraagt hij het de volgende keer opnieuw
    }
  } catch (e) {
    instantie = null;
    ner.status = "fout";
    ner.fout = navigator.onLine
      ? `Het taalmodel kon niet geladen worden: ${(e as Error).message}`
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

export async function vindMetNer(tekst: string): Promise<Detectie[]> {
  return instantie && tekst.trim() ? instantie.vind(tekst) : [];
}
