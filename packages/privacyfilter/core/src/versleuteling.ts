// Versleutelde export van een sessie: PBKDF2-SHA256 (600.000 rondes) → AES-GCM-256.
// Web Crypto werkt in de browser en in Node 20+, dus dezelfde code voor webapp en CLI.
import { Sessie } from "./sessie.js";

export const EXPORT_FORMAAT = "privacy-lab/sessie-versleuteld";
const ITERATIES = 600_000;

export interface VersleuteldeSessie {
  formaat: typeof EXPORT_FORMAAT;
  versie: 1;
  kdf: { naam: "PBKDF2"; hash: "SHA-256"; iteraties: number; zout: string };
  cipher: { naam: "AES-GCM"; iv: string };
  data: string;
}

const b64 = (b: Uint8Array) => {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
};
const vanB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function sleutel(wachtwoord: string, zout: Uint8Array, iteraties: number): Promise<CryptoKey> {
  const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(wachtwoord), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: zout as BufferSource, iterations: iteraties },
    basis,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export function isVersleuteld(x: unknown): x is VersleuteldeSessie {
  return typeof x === "object" && x !== null && (x as { formaat?: unknown }).formaat === EXPORT_FORMAAT;
}

export async function versleutel(platteTekst: string, wachtwoord: string): Promise<VersleuteldeSessie> {
  if (!wachtwoord) throw new Error("Een export is altijd versleuteld: geef een wachtwoord op.");
  const zout = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await sleutel(wachtwoord, zout, ITERATIES);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(platteTekst)));
  return {
    formaat: EXPORT_FORMAAT,
    versie: 1,
    kdf: { naam: "PBKDF2", hash: "SHA-256", iteraties: ITERATIES, zout: b64(zout) },
    cipher: { naam: "AES-GCM", iv: b64(iv) },
    data: b64(data),
  };
}

export async function ontsleutel(blob: VersleuteldeSessie, wachtwoord: string): Promise<string> {
  if (!isVersleuteld(blob)) throw new Error("Dit is geen versleutelde privacy-lab-sessie.");
  const k = await sleutel(wachtwoord, vanB64(blob.kdf.zout), blob.kdf.iteraties);
  try {
    const plat = await crypto.subtle.decrypt({ name: "AES-GCM", iv: vanB64(blob.cipher.iv) as BufferSource }, k, vanB64(blob.data) as BufferSource);
    return new TextDecoder().decode(plat);
  } catch {
    throw new Error("Ontsleutelen mislukt: verkeerd wachtwoord of het bestand is beschadigd.");
  }
}

export async function exporteerSessie(sessie: Sessie, wachtwoord: string): Promise<VersleuteldeSessie> {
  return versleutel(JSON.stringify(sessie.naarJSON()), wachtwoord);
}

export async function importeerSessie(blob: VersleuteldeSessie, wachtwoord: string): Promise<Sessie> {
  return Sessie.vanJSON(JSON.parse(await ontsleutel(blob, wachtwoord)));
}
