import { existsSync, readdirSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MODELLEN, STANDAARD_MODEL } from "../src/index.js";
import { laadTaalmodelUitMap, mapCache, runtimeMap } from "../src/node.js";

const MODELMAP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../models/doccloak");
// Het BardS.ai-model is ~279 MB; de test draait alleen als het al gedownload is (pfilter model).
const heeftModel = existsSync(MODELMAP) && readdirSync(MODELMAP).length >= 6;

describe("taalmodel", () => {
  it("kent twee modellen, met BardS.ai als standaard", () => {
    expect(Object.keys(MODELLEN)).toEqual(["bardsai", "gliner"]);
    expect(STANDAARD_MODEL).toBe("bardsai");
  });

  it("bewaart en leest modelbestanden in een map", async () => {
    const map = await mkdtemp(path.join(os.tmpdir(), "pl-cache-"));
    const c = mapCache(map);
    expect(await c.match("https://voorbeeld/x")).toBeUndefined();
    await c.put("https://voorbeeld/x", new Blob(["abc"]));
    expect(await (await c.match("https://voorbeeld/x"))!.text()).toBe("abc");
    await c.delete("https://voorbeeld/x");
    expect(await c.match("https://voorbeeld/x")).toBeUndefined();
    await rm(map, { recursive: true });
  });

  it("vindt de runtime van DocCloak.Core", () => {
    expect(existsSync(new URL("ort-wasm-simd-threaded.wasm", runtimeMap()))).toBe(true);
  });

  it("downloadt niets als dat niet mag", async () => {
    const map = await mkdtemp(path.join(os.tmpdir(), "pl-leeg-"));
    await expect(laadTaalmodelUitMap("gliner", map)).rejects.toThrow();
    await rm(map, { recursive: true });
  });

  it.skipIf(!heeftModel)("herkent namen, organisaties en plaatsen in Nederlandse tekst (echt model, offline)", async () => {
    const m = await laadTaalmodelUitMap("bardsai", MODELMAP);
    const tekst = "Beste mevrouw Kwakernaak, ik sprak gisteren met Thijmen Oosterhuis van de Rabobank in Utrecht.";
    const r = (await m.vind(tekst)).map((e) => `${e.type}:${tekst.slice(e.start, e.end).replace(/[.,]$/, "")}`);
    expect(r).toEqual(expect.arrayContaining(["PERSON:Kwakernaak", "PERSON:Thijmen Oosterhuis", "COMPANY:Rabobank", "ADDRESS:Utrecht"]));
  }, 120_000);
});
