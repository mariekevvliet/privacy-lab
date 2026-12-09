import { describe, expect, it } from "vitest";
import { fakerNL as faker } from "@faker-js/faker";
import { detecteer } from "@privacy-lab/shared";
import { metSpaties, nepBsn, nepIban, nepKenteken, nepPostcode, nepTelefoon } from "@privacy-lab/shared";
import { PLACEHOLDER_ACHTIG, Sessie, herstelTekst, maskeerTekst } from "../src/index.js";

describe("maskeerTekst", () => {
  it("vervangt gegevens door [TYPE_n]", () => {
    const s = new Sessie();
    const r = maskeerTekst("Bel 06-12345678 of mail jan@voorbeeld.nl", s);
    expect(r.tekst).toBe("Bel [TELEFOON_1] of mail [EMAIL_1]");
    expect(r.vervangingen.map((v) => v.placeholder)).toEqual(["[TELEFOON_1]", "[EMAIL_1]"]);
  });

  it("geeft dezelfde waarde overal dezelfde placeholder, ook in een volgende tekst", () => {
    const s = new Sessie();
    const a = maskeerTekst("jan@voorbeeld.nl en piet@voorbeeld.nl en jan@voorbeeld.nl", s);
    expect(a.tekst).toBe("[EMAIL_1] en [EMAIL_2] en [EMAIL_1]");
    const b = maskeerTekst("Nogmaals: JAN@voorbeeld.nl", s);
    expect(b.tekst).toBe("Nogmaals: [EMAIL_1.2]");
  });

  it("koppelt schrijfwijzen van hetzelfde nummer aan één nummer, met een variantnummer", () => {
    const s = new Sessie();
    const r = maskeerTekst("06-12345678, 0612345678, +31 6 12345678 en weer 06-12345678", s);
    expect(r.tekst).toBe("[TELEFOON_1], [TELEFOON_1.2], [TELEFOON_1.3] en weer [TELEFOON_1]");
  });

  it("koppelt voornaam en achternaam los aan dezelfde persoon, en herstelt toch exact", () => {
    const s = new Sessie();
    const tekst = "Beste Ingrid Bakker, ... Ingrid belde later. Mevrouw Bakker was tevreden. Daan ook.";
    const r = maskeerTekst(tekst, s);
    expect(r.tekst).toBe("Beste [PERSOON_1], ... [PERSOON_1.2] belde later. Mevrouw [PERSOON_1.3] was tevreden. [PERSOON_2] ook.");
    expect(herstelTekst(r.tekst, s).tekst).toBe(tekst);
  });

  it("gebruikt de eigen woordenlijst", () => {
    const s = new Sessie();
    const r = maskeerTekst("Ömer werkt aan Project Zeeleeuw.", s, {
      woordenlijst: [{ term: "Ömer", type: "PERSOON" }, "Project Zeeleeuw"],
    });
    expect(r.tekst).toBe("[PERSOON_1] werkt aan [TERM_1].");
    // Ömer staat ook in de namenlijst; de woordenlijst wint, dus het blijft één persoon.
    expect(s.entiteiten.filter((e) => e.type === "PERSOON")).toHaveLength(1);
  });

  it("maskeert alleen de detecties die de gebruiker aan laat staan", () => {
    const s = new Sessie();
    const tekst = "Op 12-03-2026 belde 06-12345678.";
    const gekozen = detecteer(tekst).filter((d) => d.type !== "DATUM");
    expect(maskeerTekst(tekst, s, { detecties: gekozen }).tekst).toBe("Op 12-03-2026 belde [TELEFOON_1].");
  });

  it("waarschuwt als de invoer al iets bevat dat op een placeholder lijkt", () => {
    const r = maskeerTekst("Zie [PERSOON_1] hierboven.", new Sessie());
    expect(r.waarschuwingen.join(" ")).toMatch(/\[PERSOON_1\]/);
  });

  it("maskeren en herstellen geeft exact het origineel terug (300 Faker-teksten)", () => {
    faker.seed(42);
    const s = new Sessie();
    for (let i = 0; i < 300; i++) {
      const delen = [
        faker.lorem.sentence(),
        faker.internet.email(),
        nepTelefoon(faker),
        faker.lorem.words(3),
        nepBsn(faker),
        i % 2 ? metSpaties(nepIban(faker)) : nepIban(faker),
        nepPostcode(faker),
        nepKenteken(faker),
        faker.location.streetAddress(),
        faker.lorem.sentence(),
      ];
      const tekst = faker.helpers.shuffle(delen).join(i % 3 ? " " : "\n");
      const gemaskeerd = maskeerTekst(tekst, s);
      // Geen echte waarde meer in de tekst (buiten de placeholders, want "CO" zit ook in "[POSTCODE_1]").
      const zonderPlaceholders = gemaskeerd.tekst.replace(PLACEHOLDER_ACHTIG, " ");
      for (const v of gemaskeerd.vervangingen) expect(zonderPlaceholders).not.toContain(v.origineel);
      const terug = herstelTekst(gemaskeerd.tekst, s);
      expect(terug.tekst).toBe(tekst);
      expect(terug.rapport.aangepast).toEqual([]);
      expect(terug.rapport.onbekend).toEqual([]);
    }
  });
});
