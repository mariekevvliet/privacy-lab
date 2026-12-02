import { describe, expect, it } from "vitest";
import { Sessie, herstelTekst, maskeerTekst } from "../src/index.js";

function sessieMet(tekst: string) {
  const s = new Sessie();
  const r = maskeerTekst(tekst, s, { woordenlijst: [{ term: "Ömer Yilmaz", type: "PERSOON" }] });
  return { s, gemaskeerd: r.tekst, gebruikt: r.vervangingen.map((v) => v.placeholder) };
}

describe("herstelTekst", () => {
  const { s, gemaskeerd, gebruikt } = sessieMet("Ömer Yilmaz (omer@voorbeeld.nl, 06-12345678) heeft BSN 111222333.");

  it("de gemaskeerde tekst is zoals verwacht", () => {
    expect(gemaskeerd).toBe("[PERSOON_1] ([EMAIL_1], [TELEFOON_1]) heeft BSN [BSN_1].");
  });

  it("zet placeholders terug in een nieuw antwoord, in elke volgorde en vaker dan eens", () => {
    const antwoord = "Samenvatting: [PERSOON_1] is te bereiken op [TELEFOON_1]. Stuur [PERSOON_1] een mail via [EMAIL_1].";
    const r = herstelTekst(antwoord, s, { verwacht: gebruikt });
    expect(r.tekst).toBe(
      "Samenvatting: Ömer Yilmaz is te bereiken op 06-12345678. Stuur Ömer Yilmaz een mail via omer@voorbeeld.nl.",
    );
    expect(r.rapport.hersteld).toEqual({ "[PERSOON_1]": 2, "[TELEFOON_1]": 1, "[EMAIL_1]": 1 });
    expect(r.rapport.ontbrekend).toEqual(["[BSN_1]"]);
  });

  it("herstelt placeholders die Claude een beetje veranderde, en meldt dat", () => {
    const antwoord = String.raw`A: \[EMAIL\_1\], B: [email_1], C: EMAIL_1, D: [ EMAIL_1 ], E: [EMAIL 1], F: [PERSOON_1.7]`;
    const r = herstelTekst(antwoord, s);
    expect(r.tekst).toBe(
      "A: omer@voorbeeld.nl, B: omer@voorbeeld.nl, C: omer@voorbeeld.nl, D: omer@voorbeeld.nl, E: omer@voorbeeld.nl, F: Ömer Yilmaz",
    );
    expect(r.rapport.aangepast.map((a) => a.gevonden)).toEqual([
      String.raw`\[EMAIL\_1\]`,
      "[email_1]",
      "EMAIL_1",
      "[ EMAIL_1 ]",
      "[EMAIL 1]",
      "[PERSOON_1.7]",
    ]);
  });

  it("laat gewone tekst als 'persoon 1' of 'Email 1' met rust", () => {
    const r = herstelTekst("Persoon 1 en Email 1 en BSN 1", s);
    expect(r.tekst).toBe("Persoon 1 en Email 1 en BSN 1");
    expect(r.rapport.aangepast).toEqual([]);
  });

  it("meldt placeholders die niet in de sessie staan en laat ze staan", () => {
    const r = herstelTekst("[PERSOON_9] en [IBAN_1]", s);
    expect(r.tekst).toBe("[PERSOON_9] en [IBAN_1]");
    expect(r.rapport.onbekend).toEqual(["[PERSOON_9]", "[IBAN_1]"]);
  });

  it("strikt herstellen negeert veranderde vormen", () => {
    const r = herstelTekst("[email_1] [EMAIL_1]", s, { soepel: false });
    expect(r.tekst).toBe("[email_1] omer@voorbeeld.nl");
  });
});
