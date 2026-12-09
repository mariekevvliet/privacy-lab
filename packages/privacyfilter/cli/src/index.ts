#!/usr/bin/env node
// pfilter — privacyfilter op de commandoregel.
//
// Belangrijk ontwerpbesluit: deze CLI is bedoeld om ook vanuit Claude Code te draaien. Alles wat op
// stdout/stderr komt, kan dus in Claudes context belanden. Daarom:
//   - `mask` mag naar stdout schrijven (de uitvoer is gemaskeerd);
//   - `unmask` schrijft ALLEEN naar een bestand (-o) en print alleen aantallen;
//   - `scan` toont typen, posities en zekerheid, nooit de gevonden waarden.
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { DetectedEntity } from "@doccloak/core";
import { PII_TYPES, type PiiType, type Term } from "@privacy-lab/shared";
import {
  Sessie,
  exporteerSessie,
  herstelTekst,
  importeerSessie,
  isVersleuteld,
  leesWoordenlijst,
  maskeerTekst,
  vindPersoonsgegevens,
} from "@privacy-lab/privacyfilter-core";

const HULP = `pfilter — persoonsgegevens maskeren en terugzetten, volledig lokaal

Gebruik:
  pfilter mask   <bestand|->  [-o uit.txt] --sessie s.session.json [--woordenlijst w.txt] [--uit DATUM,IP] [--min 0.5]
  pfilter unmask <bestand|->  -o uit.txt   --sessie s.session.json [--strikt]
  pfilter scan   <bestand|->  [--woordenlijst w.txt] [--ner]  (toont typen en posities, nooit waarden)
  pfilter model [--klein]                               (taalmodel eenmalig downloaden naar models/: 279 MB, of 83 MB met --klein)
  pfilter sessie export --sessie s.session.json -o s.pfsessie   (altijd versleuteld)
  pfilter sessie import <s.pfsessie> --sessie s.session.json
  pfilter sessie info   --sessie s.session.json                 (aantallen per type)

Wachtwoord voor export/import: omgevingsvariabele PFILTER_WACHTWOORD.
Het sessiebestand bevat de echte waarden: bewaar het lokaal (*.session.json staat in .gitignore).
Woordenlijst: één term per regel, optioneel "PERSOON: Jan de Vries", # voor commentaar.
--ner: namen, organisaties, plaatsen en meer ook met het taalmodel herkennen (eerst "pfilter model").
Herkenning en taalmodellen: DocCloak.Core (Apache-2.0, github.com/WLojek/DocCloak.Core), met eigen Nederlandse herkenners erbovenop.`;

const MODELMAP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../models/doccloak");

/** Ruwe treffers van het taalmodel, of niets als --ner niet gegeven is. Neemt het grote model als dat er is. */
async function taalmodel(aan: boolean | undefined, tekst: string): Promise<DetectedEntity[]> {
  if (!aan) return [];
  const { laadTaalmodelUitMap } = await import("@privacy-lab/ner/node");
  for (const id of ["bardsai", "gliner"] as const) {
    try {
      const m = await laadTaalmodelUitMap(id, MODELMAP);
      return await m.vind(tekst);
    } catch {
      // volgende proberen
    }
  }
  stop(`er staat nog geen taalmodel in ${MODELMAP}. Download het eenmalig met: pfilter model`);
}

function stop(melding: string, code = 1): never {
  process.stderr.write(`pfilter: ${melding}\n`);
  process.exit(code);
}

async function leesInvoer(pad: string | undefined): Promise<string> {
  if (!pad) stop("geef een invoerbestand op (of - voor stdin).");
  if (pad === "-") {
    const delen: Buffer[] = [];
    for await (const d of process.stdin) delen.push(d as Buffer);
    return Buffer.concat(delen).toString("utf8");
  }
  if (/\.(xlsx|xls|csv|docx)$/i.test(pad)) stop(`${pad}: Excel, CSV en Word volgen in een volgende fase; nu alleen tekst (.txt, .md).`);
  return readFile(pad, "utf8");
}

async function laadSessie(pad: string | undefined, verplichtBestaand = false): Promise<Sessie> {
  if (!pad) stop("geef --sessie <bestand> op; daarin komt de koppeling placeholder → echte waarde.");
  if (!existsSync(pad)) {
    if (verplichtBestaand) stop(`sessiebestand ${pad} bestaat niet.`);
    return new Sessie();
  }
  const data = JSON.parse(await readFile(pad, "utf8"));
  if (isVersleuteld(data)) return importeerSessie(data, wachtwoord());
  return Sessie.vanJSON(data);
}

async function bewaarSessie(pad: string, s: Sessie) {
  await writeFile(pad, JSON.stringify(s.naarJSON(), null, 2) + "\n", { mode: 0o600 });
}

function wachtwoord(): string {
  const w = process.env.PFILTER_WACHTWOORD;
  if (!w) stop("zet het wachtwoord in de omgevingsvariabele PFILTER_WACHTWOORD.");
  return w;
}

async function woordenlijst(pad: string | undefined): Promise<Term[]> {
  return pad ? leesWoordenlijst(await readFile(pad, "utf8")) : [];
}

function typenLijst(s: string | undefined): PiiType[] {
  if (!s) return [];
  const lijst = s.split(",").map((t) => t.trim().toUpperCase());
  for (const t of lijst) if (!(PII_TYPES as readonly string[]).includes(t)) stop(`onbekend type ${t}. Kies uit: ${PII_TYPES.join(", ")}`);
  return lijst as PiiType[];
}

function telPerType(typen: string[]): string {
  const n = new Map<string, number>();
  for (const t of typen) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].map(([t, a]) => `${t} ${a}`).join(", ") || "niets";
}

async function main() {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      o: { type: "string", short: "o" },
      sessie: { type: "string", short: "s" },
      session: { type: "string" },
      woordenlijst: { type: "string", short: "w" },
      uit: { type: "string" },
      min: { type: "string" },
      strikt: { type: "boolean" },
      ner: { type: "boolean" },
      klein: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [cmd, arg1, arg2] = positionals;
  const sessiePad = o.sessie ?? o.session;
  if (o.help || !cmd) {
    process.stdout.write(HULP + "\n");
    return;
  }

  if (cmd === "mask") {
    const tekst = await leesInvoer(arg1);
    const s = await laadSessie(sessiePad);
    const r = maskeerTekst(tekst, s, {
      taalmodel: await taalmodel(o.ner, tekst),
      woordenlijst: await woordenlijst(o.woordenlijst),
      uit: typenLijst(o.uit),
      minZekerheid: o.min ? Number(o.min) : 0,
    });
    await bewaarSessie(sessiePad!, s);
    if (o.o) await writeFile(o.o, r.tekst);
    else process.stdout.write(r.tekst);
    for (const w of r.waarschuwingen) process.stderr.write(`let op: ${w}\n`);
    process.stderr.write(`gemaskeerd: ${r.vervangingen.length} (${telPerType(r.vervangingen.map((v) => v.type))}); sessie: ${s.aantal} waarden\n`);
    return;
  }

  if (cmd === "unmask") {
    if (!o.o) stop("unmask schrijft alleen naar een bestand (-o uit.txt), zodat echte waarden niet in een terminal of in Claudes context belanden.");
    const tekst = await leesInvoer(arg1);
    const s = await laadSessie(sessiePad, true);
    const r = herstelTekst(tekst, s, { soepel: !o.strikt });
    await writeFile(o.o, r.tekst, { mode: 0o600 });
    const n = Object.values(r.rapport.hersteld).reduce((a, b) => a + b, 0);
    process.stderr.write(`hersteld: ${n} placeholders naar ${o.o}\n`);
    if (r.rapport.aangepast.length) process.stderr.write(`door Claude veranderd maar toch hersteld: ${r.rapport.aangepast.map((a) => `${a.gevonden} → ${a.placeholder}`).join(", ")}\n`);
    if (r.rapport.onbekend.length) process.stderr.write(`niet in de sessie, blijven staan: ${r.rapport.onbekend.join(", ")}\n`);
    return;
  }

  if (cmd === "model") {
    const { MODELLEN } = await import("@privacy-lab/ner");
    const { laadTaalmodelUitMap } = await import("@privacy-lab/ner/node");
    const id = o.klein ? "gliner" : "bardsai";
    process.stderr.write(`taalmodel ${MODELLEN[id].naam} (~${MODELLEN[id].mb} MB) downloaden van Hugging Face naar ${MODELMAP}…\n`);
    let laatst = -10;
    await laadTaalmodelUitMap(id, MODELMAP, {
      downloadToegestaan: true,
      voortgang: (p) => {
        if (p - laatst >= 10) {
          laatst = p;
          process.stderr.write(`  ${Math.round(p)}%\n`);
        }
      },
    });
    process.stderr.write("klaar en gecontroleerd (SHA-256). Gebruik nu --ner bij mask of scan; er is daarna geen internet meer nodig.\n");
    return;
  }

  if (cmd === "scan") {
    const tekst = await leesInvoer(arg1);
    const ds = vindPersoonsgegevens(tekst, { woordenlijst: await woordenlijst(o.woordenlijst), taalmodel: await taalmodel(o.ner, tekst) });
    for (const d of ds) {
      const regel = tekst.slice(0, d.start).split("\n").length;
      process.stdout.write(`${d.type.padEnd(12)} regel ${String(regel).padStart(4)}  lengte ${String(d.tekst.length).padStart(3)}  zekerheid ${d.zekerheid.toFixed(2)}${d.reden ? `  (${d.reden})` : ""}\n`);
    }
    process.stdout.write(`totaal: ${ds.length} (${telPerType(ds.map((d) => d.type))})\n`);
    return;
  }

  if (cmd === "sessie") {
    if (arg1 === "export") {
      if (!o.o) stop("geef -o <bestand> op.");
      const s = await laadSessie(sessiePad, true);
      await writeFile(o.o, JSON.stringify(await exporteerSessie(s, wachtwoord()), null, 2) + "\n");
      process.stderr.write(`versleuteld geëxporteerd: ${s.aantal} waarden naar ${o.o}\n`);
      return;
    }
    if (arg1 === "import") {
      if (!arg2 || !sessiePad) stop("gebruik: pfilter sessie import <bestand> --sessie s.session.json");
      const blob = JSON.parse(await readFile(arg2, "utf8"));
      if (!isVersleuteld(blob)) stop(`${arg2} is geen versleutelde sessie-export.`);
      const s = await importeerSessie(blob, wachtwoord());
      if (existsSync(sessiePad)) stop(`${sessiePad} bestaat al; kies een nieuw bestand zodat er niets overschreven wordt.`);
      await bewaarSessie(sessiePad, s);
      process.stderr.write(`geïmporteerd: ${s.aantal} waarden in ${sessiePad}\n`);
      return;
    }
    if (arg1 === "info") {
      const s = await laadSessie(sessiePad, true);
      process.stdout.write(`${s.aantal} waarden: ${telPerType(s.entiteiten.map((e) => e.type))}\n`);
      return;
    }
    stop("gebruik: pfilter sessie export|import|info");
  }

  stop(`onbekend commando ${cmd}. Probeer pfilter --help.`);
}

main().catch((e: unknown) => stop(e instanceof Error ? e.message : String(e)));
