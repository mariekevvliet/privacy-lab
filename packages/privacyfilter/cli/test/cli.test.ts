// End-to-end: de CLI als los proces. De netwerkbewaker zit in dit proces, niet in het kindproces;
// de CLI importeert alleen core/shared, die geen netwerk mogen gebruiken (lintregel).
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);
const hier = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(hier, "../../../..");
const CLI = path.resolve(hier, "../src/index.ts");
const TSX = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");

async function pfilter(args: string[], env: Record<string, string> = {}) {
  try {
    const r = await run(process.execPath, [TSX, CLI, ...args], { env: { ...process.env, ...env }, cwd: root });
    return { code: 0, stdout: r.stdout, stderr: r.stderr };
  } catch (e) {
    const x = e as { code: number; stdout: string; stderr: string };
    return { code: x.code, stdout: x.stdout, stderr: x.stderr };
  }
}

let map: string;
const p = (n: string) => path.join(map, n);

beforeAll(async () => {
  map = await mkdtemp(path.join(tmpdir(), "pfilter-"));
  await writeFile(p("in.txt"), "Ömer belt 06-12345678, BSN 111222333, mail omer@voorbeeld.nl.\n");
  await writeFile(p("woorden.txt"), "PERSOON: Ömer\n");
});

describe("pfilter CLI", { timeout: 60_000 }, () => {
  it("mask → bewerken → unmask geeft de echte waarden terug, en lekt niets naar stdout/stderr", async () => {
    const m = await pfilter(["mask", p("in.txt"), "--sessie", p("s.session.json"), "-w", p("woorden.txt")]);
    expect(m.code).toBe(0);
    expect(m.stdout).toBe("[PERSOON_1] belt [TELEFOON_1], BSN [BSN_1], mail [EMAIL_1].\n");
    expect(m.stderr).toMatch(/gemaskeerd: 4/);

    await writeFile(p("antwoord.txt"), "Advies voor [PERSOON_1]: bel \\[TELEFOON\\_1\\] terug.");
    const u = await pfilter(["unmask", p("antwoord.txt"), "-o", p("hersteld.txt"), "--sessie", p("s.session.json")]);
    expect(u.code).toBe(0);
    expect(await readFile(p("hersteld.txt"), "utf8")).toBe("Advies voor Ömer: bel 06-12345678 terug.");
    for (const uitvoer of [m.stderr, u.stdout, u.stderr]) {
      expect(uitvoer).not.toMatch(/12345678|111222333|omer@|Ömer/);
    }
  });

  it("unmask weigert zonder -o", async () => {
    const u = await pfilter(["unmask", p("in.txt"), "--sessie", p("s.session.json")]);
    expect(u.code).not.toBe(0);
    expect(u.stderr).toMatch(/alleen naar een bestand/);
  });

  it("scan toont typen maar geen waarden", async () => {
    const s = await pfilter(["scan", p("in.txt")]);
    expect(s.stdout).toMatch(/TELEFOON/);
    expect(s.stdout).not.toMatch(/12345678|111222333|omer@/);
  });

  it("sessie export is versleuteld en import werkt met hetzelfde wachtwoord", async () => {
    const env = { PFILTER_WACHTWOORD: "test-wachtwoord" };
    const e = await pfilter(["sessie", "export", "--sessie", p("s.session.json"), "-o", p("s.pfsessie")], env);
    expect(e.code, e.stderr).toBe(0);
    expect(await readFile(p("s.pfsessie"), "utf8")).not.toMatch(/111222333/);
    const i = await pfilter(["sessie", "import", p("s.pfsessie"), "--sessie", p("terug.session.json")], env);
    expect(i.code, i.stderr).toBe(0);
    const fout = await pfilter(["sessie", "import", p("s.pfsessie"), "--sessie", p("x.session.json")], { PFILTER_WACHTWOORD: "fout" });
    expect(fout.code).not.toBe(0);
  });
});
