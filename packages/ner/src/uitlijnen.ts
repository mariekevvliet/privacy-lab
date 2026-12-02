// Van modeluitvoer naar markeringen in de tekst. Los van het model, zodat het zonder download te testen is.
//
// Het model werkt op stukjes woorden ("Th", "##ij", "##men"). Die zoeken we één voor één terug in de tekst,
// voegen stukjes van dezelfde naam samen, rekken op tot hele woorden, en plakken aangrenzende stukken aan elkaar
// ("Hiemstra" + "-" + "Wiersma"). Persoon wint van organisatie als ze tegen elkaar aan liggen.
import type { Detectie, PiiType } from "@privacy-lab/shared";

export interface Modelentiteit {
  entity: string; // "B-PER", "I-ORG", ...
  score: number;
  index: number; // positie in de invoer, 1 = eerste stukje (0 is het begintoken)
}

const SOORT: Record<string, PiiType> = { PER: "PERSOON", ORG: "ORGANISATIE", LOC: "PLAATS" };
/** Plaatsen ("Nederland", "Utrecht") zijn vaak geen persoonsgegeven; ze krijgen lagere zekerheid, zodat je ze makkelijk uitzet. */
const GEWICHT: Record<string, number> = { PERSOON: 1, ORGANISATIE: 0.9, PLAATS: 0.7 };

/** Begin- en eindpositie van elk stukje in de tekst, of null als het niet terug te vinden is. */
export function plaatsStukjes(tekst: string, stukjes: string[]): ([number, number] | null)[] {
  const uit: ([number, number] | null)[] = [];
  let cursor = 0;
  for (const s of stukjes) {
    const w = s.startsWith("##") ? s.slice(2) : s;
    if (!w || w === "[UNK]") {
      uit.push(null);
      continue;
    }
    const i = tekst.indexOf(w, cursor);
    // Niet verder dan een paar tekens springen: anders hoort het bij een ander woord.
    if (i === -1 || i - cursor > 20) {
      uit.push(null);
      continue;
    }
    uit.push([i, i + w.length]);
    cursor = i + w.length;
  }
  return uit;
}

const woordteken = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}'’]/u.test(c);

export function naarDetecties(tekst: string, stukjes: string[], entiteiten: Modelentiteit[], verschuiving = 0): Detectie[] {
  const plekken = plaatsStukjes(tekst, stukjes);
  interface Span { type: PiiType; start: number; eind: number; scores: number[]; laatsteIndex: number }
  const spans: Span[] = [];
  for (const e of [...entiteiten].sort((a, b) => a.index - b.index)) {
    const [prefix, label] = e.entity.split("-") as [string, string];
    const type = SOORT[label ?? ""];
    const plek = plekken[e.index - 1];
    if (!type || !plek) continue;
    const vorige = spans[spans.length - 1];
    const vervolg = vorige && vorige.type === type && e.index === vorige.laatsteIndex + 1 && (prefix === "I" || stukjes[e.index - 1]!.startsWith("##"));
    if (vervolg) {
      vorige.eind = plek[1];
      vorige.scores.push(e.score);
      vorige.laatsteIndex = e.index;
    } else {
      spans.push({ type, start: plek[0], eind: plek[1], scores: [e.score], laatsteIndex: e.index });
    }
  }

  // Oprekken tot hele woorden.
  for (const s of spans) {
    while (s.start > 0 && woordteken(tekst[s.start - 1])) s.start--;
    while (s.eind < tekst.length && woordteken(tekst[s.eind])) s.eind++;
  }

  // Aangrenzende stukken samenvoegen: alleen een spatie of koppelteken ertussen.
  const samen: Span[] = [];
  for (const s of spans) {
    const v = samen[samen.length - 1];
    if (v && s.start <= v.eind + 1 && /^[ -]?$/.test(tekst.slice(v.eind, s.start)) && (v.type === s.type || v.type === "PERSOON" || s.type === "PERSOON")) {
      v.eind = Math.max(v.eind, s.eind);
      v.scores.push(...s.scores);
      if (s.type === "PERSOON") v.type = "PERSOON";
    } else if (v && s.start < v.eind) {
      continue; // overlap door oprekken: houd de eerste
    } else {
      samen.push({ ...s, scores: [...s.scores] });
    }
  }

  return samen.map((s) => {
    const gem = s.scores.reduce((a, b) => a + b, 0) / s.scores.length;
    const stuk = tekst.slice(s.start, s.eind);
    return {
      type: s.type,
      start: s.start + verschuiving,
      eind: s.eind + verschuiving,
      tekst: stuk,
      genormaliseerd: stuk.replace(/\s+/g, " ").toLowerCase(),
      zekerheid: Math.round(gem * GEWICHT[s.type]! * 100) / 100,
      bron: "ner" as const,
      reden: "taalmodel",
    };
  });
}

/** Tekst opdelen in stukken van hooguit ~1200 tekens, op zins- of alineagrenzen (het model kan ~512 stukjes aan). */
export function opdelen(tekst: string, max = 1200): { start: number; tekst: string }[] {
  const uit: { start: number; tekst: string }[] = [];
  let begin = 0;
  while (begin < tekst.length) {
    let eind = Math.min(tekst.length, begin + max);
    if (eind < tekst.length) {
      const deel = tekst.slice(begin, eind);
      const knip = Math.max(deel.lastIndexOf("\n"), deel.lastIndexOf(". "), deel.lastIndexOf("? "), deel.lastIndexOf("! "));
      if (knip > max / 3) eind = begin + knip + 1;
    }
    uit.push({ start: begin, tekst: tekst.slice(begin, eind) });
    begin = eind;
  }
  return uit;
}
