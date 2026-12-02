// Gedeelde toestand: de sessie (mapping), de woordenlijst en het optionele opslagwachtwoord.
// Alles wordt als één "kluis" in IndexedDB bewaard; met wachtwoord versleuteld (AES-GCM), anders plat.
import { Sessie, isVersleuteld, ontsleutel, versleutel, type SessieJSON, type VersleuteldeSessie } from "@privacy-lab/privacyfilter-core";
import * as db from "./opslag";

interface Kluis {
  sessie: SessieJSON;
  woordenlijst: string;
}

export const app = $state({
  status: "laden" as "laden" | "vergrendeld" | "klaar",
  sessieVersie: 0,
  woordenlijst: "",
  wachtwoord: null as string | null,
  laatstGebruikt: [] as string[],
  bezig: false,
});

let sessie = new Sessie();

export function huidigeSessie(): Sessie {
  return sessie;
}

export function sessieGewijzigd() {
  app.sessieVersie++;
}

export function zetSessie(s: Sessie) {
  sessie = s;
  app.sessieVersie++;
}

function pasToe(k: Kluis) {
  sessie = Sessie.vanJSON(k.sessie);
  app.woordenlijst = k.woordenlijst ?? "";
  app.sessieVersie++;
}

export async function laad() {
  const k = await db.lees<Kluis | VersleuteldeSessie>("kluis");
  if (k && isVersleuteld(k)) {
    app.status = "vergrendeld";
    return;
  }
  if (k) pasToe(k);
  app.status = "klaar";
}

export async function ontgrendel(wachtwoord: string) {
  const k = await db.lees<VersleuteldeSessie>("kluis");
  if (!k) throw new Error("Er is geen opgeslagen sessie.");
  pasToe(JSON.parse(await ontsleutel(k, wachtwoord)) as Kluis);
  app.wachtwoord = wachtwoord;
  app.status = "klaar";
}

export async function bewaar() {
  const kluis: Kluis = { sessie: sessie.naarJSON(), woordenlijst: app.woordenlijst };
  app.bezig = true;
  try {
    await db.schrijf("kluis", app.wachtwoord ? await versleutel(JSON.stringify(kluis), app.wachtwoord) : kluis);
  } finally {
    app.bezig = false;
  }
}

export async function zetOpslagWachtwoord(wachtwoord: string | null) {
  app.wachtwoord = wachtwoord;
  await bewaar();
}

export async function wisAlles() {
  await db.verwijder("kluis");
  sessie = new Sessie();
  app.woordenlijst = "";
  app.wachtwoord = null;
  app.laatstGebruikt = [];
  app.status = "klaar";
  app.sessieVersie++;
}

export function download(naam: string, inhoud: string, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([inhoud], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = naam;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function leesBestand(f: File): Promise<string> {
  if (/\.(docx|xlsx|xls|csv|pdf)$/i.test(f.name)) throw new Error(`${f.name}: Word, Excel en PDF volgen later. Nu alleen tekst (.txt, .md).`);
  return f.text();
}
