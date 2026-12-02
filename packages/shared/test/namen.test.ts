// Namenherkenner zonder taalmodel: namenlijsten plus signaalwoorden ("Beste", "dhr.", "collega", "Met vriendelijke groet").
import { describe, expect, it } from "vitest";
import { detecteer, namenHerkenner } from "../src/detect/index.js";

const namen = (s: string) => namenHerkenner.vind(s).map((d) => d.tekst);

describe("namenherkenner: vindt namen", () => {
  it.each([
    ["Beste Ingrid Bakker, dank voor je mail.", ["Ingrid Bakker"]],
    ["Hoi Sanne, zullen we morgen bellen?", ["Sanne"]],
    ["Daan en Fatima kwamen samen binnen.", ["Daan", "Fatima"]],
    ["Ik sprak gisteren met Henk de Jong over het plan.", ["Henk de Jong"]],
    ["Volgens dhr. Jansen klopt het niet.", ["Jansen"]],
    ["Mevrouw El Amrani belt terug.", ["El Amrani"]],
    ["Mijn collega Neeltje Bosch Sr. neemt het over.", ["Neeltje Bosch Sr."]],
    ["Je partner Oskar van der Heijden tekende ook.", ["Oskar van der Heijden"]],
    ["Het verslag is van Ayşe Yılmaz en Youssef Bouzid.", ["Ayşe Yılmaz", "Youssef Bouzid"]],
    ["Wilma Bakker-de Groot was er ook.", ["Wilma Bakker-de Groot"]],
    ["Met vriendelijke groet,\nJ.P. de Vries", ["J.P. de Vries"]],
    ["Groetjes,\nMarieke", ["Marieke"]],
    ["Geachte heer Visser,", ["Visser"]],
    ["Ik zag Sanne bij Rabobank in Utrecht.", ["Sanne"]],
    ["Hans in 't Veld en Kees bij de Vaate.", ["Hans in 't Veld", "Kees bij de Vaate"]],
    ["De huisarts Mirthe van Doorn stuurde een verwijzing.", ["Mirthe van Doorn"]],
  ])("%s", (tekst, verwacht) => {
    expect(namen(tekst)).toEqual(verwacht);
  });

  it("geeft een losse voornaam lagere zekerheid dan een volledige naam", () => {
    const [los] = namenHerkenner.vind("Gisteren belde Sanne nog.");
    const [vol] = namenHerkenner.vind("Gisteren belde Sanne de Wit nog.");
    expect(los!.zekerheid).toBeLessThan(vol!.zekerheid);
    expect(los!.type).toBe("PERSOON");
  });
});

describe("namenherkenner: laat gewone woorden liggen", () => {
  it.each([
    "De roos bloeit in mei.",
    "In Mei gaan we naar zee.",
    "Op Maandag vergaderen we.",
    "Het Bos ligt achter het huis.",
    "Hoop doet leven.",
    "Storm en regen in het hele land.",
    "Hoofdstuk Drie gaat over Amsterdam.",
    "Dit is een gewone zin zonder namen erin, over bakkers en visserij.",
    "Met vriendelijke groet,\nhet team",
    "Ben je er morgen?",
    "Wil je even bellen?",
  ])("%s", (tekst) => {
    expect(namen(tekst)).toEqual([]);
  });
});

describe("namen in detecteer()", () => {
  it("staan standaard aan en kunnen uit", () => {
    expect(detecteer("Beste Ingrid Bakker, bel 06-12345678.").map((d) => d.type)).toEqual(["PERSOON", "TELEFOON"]);
    expect(detecteer("Beste Ingrid Bakker, bel 06-12345678.", { uit: ["PERSOON"] }).map((d) => d.type)).toEqual(["TELEFOON"]);
  });

  it("een straat met een naam erin blijft een adres", () => {
    expect(detecteer("Ik woon op de Ingrid Bakkerstraat 12.").map((d) => d.type)).not.toContain("PERSOON");
  });
});
