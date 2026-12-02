// De mapping van placeholder naar echte waarde. Dit bestand is het gevoelige deel: het blijft lokaal.
//
// Eén entiteit = één genormaliseerde waarde van één type (bijv. +31612345678). Die krijgt [TELEFOON_1].
// Schrijft de tekst hetzelfde nummer anders ("0612345678"), dan wordt dat variant 2: [TELEFOON_1.2].
// Zo ziet Claude dat het om hetzelfde gaat, en geeft herstellen toch exact de oorspronkelijke tekst terug.
import { PII_TYPES, TUSSENVOEGSELS, type PiiType } from "@privacy-lab/shared";

export const SESSIE_FORMAAT = "privacy-lab/sessie";
export const SESSIE_VERSIE = 1;

export interface Entiteit {
  type: PiiType;
  nummer: number;
  genormaliseerd: string;
  /** Schrijfwijzen zoals ze in de tekst stonden; index 0 is de hoofdvorm. */
  varianten: string[];
}

export interface SessieJSON {
  formaat: typeof SESSIE_FORMAAT;
  versie: number;
  aangemaakt: string;
  entiteiten: Entiteit[];
}

export function placeholder(type: PiiType, nummer: number, variant = 1): string {
  return variant > 1 ? `[${type}_${nummer}.${variant}]` : `[${type}_${nummer}]`;
}

export class Sessie {
  private perSleutel = new Map<string, Entiteit>();
  private perPlaceholder = new Map<string, Entiteit>();
  private tellers = new Map<PiiType, number>();
  aangemaakt = new Date().toISOString();

  private static sleutel(type: PiiType, genormaliseerd: string) {
    return `${type}\u0000${genormaliseerd}`;
  }

  get aantal(): number {
    return this.perSleutel.size;
  }

  get entiteiten(): Entiteit[] {
    return [...this.perSleutel.values()];
  }

  /** Placeholder voor deze waarde; maakt een nieuwe entiteit of variant aan als dat nodig is. */
  placeholderVoor(type: PiiType, genormaliseerd: string, tekst: string): string {
    const k = Sessie.sleutel(type, genormaliseerd);
    let e = this.perSleutel.get(k) ?? (type === "PERSOON" ? this.deelVanNaam(genormaliseerd) : undefined);
    if (!e) {
      const nummer = (this.tellers.get(type) ?? 0) + 1;
      this.tellers.set(type, nummer);
      e = { type, nummer, genormaliseerd, varianten: [] };
      this.voegToe(e);
    }
    let i = e.varianten.indexOf(tekst);
    if (i === -1) {
      e.varianten.push(tekst);
      i = e.varianten.length - 1;
    }
    return placeholder(type, e.nummer, i + 1);
  }

  /**
   * "Ingrid" of "Bakker" na eerder "Ingrid Bakker": dezelfde persoon, als variant. Alleen als er precies één
   * eerdere naam is waar alle delen in voorkomen; bij twee Ingrids wordt het een nieuwe persoon.
   * Herstellen blijft exact, want elke variant onthoudt zijn eigen schrijfwijze.
   */
  private deelVanNaam(genormaliseerd: string): Entiteit | undefined {
    const delen = (s: string) => s.toLowerCase().split(/[\s-]+/).filter((d) => d && !TUSSENVOEGSELS.has(d));
    const nieuw = delen(genormaliseerd);
    if (!nieuw.length) return undefined;
    const kandidaten = this.entiteiten.filter((e) => {
      if (e.type !== "PERSOON") return false;
      const bestaand = delen(e.genormaliseerd);
      return bestaand.length > nieuw.length && nieuw.every((d) => bestaand.includes(d));
    });
    return kandidaten.length === 1 ? kandidaten[0] : undefined;
  }

  /** Echte waarde bij een placeholder in de vorm [TYPE_n] of [TYPE_n.v]. */
  zoek(type: PiiType, nummer: number, variant = 1): { waarde: string; variantBestaat: boolean } | null {
    const e = this.perPlaceholder.get(placeholder(type, nummer));
    if (!e) return null;
    const v = e.varianten[variant - 1];
    return v === undefined ? { waarde: e.varianten[0]!, variantBestaat: false } : { waarde: v, variantBestaat: true };
  }

  wis(): void {
    this.perSleutel.clear();
    this.perPlaceholder.clear();
    this.tellers.clear();
  }

  private voegToe(e: Entiteit) {
    this.perSleutel.set(Sessie.sleutel(e.type, e.genormaliseerd), e);
    this.perPlaceholder.set(placeholder(e.type, e.nummer), e);
    this.tellers.set(e.type, Math.max(this.tellers.get(e.type) ?? 0, e.nummer));
  }

  naarJSON(): SessieJSON {
    return {
      formaat: SESSIE_FORMAAT,
      versie: SESSIE_VERSIE,
      aangemaakt: this.aangemaakt,
      entiteiten: this.entiteiten.map((e) => ({ ...e, varianten: [...e.varianten] })),
    };
  }

  static vanJSON(data: unknown): Sessie {
    const d = data as Partial<SessieJSON>;
    if (!d || d.formaat !== SESSIE_FORMAAT) throw new Error("Dit is geen privacy-lab-sessie.");
    if (typeof d.versie !== "number" || d.versie > SESSIE_VERSIE) throw new Error(`Onbekende sessieversie ${String(d.versie)}.`);
    const s = new Sessie();
    if (d.aangemaakt) s.aangemaakt = d.aangemaakt;
    for (const e of d.entiteiten ?? []) {
      if (!(PII_TYPES as readonly string[]).includes(e.type) || !Number.isInteger(e.nummer) || !Array.isArray(e.varianten) || !e.varianten.length) {
        throw new Error("Sessiebestand is beschadigd.");
      }
      s.voegToe({ type: e.type, nummer: e.nummer, genormaliseerd: e.genormaliseerd, varianten: [...e.varianten] });
    }
    return s;
  }
}
