import { describe, expect, it } from "vitest";
import {
  Sessie,
  exporteerSessie,
  formatWoordenlijst,
  herstelTekst,
  importeerSessie,
  isVersleuteld,
  leesWoordenlijst,
  maskeerTekst,
} from "../src/index.js";

describe("Sessie", () => {
  it("overleeft JSON heen en terug en telt daarna door", () => {
    const s = new Sessie();
    maskeerTekst("jan@voorbeeld.nl 06-12345678", s);
    const kopie = Sessie.vanJSON(JSON.parse(JSON.stringify(s.naarJSON())));
    expect(herstelTekst("[EMAIL_1] [TELEFOON_1]", kopie).tekst).toBe("jan@voorbeeld.nl 06-12345678");
    expect(maskeerTekst("piet@voorbeeld.nl", kopie).tekst).toBe("[EMAIL_2]");
    expect(kopie.aantal).toBe(3);
  });

  it("weigert een onbekend formaat", () => {
    expect(() => Sessie.vanJSON({ formaat: "iets anders" })).toThrow();
  });

  it("kan leeggemaakt worden", () => {
    const s = new Sessie();
    maskeerTekst("jan@voorbeeld.nl", s);
    s.wis();
    expect(s.aantal).toBe(0);
    expect(maskeerTekst("piet@voorbeeld.nl", s).tekst).toBe("[EMAIL_1]");
  });
});

describe("versleutelde export (AES-GCM)", () => {
  it("export bevat geen echte waarden en komt met het juiste wachtwoord terug", async () => {
    const s = new Sessie();
    maskeerTekst("jan@voorbeeld.nl BSN 111222333", s);
    const blob = await exporteerSessie(s, "correct paard batterij");
    const tekst = JSON.stringify(blob);
    expect(tekst).not.toContain("jan@voorbeeld.nl");
    expect(tekst).not.toContain("111222333");
    expect(isVersleuteld(blob)).toBe(true);
    const terug = await importeerSessie(blob, "correct paard batterij");
    expect(herstelTekst("[EMAIL_1] [BSN_1]", terug).tekst).toBe("jan@voorbeeld.nl 111222333");
  });

  it("faalt met een verkeerd wachtwoord of gewijzigde data", async () => {
    const s = new Sessie();
    maskeerTekst("jan@voorbeeld.nl", s);
    const blob = await exporteerSessie(s, "goed");
    await expect(importeerSessie(blob, "fout")).rejects.toThrow(/wachtwoord/i);
    const geknoeid = { ...blob, data: blob.data.slice(0, -4) + "AAAA" };
    await expect(importeerSessie(geknoeid, "goed")).rejects.toThrow();
  });

  it("weigert een leeg wachtwoord", async () => {
    await expect(exporteerSessie(new Sessie(), "")).rejects.toThrow();
  });
});

describe("woordenlijst als tekst", () => {
  it("leest één term per regel, met optioneel TYPE: ervoor, en commentaar", () => {
    const lijst = leesWoordenlijst("# klanten\nPERSOON: Jan de Vries\nProject Zeeleeuw\n\n  ACME  \nonzin: geen type\n");
    expect(lijst).toEqual([
      { term: "Jan de Vries", type: "PERSOON" },
      { term: "Project Zeeleeuw" },
      { term: "ACME" },
      { term: "onzin: geen type" },
    ]);
    expect(leesWoordenlijst(formatWoordenlijst(lijst))).toEqual(lijst);
  });
});
