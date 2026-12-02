import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { detecteer } from "@privacy-lab/shared";
import { NER_MODEL, laadNer, naarDetecties, nerUitkomsten, opdelen, plaatsStukjes } from "../src/index.js";

describe("uitlijnen zonder model", () => {
  const tekst = "Gisteren sprak ik met Thijmen Oosterhuis bij Rabobank in Utrecht.";
  const stukjes = ["G", "##ister", "##en", "sp", "##rak", "ik", "met", "Th", "##ij", "##men", "Oost", "##er", "##huis", "bij", "Ra", "##bo", "##bank", "in", "Utrecht", "."];
  const ent = [
    { entity: "B-PER", score: 0.99, index: 8 },
    { entity: "I-PER", score: 0.98, index: 9 },
    { entity: "I-PER", score: 0.98, index: 10 },
    { entity: "I-PER", score: 0.99, index: 11 },
    { entity: "I-PER", score: 0.98, index: 12 },
    { entity: "I-PER", score: 0.97, index: 13 },
    { entity: "B-ORG", score: 0.99, index: 15 },
    { entity: "I-ORG", score: 0.99, index: 16 },
    { entity: "I-ORG", score: 0.99, index: 17 },
    { entity: "B-LOC", score: 0.99, index: 19 },
  ];

  it("vindt elk stukje terug in de tekst", () => {
    const p = plaatsStukjes(tekst, stukjes);
    expect(tekst.slice(...(p[7] as [number, number]))).toBe("Th");
    expect(tekst.slice(...(p[18] as [number, number]))).toBe("Utrecht");
  });

  it("maakt er hele namen van, met type en posities", () => {
    const ds = naarDetecties(tekst, stukjes, ent);
    expect(ds.map((d) => [d.type, d.tekst])).toEqual([
      ["PERSOON", "Thijmen Oosterhuis"],
      ["ORGANISATIE", "Rabobank"],
      ["PLAATS", "Utrecht"],
    ]);
    for (const d of ds) expect(tekst.slice(d.start, d.eind)).toBe(d.tekst);
    expect(ds[2]!.zekerheid).toBeLessThan(ds[0]!.zekerheid);
  });

  it("plakt persoon en organisatie die tegen elkaar aan liggen samen tot één persoon", () => {
    const t = "van Sjoukje Hiemstra-Wiersma nog";
    const st = ["van", "S", "##jou", "##kje", "Hie", "##ms", "##tra", "-", "Wie", "##rs", "##ma", "nog"];
    const e = [
      { entity: "B-ORG", score: 0.68, index: 2 }, { entity: "I-ORG", score: 0.7, index: 3 }, { entity: "I-ORG", score: 0.75, index: 4 },
      { entity: "I-PER", score: 0.72, index: 5 }, { entity: "I-PER", score: 0.75, index: 6 }, { entity: "I-PER", score: 0.92, index: 7 },
      { entity: "B-PER", score: 0.99, index: 9 }, { entity: "I-PER", score: 0.98, index: 10 }, { entity: "I-PER", score: 0.99, index: 11 },
    ];
    expect(naarDetecties(t, st, e).map((d) => [d.type, d.tekst])).toEqual([["PERSOON", "Sjoukje Hiemstra-Wiersma"]]);
  });

  it("deelt lange teksten op zinsgrenzen op, zonder iets te verliezen", () => {
    const lang = "Dit is een zin. ".repeat(200);
    const stukken = opdelen(lang);
    expect(stukken.length).toBeGreaterThan(1);
    expect(stukken.map((s) => s.tekst).join("")).toBe(lang);
    for (const s of stukken) expect(lang.slice(s.start, s.start + s.tekst.length)).toBe(s.tekst);
  });

  it("uitkomsten gaan als extra herkenner mee in detecteer()", () => {
    const ds = naarDetecties(tekst, stukjes, ent);
    const typen = detecteer(tekst, { extra: [nerUitkomsten(tekst, ds)] }).map((d) => d.type);
    expect(typen).toEqual(["PERSOON", "ORGANISATIE", "PLAATS"]);
  });
});

// Met het echte model, alleen als het al lokaal staat (pnpm model). Zonder netwerk: de netwerkbewaker zou falen.
const hier = path.dirname(fileURLToPath(import.meta.url));
const MODELMAP = path.resolve(hier, "../../../models");
const aanwezig = existsSync(path.join(MODELMAP, NER_MODEL, "onnx", "model_quantized.onnx"));

describe.skipIf(!aanwezig)("met het lokale taalmodel", { timeout: 120_000 }, () => {
  it("vindt ongewone namen die de namenlijst mist, en laat 'de roos' liggen", async () => {
    const ner = await laadNer({ modelMap: MODELMAP, downloadToegestaan: false });
    const tekst = "Gisteren sprak ik met Thijmen Oosterhuis en Mevlüde Karaca. Wil je Kwabena Mensah uitnodigen? De roos bloeit in mei.";
    const personen = (await ner.vind(tekst)).filter((d) => d.type === "PERSOON").map((d) => d.tekst);
    expect(personen).toEqual(["Thijmen Oosterhuis", "Mevlüde Karaca", "Kwabena Mensah"]);
  });
});
