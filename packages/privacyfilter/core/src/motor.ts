// Herkennen met DocCloak.Core als motor (Apache-2.0, https://github.com/WLojek/DocCloak.Core).
//
// Drie bronnen gaan samen de pijplijn van DocCloak.Core in:
//   1. onze eigen Nederlandse herkenners en de woordenlijst (packages/shared),
//   2. de regels van DocCloak.Core voor Nederland plus de universele regels (creditcards, bedragen,
//      API-sleutels, wachtwoorden, nummers met een label),
//   3. als het aanstaat: de treffers van het taalmodel.
// DocCloak.Core lost daarna de overlap op (en maskeert wat er van de verliezer overblijft), haalt
// onzin uit de modeltreffers, en zoekt elke gevonden naam of waarde in de hele tekst opnieuw op.
import { detectEntities, detectWithRegex, type DetectedEntity, type EntityType } from "@doccloak/core";
import { TUSSENVOEGSELS, alleTreffers, type Detectie, type DetectieOpties, type PiiType } from "@privacy-lab/shared";

export interface VindOpties extends DetectieOpties {
  /** Ruwe treffers van het taalmodel (DocCloak-formaat), voor precies deze tekst. */
  taalmodel?: DetectedEntity[];
  /** Regels van DocCloak.Core meenemen (standaard aan). */
  doccloakRegels?: boolean;
}

const NAAR_DOCCLOAK: Record<PiiType, EntityType> = {
  PERSOON: "PERSON",
  ORGANISATIE: "COMPANY",
  ADRES: "ADDRESS",
  PLAATS: "ADDRESS",
  POSTCODE: "ADDRESS",
  EMAIL: "EMAIL",
  TELEFOON: "PHONE",
  BSN: "SSN",
  IBAN: "IBAN",
  CREDITCARD: "CREDIT_CARD",
  BEDRAG: "CURRENCY",
  DATUM: "DATE",
  IP: "IP_ADDRESS",
  GEHEIM: "SECRET",
  KVK: "OTHER",
  KENTEKEN: "OTHER",
  URL: "OTHER",
  ID: "OTHER",
  OVERIG: "OTHER",
  TERM: "OTHER",
};

/** Labels van het BardS.ai-model die DocCloak als OTHER doorgeeft, en wat ze bij ons zijn. */
const MODEL_OVERIG: Record<string, PiiType> = {
  FINANCIAL_AMOUNT: "BEDRAG",
  VEHICLE_IDENTIFIER: "KENTEKEN",
  DOCUMENT_REFERENCE: "ID",
  DOCUMENT_IDENTIFIER: "ID",
  DEVICE_IDENTIFIER: "ID",
  ORGANIZATION_IDENTIFIER: "ID",
  IDENTIFYING_LINK: "URL",
  AUTH_SECRET: "GEHEIM",
};

/** Ons type voor een treffer van DocCloak (regel of taalmodel). */
export function onsType(e: Pick<DetectedEntity, "type" | "detector">): PiiType {
  const [bron = "", , regel = ""] = e.detector.split(":");
  const label = e.detector.slice(e.detector.indexOf(":") + 1);
  if (e.type === "OTHER" && MODEL_OVERIG[label]) return MODEL_OVERIG[label]!;
  switch (e.type) {
    case "PERSON":
      return "PERSOON";
    case "COMPANY":
      return label === "ORGANIZATION_IDENTIFIER" ? "ID" : "ORGANISATIE";
    case "EMAIL":
      return "EMAIL";
    case "PHONE":
      return "TELEFOON";
    case "IBAN":
      return "IBAN";
    case "CREDIT_CARD":
      return "CREDITCARD";
    case "CURRENCY":
      return "BEDRAG";
    case "DATE":
      return "DATUM";
    case "IP_ADDRESS":
      return "IP";
    case "SECRET":
    case "API_KEY":
      return "GEHEIM";
    case "SSN":
      return bron === "regex" && regel === "bsn" ? "BSN" : "ID";
    case "ADDRESS":
      if (bron === "regex") return /postal$/.test(e.detector) ? "POSTCODE" : "ADRES";
      return label === "LOCATION" || label === "city" ? "PLAATS" : "ADRES";
    default:
      return bron === "regex" ? "ID" : "OVERIG";
  }
}

/**
 * Nederlandse achternamen die ook gewone woorden zijn. Is "Bakker" ergens als naam gevonden, dan wordt
 * "de bakker" in kleine letters niet ook gemaskeerd. Met een hoofdletter wel. (DocCloak.Core doet hetzelfde
 * voor Engelse, Poolse en Duitse namen.)
 */
const GEWONE_WOORDEN = new Set([
  "bakker", "visser", "boer", "smit", "smid", "mulder", "molenaar", "koster", "dekker", "kuiper", "schilder",
  "timmerman", "schipper", "koning", "prins", "graaf", "jong", "groot", "klein", "wit", "zwart", "roos", "hoek",
  "berg", "vos", "meer", "bos", "beek", "brink", "dijk", "veen", "laan", "hof", "linde", "vink", "kraai",
  "zwaan", "haan", "mark", "will", "wil", "hoop", "mei", "april", "juni", "brouwer", "jager", "verver", "snijder",
  "kramer", "koopman", "wagenaar", "veenstra", "post", "kok", "blom", "bloem", "vogel", "visscher",
]);

/**
 * Onze namenherkenner neemt "van de" mee als tussenvoegsel: "Thijmen Oosterhuis van de Rabobank". Ziet het
 * taalmodel aan het eind een organisatie of plaats, dan houdt de naam op vóór het tussenvoegsel.
 */
function knipNamen(tekst: string, eigen: Detectie[], model: DetectedEntity[]): Detectie[] {
  return eigen.map((d) => {
    if (d.type !== "PERSOON" || d.bron === "lijst") return d;
    const binnen = model.find((m) => (m.type === "COMPANY" || m.type === "ADDRESS") && m.start > d.start && m.start < d.eind && m.end >= d.eind);
    if (!binnen) return d;
    const woorden = tekst.slice(d.start, binnen.start).split(/(\s+)/);
    while (woorden.length && (!woorden.at(-1)!.trim() || TUSSENVOEGSELS.has(woorden.at(-1)!.toLowerCase()))) woorden.pop();
    const stuk = woorden.join("");
    if (!stuk.trim()) return d;
    return { ...d, eind: d.start + stuk.length, tekst: stuk, genormaliseerd: stuk };
  });
}

/** Vind persoonsgegevens met DocCloak.Core als motor en onze Nederlandse herkenners erbovenop. */
export function vindPersoonsgegevens(tekst: string, opties: VindOpties = {}): Detectie[] {
  if (!tekst.trim()) return [];
  const uit = new Set(opties.uit ?? []);
  const min = opties.minZekerheid ?? 0;
  const magNiet = (t: PiiType) => t !== "TERM" && uit.has(t);

  const model = (opties.taalmodel ?? []).filter((e) => !magNiet(onsType(e)));
  const eigen = knipNamen(tekst, alleTreffers(tekst, opties), model);
  const alleRegels = (opties.doccloakRegels ?? true) ? detectWithRegex(tekst, "nl") : [];
  // Staat een type uit (creditcard), dan ook niet via het vangnet voor lange nummers maskeren.
  const uitgezet = alleRegels.filter((e) => magNiet(onsType(e)));
  const regels = alleRegels.filter((e) => {
    const t = onsType(e);
    if (magNiet(t)) return false;
    if (t === "DATUM" && opties.alleenGeboortedatums) return false;
    if (e.confidence <= 0.5 && uitgezet.some((u) => u.start < e.end && u.end > e.start)) return false;
    return e.confidence >= min;
  });

  const naarDc = (d: Detectie, i: number): DetectedEntity => ({
    type: NAAR_DOCCLOAK[d.type],
    value: d.tekst,
    start: d.start,
    end: d.eind,
    // Eigen termen winnen bij gelijke lengte altijd.
    confidence: d.type === "TERM" ? 1 : d.zekerheid,
    detector: `pl:${i}`,
  });

  const uitkomst = detectEntities(tekst, model, [...eigen.map(naarDc), ...regels]);

  // Terug naar onze vorm. Doorgetrokken treffers krijgen het type en de vaste vorm van de waarde
  // waar ze van afstammen, zodat ze dezelfde placeholder krijgen.
  const perWaarde = new Map<string, Detectie>();
  const resultaat: (Detectie | null)[] = uitkomst.map((e) => {
    const stuk = tekst.slice(e.start, e.end);
    if (e.detector.startsWith("pl:")) {
      const o = eigen[Number(e.detector.slice(3))]!;
      const d: Detectie = o.start === e.start && o.eind === e.end ? o : { ...o, start: e.start, eind: e.end, tekst: stuk, genormaliseerd: stuk };
      return d;
    }
    if (e.detector === "propagated") return null; // hieronder, als alle bronwaarden bekend zijn
    // Vond een regel precies hetzelfde stuk, dan weet de regel beter wat het is (creditcard, geen bedrag)
    // en hoe het genormaliseerd hoort (telefoonnummers).
    const sleutel = `${e.start}:${e.end}`;
    const eigenGelijk = eigen.find((d) => `${d.start}:${d.eind}` === sleutel);
    if (eigenGelijk && !e.detector.startsWith("regex:")) return eigenGelijk;
    const regelGelijk = e.detector.startsWith("regex:") ? undefined : regels.find((r) => `${r.start}:${r.end}` === sleutel);
    if (regelGelijk) e = regelGelijk;
    const type = onsType(e);
    return {
      type,
      start: e.start,
      eind: e.end,
      tekst: stuk,
      genormaliseerd: stuk,
      zekerheid: e.confidence,
      bron: e.detector.startsWith("regex:") ? "doccloak" : "ner",
      reden: e.detector.startsWith("regex:") ? `DocCloak-regel ${e.detector.slice(6)}` : `taalmodel (${e.detector})`,
    } satisfies Detectie;
  });
  for (const d of resultaat) if (d && !perWaarde.has(d.tekst.toLowerCase())) perWaarde.set(d.tekst.toLowerCase(), d);

  return uitkomst
    .map((e, i): Detectie | null => {
      const al = resultaat[i];
      if (al !== null && al !== undefined) return al;
      const stuk = tekst.slice(e.start, e.end);
      const bron = perWaarde.get(stuk.toLowerCase());
      const type = bron?.type ?? onsType(e);
      if (type === "PERSOON" && !/^\p{Lu}/u.test(stuk) && GEWONE_WOORDEN.has(stuk.toLowerCase())) return null;
      return {
        type,
        start: e.start,
        eind: e.end,
        tekst: stuk,
        genormaliseerd: bron?.genormaliseerd ?? stuk,
        zekerheid: e.confidence,
        bron: "doorgetrokken",
        reden: "elders in de tekst al gevonden",
      };
    })
    .filter((d): d is Detectie => d !== null && !magNiet(d.type) && d.zekerheid >= min);
}
