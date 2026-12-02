// Persoonsnamen zonder taalmodel: namenlijsten plus signaalwoorden.
//
// Hij vindt een naam als
//  - er een signaalwoord vóór staat ("Beste", "dhr.", "collega", "huisarts") of een afsluiting
//    ("Met vriendelijke groet,") op de regel erboven, of
//  - het eerste woord een bekende voornaam is.
// Daarna pakt hij de rest van de naam mee: tussenvoegsels en woorden met een hoofdletter, op dezelfde regel.
// Een losse voornaam krijgt lagere zekerheid; woorden die ook gewone woorden zijn (Roos, Mei, Storm) tellen
// alleen mee met een achternaam of signaalwoord erbij. Ongewone namen zonder signaal mist hij: daarvoor is
// de woordenlijst, of later het taalmodel.
import { nl } from "@faker-js/faker";
import type { Detectie, Herkenner } from "../types.js";
import { AFSLUITERS, EXTRA_ACHTERNAMEN, EXTRA_VOORNAMEN, GEEN_ACHTERNAAM, GEEN_LOSSE_NAAM, SIGNAALWOORDEN, TUSSENVOEGSELS } from "./namen-data.js";

const woorden = (s: string) => s.split(/\s+/).filter(Boolean);
const fakerVoornamen = (() => {
  const fn = (nl.person?.first_name ?? {}) as Record<string, string[]> | string[];
  return Array.isArray(fn) ? fn : Object.values(fn).flat();
})();
const fakerAchternamen = (() => {
  const ln = (nl.person?.last_name ?? {}) as Record<string, string[]> | string[];
  return (Array.isArray(ln) ? ln : Object.values(ln).flat()).map((n) => n.split(" ").pop()!);
})();

export const VOORNAMEN = new Set([...fakerVoornamen, ...woorden(EXTRA_VOORNAMEN)]);
export const ACHTERNAMEN = new Set([...fakerAchternamen, ...woorden(EXTRA_ACHTERNAMEN)]);

const TOKEN = /(?:\p{Lu}\.){1,4}|['’]t(?![\p{L}])|[\p{L}][\p{L}'’]*(?:-[\p{L}][\p{L}'’]*)*/gu;
/** Voorzetsels zijn alleen een tussenvoegsel als er een lidwoord volgt: "in 't Veld", "bij de Vaate", "uit den Bogaard". */
const VOORZETSELS = new Set(["in", "op", "aan", "bij", "uit", "onder", "over", "voor"]);
const LIDWOORDEN = new Set(["de", "den", "der", "het", "'t", "’t", "ter", "ten"]);
const SIGNAAL = new RegExp(`(?:^|[^\\p{L}])(?:${SIGNAALWOORDEN.join("|")})\\s+$`, "iu");
const AFSLUITING = new RegExp(`(?:^|\\n)[ \\t]*(?:${AFSLUITERS.join("|")})[ \\t]*[,.!]?[ \\t]*\\r?\\n[ \\t]*$`, "iu");

interface Tok {
  t: string;
  start: number;
  eind: number;
}

const hoofdletter = (t: string) => /^\p{Lu}/u.test(t);
const initialen = (t: string) => /^(?:\p{Lu}\.){1,4}$/u.test(t);

export const namenHerkenner: Herkenner = {
  naam: "namen",
  type: "PERSOON",
  vind(tekst) {
    const toks: Tok[] = [];
    for (const m of tekst.matchAll(TOKEN)) toks.push({ t: m[0], start: m.index, eind: m.index + m[0].length });
    const uit: Detectie[] = [];
    // Precies één spatie (of niets na initialen) tussen twee delen van dezelfde naam.
    const aansluitend = (a: Tok, b: Tok) => {
      const tussen = tekst.slice(a.eind, b.start);
      return tussen === " " || (initialen(a.t) && tussen === "");
    };

    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i]!;
      const ervoor = tekst.slice(Math.max(0, tok.start - 60), tok.start);
      const signaal = SIGNAAL.test(ervoor) || AFSLUITING.test(ervoor);
      const voornaam = VOORNAMEN.has(tok.t);
      const isTussen = TUSSENVOEGSELS.has(tok.t);

      let begint = false;
      if (signaal && (hoofdletter(tok.t) || initialen(tok.t) || isTussen) && !GEEN_ACHTERNAAM.has(tok.t)) begint = true;
      else if (voornaam) begint = true;
      else if (initialen(tok.t)) begint = true; // alleen geldig als er een bekende achternaam volgt, zie hieronder
      if (!begint) continue;

      // Naam uitbreiden: tussenvoegsels (alleen als er nog een naamdeel volgt) en woorden met een hoofdletter.
      let laatste = i;
      let j = i + 1;
      while (j < toks.length && aansluitend(toks[j - 1]!, toks[j]!)) {
        const n = toks[j]!;
        const volgend = toks[j + 1];
        if (VOORZETSELS.has(n.t) && !(volgend && LIDWOORDEN.has(volgend.t) && aansluitend(n, volgend))) break;
        if (TUSSENVOEGSELS.has(n.t) || LIDWOORDEN.has(n.t)) {
          j++;
          continue;
        }
        if (hoofdletter(n.t) && !GEEN_ACHTERNAAM.has(n.t) && !/^(Sr|Jr)$/i.test(n.t)) {
          laatste = j;
          j++;
          continue;
        }
        break;
      }
      // Tussenvoegsels zonder naamdeel erna horen er niet bij; een tussenvoegsel als eerste woord ook niet zonder vervolg.
      if (isTussen && laatste === i) continue;
      let eind = toks[laatste]!.eind;
      // Achtervoegsel Sr. / Jr.
      const achter = /^ (Sr|Jr|sr|jr)\./.exec(tekst.slice(eind, eind + 5));
      if (achter) eind += achter[0].length;

      const delen = toks.slice(i, laatste + 1).map((x) => x.t);
      const meerdelig = laatste > i;
      let zekerheid: number;
      let reden: string;
      if (signaal) {
        zekerheid = 0.9;
        reden = "naam na een aanspreekvorm of afsluiting";
      } else if (initialen(tok.t)) {
        if (!meerdelig || !ACHTERNAMEN.has(delen[delen.length - 1]!.split("-")[0]!)) continue;
        zekerheid = 0.8;
        reden = "initialen met een bekende achternaam";
      } else if (meerdelig) {
        zekerheid = 0.85;
        reden = "bekende voornaam met achternaam";
      } else {
        if (GEEN_LOSSE_NAAM.has(tok.t)) continue;
        zekerheid = 0.6;
        reden = "bekende voornaam";
      }

      uit.push({
        type: "PERSOON",
        start: tok.start,
        eind,
        tekst: tekst.slice(tok.start, eind),
        genormaliseerd: tekst.slice(tok.start, eind).replace(/\s+/g, " ").toLowerCase(),
        zekerheid,
        bron: "regex",
        reden,
      });
      i = laatste;
    }
    return uit;
  },
};
