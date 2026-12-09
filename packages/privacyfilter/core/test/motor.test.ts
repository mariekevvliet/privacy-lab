import { describe, expect, it } from "vitest";
import type { DetectedEntity } from "@doccloak/core";
import { Sessie, herstelTekst, maskeerTekst, vindPersoonsgegevens } from "../src/index.js";

const kort = (t: string, opties = {}) => vindPersoonsgegevens(t, opties).map((d) => `${d.type}:${d.tekst}`);

describe("vindPersoonsgegevens (DocCloak.Core als motor)", () => {
  it("trekt een gevonden naam door de hele tekst, ook de achternaam alleen", () => {
    const t = "Beste Ingrid Kwakernaak, dank voor je mail. Kwakernaak schreef eerder dat INGRID KWAKERNAAK belt.";
    const r = kort(t);
    expect(r).toContain("PERSOON:Ingrid Kwakernaak");
    expect(r).toContain("PERSOON:Kwakernaak");
    expect(r).toContain("PERSOON:INGRID KWAKERNAAK");
  });

  it("doorgetrokken waarden krijgen dezelfde placeholder", () => {
    const s = new Sessie();
    const m = maskeerTekst("Mail jan@example.com. Nogmaals: JAN@EXAMPLE.COM.", s);
    expect(m.tekst).toBe("Mail [EMAIL_1]. Nogmaals: [EMAIL_1.2].");
  });

  it("maskeert Nederlandse achternamen die ook gewone woorden zijn niet in kleine letters", () => {
    const t = "Beste Ingrid Bakker, de bakker op de hoek is dicht. Bakker belt later.";
    const r = kort(t);
    expect(r).toContain("PERSOON:Bakker");
    expect(r).not.toContain("PERSOON:bakker");
  });

  it("neemt de regels van DocCloak.Core mee: creditcard, bedrag, API-sleutel, rechtsvorm, nummer met label", () => {
    const t =
      "Bakkerij de Vries B.V. betaalde € 1.250,00 met kaart 4111 1111 1111 1111. Dossiernummer: AB-2026-0042. Sleutel sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789.";
    const r = kort(t);
    expect(r).toContain("ORGANISATIE:Bakkerij de Vries B.V");
    expect(r).toContain("BEDRAG:€ 1.250,00");
    expect(r).toContain("CREDITCARD:4111 1111 1111 1111");
    expect(r).toContain("ID:AB-2026-0042");
    expect(r).toContain("GEHEIM:sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789");
  });

  it("respecteert typen die uit staan, ook voor de regels van DocCloak.Core", () => {
    expect(kort("Bedrag € 1.250,00, kaart 4111 1111 1111 1111.", { uit: ["BEDRAG", "CREDITCARD"] })).toEqual([]);
  });

  it("onze Nederlandse herkenners blijven: kenteken, postcode, BSN", () => {
    expect(kort("Kenteken XB-858-V, postcode 2678 CO, BSN 111222333.")).toEqual([
      "KENTEKEN:XB-858-V",
      "POSTCODE:2678 CO",
      "BSN:111222333",
    ]);
  });

  it("zet treffers van het taalmodel om naar onze typen en trekt ze door", () => {
    const t = "Ik sprak Thijmen Oosterhuis van de Rabobank in Utrecht. Oosterhuis belt terug.";
    const ml: DetectedEntity[] = [
      { type: "PERSON", value: "Thijmen Oosterhuis", start: 9, end: 27, confidence: 0.99, detector: "bardsai:PERSON_NAME" },
      { type: "COMPANY", value: "Rabobank", start: 35, end: 43, confidence: 0.98, detector: "bardsai:ORGANIZATION_NAME" },
      { type: "ADDRESS", value: "Utrecht", start: 47, end: 54, confidence: 0.99, detector: "bardsai:LOCATION" },
    ];
    expect(kort(t, { taalmodel: ml, doccloakRegels: false })).toEqual([
      "PERSOON:Thijmen Oosterhuis",
      "ORGANISATIE:Rabobank",
      "PLAATS:Utrecht",
      "PERSOON:Oosterhuis",
    ]);
  });

  it("maskeert ook wat van een verliezende overlap overblijft", () => {
    const t = "Bel +31 6 5511 0891 2678 CO vandaag.";
    const s = new Sessie();
    const m = maskeerTekst(t, s);
    expect(m.tekst).not.toMatch(/\bCO\b/);
    expect(herstelTekst(m.tekst, s).tekst).toBe(t);
  });
});

describe("herstelTekst (soepel, zoals DocCloak.Core)", () => {
  const s = new Sessie();
  maskeerTekst("Mail omer@voorbeeld.nl of bel 06-12345678.", s);

  it("herkent meer vormen die een AI ervan maakt", () => {
    const r = herstelTekst("A: [EMAIL-1], B: **[EMAIL_1]**, C: `EMAIL_1`, D: [`EMAIL_1`], E: [EMAIL_1.]", s);
    expect(r.tekst).toBe(
      "A: omer@voorbeeld.nl, B: **omer@voorbeeld.nl**, C: `omer@voorbeeld.nl`, D: omer@voorbeeld.nl, E: omer@voorbeeld.nl",
    );
  });

  it("zet kaal in kleine letters niets terug (kan gewone tekst of code zijn)", () => {
    const r = herstelTekst("const email_1 = x;", s);
    expect(r.tekst).toBe("const email_1 = x;");
  });

  it("vindt placeholders binnen haken met meer tekst", () => {
    const r = herstelTekst("[EMAIL_1 en TELEFOON_1]", s);
    expect(r.tekst).toBe("[omer@voorbeeld.nl en 06-12345678]");
  });
});
