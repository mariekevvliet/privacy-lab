import type { PiiType } from "@privacy-lab/shared";

// Vijf huiskleuren, gegroepeerd naar soort gegeven. Het type staat er altijd ook als tekst bij,
// zodat kleur nooit de enige aanwijzing is.
const TEAL = "#24837B";
const ROZE = "#A02F6F";
const ORANJE = "#BC5215";
const BLAUW = "#0b1f38";
const GEEL = "#AD8301";

export const TYPE_INFO: Record<PiiType, { label: string; kleur: string }> = {
  PERSOON: { label: "Persoon", kleur: ROZE },
  ORGANISATIE: { label: "Organisatie", kleur: ROZE },
  TERM: { label: "Eigen term", kleur: ROZE },
  EMAIL: { label: "E-mail", kleur: TEAL },
  TELEFOON: { label: "Telefoon", kleur: TEAL },
  URL: { label: "URL", kleur: TEAL },
  IP: { label: "IP-adres", kleur: TEAL },
  BSN: { label: "BSN", kleur: ORANJE },
  IBAN: { label: "IBAN", kleur: ORANJE },
  KVK: { label: "KvK", kleur: ORANJE },
  KENTEKEN: { label: "Kenteken", kleur: ORANJE },
  ID: { label: "Nummer", kleur: ORANJE },
  CREDITCARD: { label: "Creditcard", kleur: ORANJE },
  BEDRAG: { label: "Bedrag", kleur: GEEL },
  GEHEIM: { label: "Wachtwoord of sleutel", kleur: TEAL },
  OVERIG: { label: "Overig gevoelig", kleur: ROZE },
  ADRES: { label: "Adres", kleur: BLAUW },
  POSTCODE: { label: "Postcode", kleur: BLAUW },
  PLAATS: { label: "Plaats", kleur: BLAUW },
  DATUM: { label: "Datum", kleur: GEEL },
};

export const HANDMATIGE_TYPEN: PiiType[] = ["PERSOON", "ORGANISATIE", "TERM", "ADRES", "PLAATS", "ID", "EMAIL", "TELEFOON", "DATUM"];
