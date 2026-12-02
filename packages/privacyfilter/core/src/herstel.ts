// Echte waarden terugzetten in een antwoord van Claude.
//
// Claude neemt placeholders meestal letterlijk over, maar soms niet: Markdown-escapes (\[EMAIL\_1\]),
// kleine letters, haakjes weg, een spatie in plaats van een underscore. In de soepele stand
// worden die ook hersteld en gemeld. Gewone tekst als "persoon 1" (geen underscore, geen haakjes) blijft staan.
import { PII_TYPES, type PiiType } from "@privacy-lab/shared";
import { placeholder, type Sessie } from "./sessie.js";

export interface HerstelRapport {
  /** Aantal keer hersteld per placeholder (hoofdvorm). */
  hersteld: Record<string, number>;
  /** Placeholders die Claude veranderde maar die toch zijn hersteld. */
  aangepast: { gevonden: string; placeholder: string }[];
  /** Placeholder-vormen die niet in de sessie staan: blijven ongewijzigd staan. */
  onbekend: string[];
  /** Placeholders uit `verwacht` die niet in de tekst voorkwamen. */
  ontbrekend: string[];
}

export interface HerstelOpties {
  /** Ook veranderde placeholders herstellen (standaard aan). */
  soepel?: boolean;
  /** Placeholders die je terug verwacht, bijv. alle uit de laatste maskering. */
  verwacht?: string[];
}

const TYPES = PII_TYPES.join("|");
const STRIKT = new RegExp(`\\[(${TYPES})_(\\d+)(?:\\.(\\d+))?\\]`, "g");
// Optionele (ge-escapete) haakjes en spaties, TYPE in elke letterkast, _ (ook \_) of spatie, nummer, optioneel .variant.
const SOEPEL = new RegExp(
  `(\\\\?\\[\\s*)?(?<![\\p{L}\\p{N}_])(${TYPES})(\\\\?_| )(\\d+)(?:\\.(\\d+))?(?![\\p{L}\\p{N}_])(\\s*\\\\?\\])?`,
  "giu",
);

export function herstelTekst(tekst: string, sessie: Sessie, opties: HerstelOpties = {}): { tekst: string; rapport: HerstelRapport } {
  const soepel = opties.soepel ?? true;
  const rapport: HerstelRapport = { hersteld: {}, aangepast: [], onbekend: [], ontbrekend: [] };
  const gezien = new Set<string>();

  const vervang = (gevonden: string, typeRuw: string, nummerRuw: string, variantRuw: string | undefined, strikt: boolean): string => {
    const type = typeRuw.toUpperCase() as PiiType;
    const nummer = Number(nummerRuw);
    const variant = variantRuw ? Number(variantRuw) : 1;
    const hoofd = placeholder(type, nummer);
    const r = sessie.zoek(type, nummer, variant);
    if (!r) {
      if (!rapport.onbekend.includes(gevonden)) rapport.onbekend.push(gevonden);
      return gevonden;
    }
    gezien.add(placeholder(type, nummer, variant));
    gezien.add(hoofd);
    rapport.hersteld[hoofd] = (rapport.hersteld[hoofd] ?? 0) + 1;
    if (!strikt || !r.variantBestaat) rapport.aangepast.push({ gevonden, placeholder: hoofd });
    return r.waarde;
  };

  let uit: string;
  if (soepel) {
    uit = tekst.replace(SOEPEL, (gevonden, open: string | undefined, t: string, sep: string, n: string, v: string | undefined, dicht: string | undefined) => {
      // Zonder underscore alleen als er haakjes omheen staan: "[EMAIL 1]" wel, "Email 1" niet.
      if (sep === " " && !(open && dicht)) return gevonden;
      const strikt = open === "[" && dicht === "]" && sep === "_" && t === t.toUpperCase();
      return vervang(gevonden, t, n, v, strikt);
    });
  } else {
    uit = tekst.replace(STRIKT, (gevonden, t: string, n: string, v: string | undefined) => vervang(gevonden, t, n, v, true));
  }

  for (const p of opties.verwacht ?? []) {
    if (!gezien.has(p) && !rapport.ontbrekend.includes(p)) rapport.ontbrekend.push(p);
  }
  return { tekst: uit, rapport };
}
