// De eigen woordenlijst als platte tekst: één term per regel, optioneel "TYPE: term", # voor commentaar.
import { PII_TYPES, type PiiType, type Term } from "@privacy-lab/shared";

export function leesWoordenlijst(tekst: string): Term[] {
  const uit: Term[] = [];
  for (const regel of tekst.split(/\r?\n/)) {
    const r = regel.trim();
    if (!r || r.startsWith("#")) continue;
    const m = /^([A-Z]+)\s*:\s*(.+)$/.exec(r);
    if (m && (PII_TYPES as readonly string[]).includes(m[1]!)) uit.push({ term: m[2]!.trim(), type: m[1] as PiiType });
    else uit.push({ term: r });
  }
  return uit;
}

export function formatWoordenlijst(termen: Term[]): string {
  return termen.map((t) => (t.type ? `${t.type}: ${t.term}` : t.term)).join("\n") + "\n";
}
