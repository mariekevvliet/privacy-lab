// Stap 1 van de dummydatabouwer: een profiel van een echte databron, zonder echte records.
//
// Regels die het profiel deelbaar houden:
//  - Kolommen met persoonsgegevens (via de gedeelde herkenners): geen waarden, alleen vorm en verdeling.
//  - Vrije tekst: alleen lengtes.
//  - Categorieën die minder dan k keer voorkomen worden samengevoegd tot "Overig".
//  - Patronen (AA-999-A) alleen als ze minstens k keer voorkomen.
//  - Datums van persoonsgegevens (geboortedatum) afgerond op de maand.
//  - Kleine cellen in kruistabellen worden onderdrukt.
//  - Uitschieters gaan er niet letterlijk in: de kleinste en grootste waarde zijn die van de k-de rij van onder
//    en van boven. Het hoogste salaris of de oudste klant is anders precies één persoon.
//  - Persoonsgegevens in kolommen worden herkend met dezelfde motor als de privacyfilter (DocCloak.Core plus de
//    Nederlandse herkenners).
import { vindPersoonsgegevens } from "@privacy-lab/privacyfilter-core";
import { kolomVoorstel, normaliseerKop, type Bron, type Celwaarde, type Kolom, type PiiType, type Tabel } from "@privacy-lab/shared";
import { gemiddeldeEnSd, kwantiel, kwantielen, normalScoreCorrelatie } from "./statistiek.js";

export const PROFIEL_FORMAAT = "dummydatabouwer/profiel";

export type Soort = "leeg" | "geheel" | "decimaal" | "datum" | "boolean" | "categorie" | "tekst" | "identifier";

export interface Frequentie {
  waarde: string;
  aantal: number;
}

export interface KolomProfiel {
  naam: string;
  soort: Soort;
  /** Aandeel lege cellen (0..1). */
  ontbrekend: number;
  /** Aantal gevulde cellen. */
  aantal: number;
  /** Aandeel verschillende waarden onder de gevulde cellen. */
  uniek: number;
  persoonsgegeven?: PiiType;
  vrijeTekst?: boolean;
  /** Waarom deze kolom deze soort kreeg, in gewone woorden. */
  soortReden?: string;
  verborgen?: boolean;
  formule?: string;
  numFmt?: string;
  reden?: string;
  numeriek?: {
    min: number;
    max: number;
    gemiddelde: number;
    sd: number;
    decimalen: number;
    kwantielen: number[];
    histogram: { grenzen: number[]; aantallen: number[] };
  };
  datum?: { min: string; max: string; kwantielen: string[]; perMaand: number[]; perWeekdag: number[]; metTijd: boolean };
  boolean?: { aandeelWaar: number; waar: string; onwaar: string };
  categorieen?: Frequentie[];
  tekst?: { lengte: { min: number; max: number; kwantielen: number[] }; patronen: Frequentie[] };
  identifier?: { prefix?: string; cijfers?: number; start?: number; eind?: number; patronen: Frequentie[] };
}

export interface Kruistabel {
  a: string;
  b: string;
  cramersV: number;
  rijen: string[];
  kolommen: string[];
  /** null = onderdrukt (minder dan k). */
  aantallen: (number | null)[][];
}

export interface TabelProfiel {
  naam: string;
  rijen: number;
  verborgen?: boolean;
  kolommen: KolomProfiel[];
  correlaties?: { kolommen: string[]; matrix: number[][] };
  kruistabellen?: Kruistabel[];
}

export interface Sleutel {
  van: { tabel: string; kolom: string };
  naar: { tabel: string; kolom: string };
  dekking: number;
  perOuder: { gemiddeld: number; max: number; aandeelZonder: number; kwantielen: number[] };
}

export interface Profiel {
  formaat: typeof PROFIEL_FORMAAT;
  versie: 1;
  gemaakt: string;
  bron: { bestand: string; soort: Bron["soort"] };
  k: number;
  tabellen: TabelProfiel[];
  sleutels: Sleutel[];
  waarschuwingen: string[];
}

export interface ProfielOpties {
  /** Minimale groepsgrootte: zeldzamere waarden worden samengevoegd of onderdrukt. Standaard 5. */
  k?: number;
  /** Tabellen hernoemen, bijv. als er een naam in een tabbladnaam staat. */
  hernoem?: Record<string, string>;
  /**
   * Verbanden tussen kolommen meten (correlaties tussen getallen, kruistabellen tussen categorieën), zodat de
   * generator ze kan nabootsen. Standaard uit: voor dashboards en tools is het niet nodig, en zonder komt er
   * minder van je echte data in het profiel. Koppelingen tussen tabbladen en formules worden altijd gemeten.
   */
  samenhang?: boolean;
}

const DAG = 86_400_000;
const isoDag = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const isoMaand = (ms: number) => isoDag(ms).slice(0, 8) + "01";
const BOOLEAANS: Record<string, boolean> = { ja: true, nee: false, true: true, false: false, yes: true, no: false, waar: true, onwaar: false, j: true, n: false, y: true };

/** Vorm van een waarde zonder inhoud: letters → A/a, cijfers → 9, de rest blijft. */
export function patroon(s: string): string {
  return s.replace(/\p{Lu}/gu, "A").replace(/\p{Ll}/gu, "a").replace(/\p{N}/gu, "9");
}

function telFrequenties(waarden: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const w of waarden) m.set(w, (m.get(w) ?? 0) + 1);
  return m;
}

/** Zeldzame waarden (< k) samenvoegen tot "Overig". Gesorteerd van vaak naar zelden. */
export function voegZeldzaamSamen(freq: Map<string, number>, k: number): Frequentie[] {
  const uit: Frequentie[] = [];
  let overig = 0;
  for (const [waarde, aantal] of freq) {
    if (aantal < k || waarde === "Overig") overig += aantal;
    else uit.push({ waarde, aantal });
  }
  uit.sort((a, b) => b.aantal - a.aantal);
  if (overig) uit.push({ waarde: "Overig", aantal: overig });
  return uit;
}

function topPatronen(waarden: string[], k: number): Frequentie[] {
  const freq = telFrequenties(waarden.filter((w) => w.length <= 40).map(patroon));
  return [...freq]
    .filter(([, n]) => n >= k)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([waarde, aantal]) => ({ waarde, aantal }));
}

function decimalen(x: number): number {
  if (Number.isInteger(x)) return 0;
  const s = String(x);
  const e = s.indexOf("e-");
  if (e >= 0) return Number(s.slice(e + 2));
  return Math.min(s.length - s.indexOf(".") - 1, 10);
}

function histogram(gesorteerd: number[], bakken = 10): { grenzen: number[]; aantallen: number[] } {
  const min = gesorteerd[0]!;
  const max = gesorteerd[gesorteerd.length - 1]!;
  if (min === max) return { grenzen: [min, max], aantallen: [gesorteerd.length] };
  const b = Math.min(bakken, Math.max(1, Math.ceil(Math.sqrt(gesorteerd.length))));
  const breedte = (max - min) / b;
  const grenzen = Array.from({ length: b + 1 }, (_, i) => min + i * breedte);
  const aantallen = new Array<number>(b).fill(0);
  for (const x of gesorteerd) aantallen[Math.min(b - 1, Math.floor((x - min) / breedte))]!++;
  return { grenzen, aantallen };
}

/**
 * Gesorteerde waarden met de uitschieters afgetopt: alles onder de k-de kleinste wordt die waarde, alles boven de
 * k-de grootste ook. Zo staat er geen waarde in het profiel die maar bij één of twee rijen hoort.
 */
export function zonderUitschieters(gesorteerd: number[], k: number): number[] {
  const n = gesorteerd.length;
  if (n === 0 || k <= 1) return gesorteerd;
  const lo = gesorteerd[Math.min(k - 1, Math.floor((n - 1) / 2))]!;
  const hi = gesorteerd[Math.max(n - k, Math.ceil((n - 1) / 2))]!;
  return gesorteerd.map((x) => Math.min(hi, Math.max(lo, x)));
}

/**
 * De 21 kwantielen, met dezelfde aftopping. De kwantielen die buiten de grenzen vallen worden niet op de grens
 * gezet (dan zouden veel nepwaarden precies die ene echte waarde krijgen), maar gelijkmatig verdeeld tussen de
 * grens en het eerste kwantiel erbinnen.
 */
export function kwantielenZonderUitschieters(gesorteerd: number[], k: number): number[] {
  const q = kwantielen(gesorteerd);
  const a = zonderUitschieters(gesorteerd, k);
  if (!a.length) return q;
  const lo = a[0]!;
  const hi = a[a.length - 1]!;
  const laatste = q.length - 1;
  const i0 = q.findIndex((x) => x >= lo);
  for (let j = 0; j < i0; j++) q[j] = lo + ((Math.min(q[i0]!, hi) - lo) * j) / i0;
  let i1 = laatste;
  while (i1 > 0 && q[i1]! > hi) i1--;
  for (let j = i1 + 1; j <= laatste; j++) q[j] = hi - ((hi - Math.max(q[i1]!, lo)) * (laatste - j)) / (laatste - i1);
  return q.map((x) => Math.min(hi, Math.max(lo, x)));
}

const ID_KOP = /\b(id|nr|nummer|number|code|no|key|sleutel)\b|(id|nummer|nr)$/;

function profileerKolom(kolom: Kolom, k: number): KolomProfiel {
  const gevuld = kolom.waarden.filter((w): w is Exclude<Celwaarde, null> => w !== null && !(typeof w === "string" && w.trim() === ""));
  const n = kolom.waarden.length;
  const p: KolomProfiel = {
    naam: kolom.naam,
    soort: "leeg",
    ontbrekend: n ? 1 - gevuld.length / n : 0,
    aantal: gevuld.length,
    uniek: 0,
  };
  if (kolom.verborgen) p.verborgen = true;
  if (kolom.formule) p.formule = kolom.formule;
  if (kolom.numFmt) p.numFmt = kolom.numFmt;
  if (!gevuld.length) return p;

  const sleutels = gevuld.map((w) => (w instanceof Date ? String(w.getTime()) : String(w)));
  const verschillend = new Set(sleutels).size;
  p.uniek = verschillend / gevuld.length;

  // Bedragen zijn hier geen persoonsgegeven: die wil je juist in je dashboard terugzien.
  const voorstel = kolomVoorstel(kolom.naam, gevuld, { detecteer: (t) => vindPersoonsgegevens(t), negeer: ["BEDRAG"] });
  if (voorstel.actie === "maskeer-kolom" && voorstel.type) p.persoonsgegeven = voorstel.type;
  else if (voorstel.actie === "scan") p.vrijeTekst = true;
  p.reden = voorstel.reden;
  const pii = p.persoonsgegeven !== undefined;

  // ---------- getallen ----------
  if (gevuld.every((w) => typeof w === "number")) {
    const xs = (gevuld as number[]).slice().sort((a, b) => a - b);
    const geheel = xs.every(Number.isInteger);
    const kop = normaliseerKop(kolom.naam);
    const oplopend = xs.every((x, i) => i === 0 || x - xs[i - 1]! === 1);
    if (geheel && p.uniek === 1 && gevuld.length >= 10 && (ID_KOP.test(kop) || oplopend) && !kolom.formule) {
      p.soort = "identifier";
      p.soortReden = "alle waarden zijn verschillende hele getallen (oplopend, of de kolomkop zegt 'nummer' of 'id')";
      p.identifier = { start: xs[0], eind: xs[xs.length - 1], patronen: [] };
      return p;
    }
    p.soort = geheel ? "geheel" : "decimaal";
    p.soortReden = geheel ? "alle gevulde cellen zijn hele getallen" : "alle gevulde cellen zijn getallen, sommige met decimalen";
    if (pii) return p; // bijv. BSN of KvK als getal: alleen vorm, geen verdeling
    const { gemiddelde, sd } = gemiddeldeEnSd(xs);
    const ys = zonderUitschieters(xs, k);
    p.numeriek = {
      min: ys[0]!,
      max: ys[ys.length - 1]!,
      gemiddelde,
      sd,
      decimalen: Math.max(...xs.slice(0, 2000).map(decimalen)),
      kwantielen: kwantielenZonderUitschieters(xs, k),
      histogram: histogram(ys),
    };
    if (geheel && verschillend <= 12) p.categorieen = voegZeldzaamSamen(telFrequenties(sleutels), k);
    return p;
  }

  // ---------- datums ----------
  if (gevuld.every((w) => w instanceof Date)) {
    p.soort = "datum";
    p.soortReden = pii ? "alle gevulde cellen zijn datums; als persoonsgegeven afgerond op de maand" : "alle gevulde cellen zijn datums";
    const ms = (gevuld as Date[]).map((d) => d.getTime()).sort((a, b) => a - b);
    const rond = pii ? isoMaand : isoDag;
    const perMaand = new Array<number>(12).fill(0);
    const perWeekdag = new Array<number>(7).fill(0);
    let metTijd = false;
    for (const t of ms) {
      const d = new Date(t);
      perMaand[d.getUTCMonth()]!++;
      perWeekdag[(d.getUTCDay() + 6) % 7]!++; // maandag = 0
      if (t % DAG !== 0) metTijd = true;
    }
    const ks = zonderUitschieters(ms, k);
    p.datum = { min: rond(ks[0]!), max: rond(ks[ks.length - 1]!), kwantielen: kwantielenZonderUitschieters(ms, k).map((x) => rond(x)), perMaand, perWeekdag, metTijd };
    return p;
  }

  // ---------- booleans ----------
  const alsBool = gevuld.map((w) => (typeof w === "boolean" ? w : BOOLEAANS[String(w).trim().toLowerCase()]));
  if (verschillend <= 2 && alsBool.every((b) => b !== undefined)) {
    p.soort = "boolean";
    p.soortReden = "maar twee verschillende waarden, zoals ja/nee of true/false";
    const waar = gevuld.find((_, i) => alsBool[i] === true);
    const onwaar = gevuld.find((_, i) => alsBool[i] === false);
    p.boolean = {
      aandeelWaar: alsBool.filter(Boolean).length / gevuld.length,
      waar: waar === undefined ? "true" : String(waar),
      onwaar: onwaar === undefined ? "false" : String(onwaar),
    };
    return p;
  }

  // ---------- tekst ----------
  const teksten = gevuld.map((w) => (w instanceof Date ? w.toISOString() : String(w)));
  const lengtes = teksten.map((t) => t.length).sort((a, b) => a - b);
  const gemLengte = lengtes.reduce((a, b) => a + b, 0) / lengtes.length;
  const lengte = { min: lengtes[0]!, max: lengtes[lengtes.length - 1]!, kwantielen: [0, 0.25, 0.5, 0.75, 1].map((q) => kwantiel(lengtes, q)) };

  if (p.vrijeTekst) {
    p.soort = "tekst";
    p.soortReden = "vrije tekst: alleen de lengte wordt bewaard";
    p.tekst = { lengte, patronen: [] };
    return p;
  }

  const patronen = topPatronen(teksten, k);
  const idVorm = teksten.map((t) => /^(\D*?)(\d+)$/.exec(t));
  const prefixen = new Set(idVorm.map((m) => (m ? `${m[1]}|${m[2]!.length}` : null)));
  if (p.uniek >= 0.98 && gevuld.length >= 10 && gemLengte <= 40 && (!pii || p.persoonsgegeven === "ID") && prefixen.size === 1 && !prefixen.has(null)) {
    const m0 = idVorm[0]!;
    const getallen = idVorm.map((m) => Number(m![2]));
    p.soort = "identifier";
    p.soortReden = `${Math.round(p.uniek * 100)}% van de waarden is verschillend en ze hebben allemaal de vorm ${m0[1]} + ${m0[2]!.length} cijfers`;
    p.identifier = { prefix: m0[1], cijfers: m0[2]!.length, start: Math.min(...getallen), eind: Math.max(...getallen), patronen };
    return p;
  }
  if (p.uniek >= 0.98 && gevuld.length >= 10 && gemLengte <= 40 && (!pii || p.persoonsgegeven === "ID") && patronen.length && patronen[0]!.aantal / gevuld.length > 0.9) {
    p.soort = "identifier";
    p.soortReden = `${Math.round(p.uniek * 100)}% van de waarden is verschillend en bijna alle hebben dezelfde vorm`;
    p.identifier = { patronen };
    return p;
  }

  if (!pii && verschillend <= 50 && verschillend <= 0.5 * gevuld.length && gemLengte <= 40) {
    p.soort = "categorie";
    p.soortReden = `${verschillend} verschillende waarden in ${gevuld.length} gevulde cellen`;
    p.categorieen = voegZeldzaamSamen(telFrequenties(teksten), k);
    return p;
  }

  p.soort = "tekst";
  if (!pii && gemLengte > 30) p.vrijeTekst = true;
  p.soortReden = pii
    ? "persoonsgegeven: alleen vorm en lengte worden bewaard, nooit de waarden"
    : p.vrijeTekst
      ? "lange, steeds andere tekst: alleen de lengte wordt bewaard"
      : `${verschillend} verschillende waarden: te veel voor een categorie, dus alleen vorm en lengte`;
  p.tekst = { lengte, patronen: p.vrijeTekst ? [] : patronen };
  return p;
}

function correlaties(tabel: Tabel, profielen: KolomProfiel[]): TabelProfiel["correlaties"] {
  const kandidaten = tabel.kolommen
    .map((kol, i) => ({ kol, p: profielen[i]! }))
    .filter(({ p }) => (p.soort === "geheel" || p.soort === "decimaal" || p.soort === "datum") && !p.persoonsgegeven && !p.formule && p.aantal >= 10);
  if (kandidaten.length < 2) return undefined;
  const alsGetal = (w: Celwaarde) => (w instanceof Date ? w.getTime() : typeof w === "number" ? w : null);
  const matrix = kandidaten.map(() => new Array<number>(kandidaten.length).fill(0));
  for (let i = 0; i < kandidaten.length; i++) {
    matrix[i]![i] = 1;
    for (let j = i + 1; j < kandidaten.length; j++) {
      const x: number[] = [];
      const y: number[] = [];
      const a = kandidaten[i]!.kol.waarden;
      const b = kandidaten[j]!.kol.waarden;
      for (let r = 0; r < a.length; r++) {
        const va = alsGetal(a[r]!);
        const vb = alsGetal(b[r]!);
        if (va !== null && vb !== null) {
          x.push(va);
          y.push(vb);
        }
      }
      const c = x.length >= 10 ? normalScoreCorrelatie(x, y) : 0;
      matrix[i]![j] = matrix[j]![i] = Math.round(c * 10_000) / 10_000;
    }
  }
  return { kolommen: kandidaten.map((c) => c.kol.naam), matrix };
}

function kruistabellen(tabel: Tabel, profielen: KolomProfiel[], k: number): Kruistabel[] {
  const cats = tabel.kolommen
    .map((kol, i) => ({ kol, p: profielen[i]! }))
    .filter(({ p }) => p.soort === "categorie" && !p.persoonsgegeven && p.categorieen && p.categorieen.length >= 2 && p.categorieen.length <= 20);
  const uit: Kruistabel[] = [];
  const label = (p: KolomProfiel, w: Celwaarde) => {
    if (w === null) return null;
    const s = String(w);
    return p.categorieen!.some((c) => c.waarde === s) ? s : "Overig";
  };
  for (let i = 0; i < cats.length; i++) {
    for (let j = i + 1; j < cats.length; j++) {
      const A = cats[i]!, B = cats[j]!;
      const rijen = A.p.categorieen!.map((c) => c.waarde);
      const kolommen = B.p.categorieen!.map((c) => c.waarde);
      const tel = rijen.map(() => new Array<number>(kolommen.length).fill(0));
      let n = 0;
      for (let r = 0; r < A.kol.waarden.length; r++) {
        const a = label(A.p, A.kol.waarden[r]!);
        const b = label(B.p, B.kol.waarden[r]!);
        if (a === null || b === null) continue;
        tel[rijen.indexOf(a)]![kolommen.indexOf(b)]!++;
        n++;
      }
      if (n < 2 * k) continue;
      const rijTot = tel.map((r) => r.reduce((x, y) => x + y, 0));
      const kolTot = kolommen.map((_, c) => tel.reduce((x, r) => x + r[c]!, 0));
      let chi = 0;
      for (let r = 0; r < rijen.length; r++)
        for (let c = 0; c < kolommen.length; c++) {
          const e = (rijTot[r]! * kolTot[c]!) / n;
          if (e > 0) chi += (tel[r]![c]! - e) ** 2 / e;
        }
      const v = Math.sqrt(chi / (n * Math.max(1, Math.min(rijen.length, kolommen.length) - 1)));
      if (v < 0.1) continue;
      uit.push({
        a: A.kol.naam,
        b: B.kol.naam,
        cramersV: Math.round(v * 1000) / 1000,
        rijen,
        kolommen,
        aantallen: tel.map((r) => r.map((x) => (x > 0 && x < k ? null : x))),
      });
    }
  }
  return uit;
}

function zoekSleutels(bron: Bron, profielen: KolomProfiel[][], namen: string[], k: number): Sleutel[] {
  const sleutels: Sleutel[] = [];
  const tekst = (w: Celwaarde) => (w === null ? null : w instanceof Date ? String(w.getTime()) : String(w));
  bron.tabellen.forEach((ouderTabel, ti) => {
    ouderTabel.kolommen.forEach((ouderKol, ki) => {
      if (profielen[ti]![ki]!.soort !== "identifier") return;
      const ouders = new Set(ouderKol.waarden.map(tekst).filter((x): x is string => x !== null));
      bron.tabellen.forEach((kindTabel, tj) => {
        if (tj === ti) return;
        kindTabel.kolommen.forEach((kindKol) => {
          const kind = kindKol.waarden.map(tekst).filter((x): x is string => x !== null);
          if (kind.length < 3) return;
          const raak = kind.filter((x) => ouders.has(x)).length;
          const dekking = raak / kind.length;
          if (dekking < 0.98) return;
          const perOuder = new Map<string, number>([...ouders].map((o) => [o, 0]));
          for (const x of kind) if (perOuder.has(x)) perOuder.set(x, perOuder.get(x)! + 1);
          const echt = [...perOuder.values()].sort((a, b) => a - b);
          const aantallen = zonderUitschieters(echt, k);
          sleutels.push({
            van: { tabel: namen[tj]!, kolom: kindKol.naam },
            naar: { tabel: namen[ti]!, kolom: ouderKol.naam },
            dekking: Math.round(dekking * 1000) / 1000,
            perOuder: {
              gemiddeld: echt.reduce((a, b) => a + b, 0) / echt.length,
              max: aantallen[aantallen.length - 1]!,
              aandeelZonder: aantallen.filter((a) => a === 0).length / aantallen.length,
              kwantielen: [0, 0.25, 0.5, 0.75, 1].map((q) => kwantiel(aantallen, q)),
            },
          });
        });
      });
    });
  });
  return sleutels;
}

export function profileer(bron: Bron, opties: ProfielOpties = {}): Profiel {
  const k = opties.k ?? 5;
  const namen = bron.tabellen.map((t) => opties.hernoem?.[t.naam] ?? t.naam);
  const profielen = bron.tabellen.map((t) => t.kolommen.map((kol) => profileerKolom(kol, k)));
  const tabellen: TabelProfiel[] = bron.tabellen.map((t, i) => {
    const tp: TabelProfiel = { naam: namen[i]!, rijen: t.rijen, kolommen: profielen[i]! };
    if (t.verborgen) tp.verborgen = true;
    const c = opties.samenhang ? correlaties(t, profielen[i]!) : undefined;
    if (c) tp.correlaties = c;
    const kt = opties.samenhang ? kruistabellen(t, profielen[i]!, k) : [];
    if (kt.length) tp.kruistabellen = kt;
    return tp;
  });
  const waarschuwingen = [
    "Tabel- en kolomnamen gaan letterlijk mee in het profiel. Staat er een naam of klantcode in, hernoem de tabel dan of pas de kolomnaam aan voordat je het profiel deelt.",
  ];
  const verborgen = tabellen.flatMap((t) => [
    ...(t.verborgen ? [`tabel ${t.naam}`] : []),
    ...t.kolommen.filter((c) => c.verborgen).map((c) => `${t.naam}.${c.naam}`),
  ]);
  if (verborgen.length) waarschuwingen.push(`Verborgen in de bron (wel geprofileerd): ${verborgen.join(", ")}.`);
  return {
    formaat: PROFIEL_FORMAAT,
    versie: 1,
    gemaakt: new Date().toISOString(),
    bron: { bestand: bron.bestand.replace(/^.*[\\/]/, ""), soort: bron.soort },
    k,
    tabellen,
    sleutels: zoekSleutels(bron, profielen, namen, k),
    waarschuwingen,
  };
}
