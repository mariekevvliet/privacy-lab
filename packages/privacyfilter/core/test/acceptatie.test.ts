// Acceptatiecriterium privacyfilter (tekst): een brief met 20 Nederlandse persoonsgegevens.
// Eis: minstens 19 gemaskeerd, en geen enkele BSN, IBAN, e-mail, telefoonnummer of postcode in de uitvoer.
// Namen vindt de namenherkenner (lijsten + signaalwoorden); organisaties nog niet.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { BRIEF_MANIFEST_PAD, BRIEF_PAD, maakBrief, type BriefGegeven } from "../../../../fixtures/scripts/maak-brief.js";
import { Sessie, herstelTekst, maskeerTekst } from "../src/index.js";

const tekst = await readFile(BRIEF_PAD, "utf8");
const { gegevens } = JSON.parse(await readFile(BRIEF_MANIFEST_PAD, "utf8")) as { gegevens: BriefGegeven[] };
const HARDE_TYPES = ["BSN", "IBAN", "EMAIL", "TELEFOON", "POSTCODE"];

const telGemaskeerd = (uit: string) => gegevens.filter((g) => !uit.includes(g.waarde)).length;

describe("acceptatie: brief met 20 persoonsgegevens", () => {
  it("de fixture is up-to-date en bevat 20 gegevens", () => {
    expect(maakBrief().tekst).toBe(tekst);
    expect(gegevens).toHaveLength(20);
    for (const g of gegevens) expect(tekst).toContain(g.waarde);
  });

  it("zonder woordenlijst: minstens 19 van 20 (eis uit het plan), en alle harde typen weg", () => {
    const uit = maskeerTekst(tekst, new Sessie()).tekst;
    for (const g of gegevens.filter((g) => HARDE_TYPES.includes(g.type))) expect(uit, g.type).not.toContain(g.waarde);
    const gemist = gegevens.filter((g) => uit.includes(g.waarde)).map((g) => `${g.type}: ${g.waarde}`);
    expect(telGemaskeerd(uit), `gemist: ${gemist.join(" | ")}`).toBeGreaterThanOrEqual(19);
    // Let op: de namen in deze brief komen uit dezelfde Faker-lijst als de namenherkenner. Echte teksten
    // met ongewone namen scoren lager; daarvoor is het taalmodel (NER) bedoeld.
  });

  it("met woordenlijst: minstens 19 van 20, en herstellen geeft exact het origineel", () => {
    const s = new Sessie();
    const woordenlijst = gegevens.filter((g) => g.vraagtNer).map((g) => ({ term: g.waarde, type: g.type as "PERSOON" }));
    const uit = maskeerTekst(tekst, s, { woordenlijst }).tekst;
    expect(telGemaskeerd(uit)).toBeGreaterThanOrEqual(19);
    for (const g of gegevens.filter((g) => HARDE_TYPES.includes(g.type))) expect(uit).not.toContain(g.waarde);
    expect(herstelTekst(uit, s).tekst).toBe(tekst);
  });
});
