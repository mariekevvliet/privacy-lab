import { describe, expect, it } from "vitest";
import type { Bron } from "@privacy-lab/shared";
import { kwantielenZonderUitschieters, profileer, zonderUitschieters } from "../src/profiel.js";

const bron = (kolommen: Bron["tabellen"][number]["kolommen"]): Bron => ({
  bestand: "test.xlsx",
  soort: "xlsx",
  tabellen: [{ naam: "Blad1", rijen: kolommen[0]!.waarden.length, kolommen }],
});

describe("uitschieters gaan niet letterlijk in het profiel", () => {
  it("topt de k kleinste en grootste waarden af", () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1000];
    expect(zonderUitschieters(xs, 3)).toEqual([3, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 11, 11]);
  });

  it("kwantielen blijven oplopend en binnen de grenzen", () => {
    const xs = Array.from({ length: 40 }, (_, i) => i * 10).concat([99_999]).sort((a, b) => a - b);
    const q = kwantielenZonderUitschieters(xs, 5);
    expect(Math.max(...q)).toBeLessThan(99_999);
    for (let i = 1; i < q.length; i++) expect(q[i]!).toBeGreaterThanOrEqual(q[i - 1]!);
  });

  it("het ene topsalaris staat niet in het profiel", () => {
    const salaris = Array.from({ length: 30 }, (_, i) => 3000 + i * 50);
    salaris[7] = 250_000;
    const p = profileer(bron([{ naam: "Salaris", waarden: salaris }]));
    const k = p.tabellen[0]!.kolommen[0]!;
    expect(JSON.stringify(k)).not.toContain("250000");
    expect(k.numeriek!.max).toBeLessThan(250_000);
  });

  it("bedragen blijven getallen voor het dashboard, geen persoonsgegeven", () => {
    const bedrag = Array.from({ length: 20 }, (_, i) => `€ ${100 + i * 7},50`);
    const k = profileer(bron([{ naam: "Openstaand", waarden: bedrag }])).tabellen[0]!.kolommen[0]!;
    expect(k.persoonsgegeven).toBeUndefined();
  });

  it("herkent persoonsgegevens met dezelfde motor als de privacyfilter", () => {
    const kaart = Array.from({ length: 20 }, () => "4111 1111 1111 1111");
    const k = profileer(bron([{ naam: "Betaling", waarden: kaart }])).tabellen[0]!.kolommen[0]!;
    expect(k.persoonsgegeven).toBe("CREDITCARD");
  });
});
