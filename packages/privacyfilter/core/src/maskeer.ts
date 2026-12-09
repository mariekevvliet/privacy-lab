import { PII_TYPES, losOverlapOp, type Detectie, type PiiType } from "@privacy-lab/shared";
import { vindPersoonsgegevens, type VindOpties } from "./motor.js";
import type { Sessie } from "./sessie.js";

export interface Vervanging {
  type: PiiType;
  start: number;
  eind: number;
  origineel: string;
  placeholder: string;
}

export interface MaskeerResultaat {
  tekst: string;
  vervangingen: Vervanging[];
  waarschuwingen: string[];
}

export interface MaskeerOpties extends VindOpties {
  /** Gebruik deze detecties in plaats van zelf te detecteren (bijv. na aan/uit zetten in de webapp). */
  detecties?: Detectie[];
}

export const PLACEHOLDER_ACHTIG = new RegExp(`\\[(?:${PII_TYPES.join("|")})_\\d+(?:\\.\\d+)?\\]`, "g");

export function maskeerTekst(tekst: string, sessie: Sessie, opties: MaskeerOpties = {}): MaskeerResultaat {
  const waarschuwingen: string[] = [];
  const al = [...new Set(tekst.match(PLACEHOLDER_ACHTIG) ?? [])];
  if (al.length) {
    waarschuwingen.push(
      `De tekst bevat al iets dat op een placeholder lijkt (${al.join(", ")}). Bij herstellen kan dat door een echte waarde vervangen worden.`,
    );
  }

  const detecties = losOverlapOp(opties.detecties ?? vindPersoonsgegevens(tekst, opties));
  const vervangingen: Vervanging[] = [];
  let uit = "";
  let positie = 0;
  for (const d of detecties) {
    if (d.start < positie || tekst.slice(d.start, d.eind) !== d.tekst) {
      waarschuwingen.push(`Detectie "${d.type}" op ${d.start} past niet bij de tekst en is overgeslagen.`);
      continue;
    }
    const ph = sessie.placeholderVoor(d.type, d.genormaliseerd || d.tekst, d.tekst);
    uit += tekst.slice(positie, d.start) + ph;
    positie = d.eind;
    vervangingen.push({ type: d.type, start: d.start, eind: d.eind, origineel: d.tekst, placeholder: ph });
  }
  uit += tekst.slice(positie);
  return { tekst: uit, vervangingen, waarschuwingen };
}
