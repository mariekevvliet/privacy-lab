// Echte waarden terugzetten in een antwoord van de AI.
//
// De AI neemt placeholders meestal letterlijk over, maar soms niet: Markdown ("**[EMAIL_1]**", "\[EMAIL\_1\]"),
// kleine letters ("[email_1]"), een spatie of streepje ("[EMAIL 1]", "[EMAIL-1]"), haakjes weg ("EMAIL_1").
// Het soepel herkennen komt van DocCloak.Core (Apache-2.0): elke vorm wordt teruggebracht tot één vaste
// vorm en alleen teruggezet als die bij precies één placeholder hoort. Zonder haakjes alleen in hoofdletters,
// zodat gewone tekst als "persoon 1" of "email_1" in code blijft staan. Een fout teruggezette waarde
// verandert je tekst ongemerkt; een niet teruggezette placeholder zie je meteen.
import { buildTolerantTokenIndex, canonicalPlaceholderForm, canonicalTypePrefix } from "@doccloak/core/restore-tokens";
import { PII_TYPES, type PiiType } from "@privacy-lab/shared";
import { placeholder, type Sessie } from "./sessie.js";

export interface HerstelRapport {
  /** Aantal keer hersteld per placeholder (hoofdvorm). */
  hersteld: Record<string, number>;
  /** Placeholders die de AI veranderde maar die toch zijn hersteld. */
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
const ONZE_FAMILIES = new Set(PII_TYPES.map((t) => t.toLowerCase()));
// Kandidaten: precies goed, iets tussen haken (ook met Markdown-escapes), of kaal in hoofdletters.
const KANDIDAAT = new RegExp(
  [
    `\\[(?:${TYPES})_\\d+(?:\\.\\d+)?\\]`,
    String.raw`\\?\[[^[\]\n]+\]`,
    String.raw`(?<![\p{L}\p{N}_[<\\])[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*_\d+(?:\.\d+)?(?![\p{L}\p{N}_])`,
  ].join("|"),
  "gu",
);
const ONTSNAPT = /\\([[\]_*`])/g;

export function herstelTekst(tekst: string, sessie: Sessie, opties: HerstelOpties = {}): { tekst: string; rapport: HerstelRapport } {
  const soepel = opties.soepel ?? true;
  const rapport: HerstelRapport = { hersteld: {}, aangepast: [], onbekend: [], ontbrekend: [] };
  const gezien = new Set<string>();

  const sleutels: string[] = [];
  for (const e of sessie.entiteiten) for (let v = 1; v <= e.varianten.length; v++) sleutels.push(placeholder(e.type, e.nummer, v));
  const index = buildTolerantTokenIndex(sleutels);

  const zet = (gevonden: string, sleutel: string): string | null => {
    const m = /^\[([A-Z]+)_(\d+)(?:\.(\d+))?\]$/.exec(sleutel);
    if (!m) return null;
    const type = m[1] as PiiType;
    const nummer = Number(m[2]);
    const variant = m[3] ? Number(m[3]) : 1;
    const r = sessie.zoek(type, nummer, variant);
    if (!r) return null;
    const hoofd = placeholder(type, nummer);
    gezien.add(placeholder(type, nummer, variant));
    gezien.add(hoofd);
    rapport.hersteld[hoofd] = (rapport.hersteld[hoofd] ?? 0) + 1;
    if (gevonden !== sleutel || !r.variantBestaat) rapport.aangepast.push({ gevonden, placeholder: hoofd });
    return r.waarde;
  };

  const onbekend = (gevonden: string) => {
    if (!rapport.onbekend.includes(gevonden)) rapport.onbekend.push(gevonden);
  };

  const herstel = (stuk: string): string =>
    stuk.replace(KANDIDAAT, (gevonden) => {
      const schoon = gevonden.replace(ONTSNAPT, "$1");
      const canoniek = canonicalPlaceholderForm(schoon);
      let sleutel = canoniek ? index.byCanonical.get(canoniek) : undefined;
      // Een variant die niet bestaat ([PERSOON_1.7]): dan de hoofdvorm.
      const zonderVariant = canoniek?.match(/^([a-z]+_\d+)\.\d+$/)?.[1];
      if (!sleutel && zonderVariant) sleutel = index.byCanonical.get(zonderVariant);
      if (sleutel) {
        const w = zet(gevonden, sleutel);
        if (w !== null) return w;
      }
      const familie = canonicalTypePrefix(zonderVariant ?? canoniek ?? "");
      if (familie && ONZE_FAMILIES.has(familie)) {
        onbekend(gevonden);
        return gevonden;
      }
      // Iets tussen haken dat zelf geen placeholder is, kan er wel een bevatten: "[PERSOON_1 en PERSOON_2]".
      if (gevonden.endsWith("]") && gevonden.length > 2) {
        const open = gevonden.indexOf("[") + 1;
        return gevonden.slice(0, open) + herstel(gevonden.slice(open, -1)) + "]";
      }
      return gevonden;
    });

  const uit = soepel
    ? herstel(tekst)
    : tekst.replace(STRIKT, (gevonden) => {
        const w = sessie.zoek(...(splits(gevonden) as [PiiType, number, number]));
        if (!w) {
          onbekend(gevonden);
          return gevonden;
        }
        return zet(gevonden, gevonden) ?? gevonden;
      });

  for (const p of opties.verwacht ?? []) {
    if (!gezien.has(p) && !rapport.ontbrekend.includes(p)) rapport.ontbrekend.push(p);
  }
  return { tekst: uit, rapport };
}

function splits(p: string): [string, number, number] {
  const m = /^\[([A-Z]+)_(\d+)(?:\.(\d+))?\]$/.exec(p)!;
  return [m[1]!, Number(m[2]), m[3] ? Number(m[3]) : 1];
}
