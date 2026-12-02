// Maakt fixtures/brief.txt: een nepbrief met precies 20 persoonsgegevens (acceptatiecriterium
// privacyfilter), plus een manifest met wat erin zit. Alles nep (Faker nl, vaste seed).
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { fakerNL as faker } from "@faker-js/faker";
import { metSpaties, nepBsn, nepIban, nepKenteken, nepKvk, nepPostcode, nepTelefoon } from "@privacy-lab/shared";

export const BRIEF_SEED = 20261201;
const hier = path.dirname(fileURLToPath(import.meta.url));
export const BRIEF_PAD = path.resolve(hier, "..", "brief.txt");
export const BRIEF_MANIFEST_PAD = path.resolve(hier, "..", "brief.manifest.json");

export interface BriefGegeven {
  type: string;
  waarde: string;
  /** true als alleen NER of de eigen woordenlijst dit kan vinden (namen, organisaties). */
  vraagtNer: boolean;
}

export function maakBrief(): { tekst: string; gegevens: BriefGegeven[] } {
  faker.seed(BRIEF_SEED);
  // Vaste referentiedatum: anders schuiven geboortedatums elke dag een dag op.
  faker.setDefaultRefDate(new Date(Date.UTC(2026, 10, 30, 12)));
  const vn1 = faker.person.firstName();
  const an1 = faker.person.lastName();
  const naam1 = `${vn1} ${an1}`;
  const naam2 = faker.person.fullName();
  const collega = faker.person.fullName();
  const arts = `${faker.person.firstName()} ${faker.person.lastName()}`;
  const bedrijf = faker.company.name();
  const mail1 = faker.internet.email({ firstName: vn1, lastName: an1, provider: "example.com" }).toLowerCase();
  const mail2 = faker.internet.email({ provider: "example.org" }).toLowerCase();
  const tel1 = nepTelefoon(faker);
  const tel2 = `06-${faker.string.numeric(8)}`;
  const tel3 = `+31 20 ${faker.string.numeric(3)} ${faker.string.numeric(4)}`;
  const bsn1 = nepBsn(faker);
  const bsn2 = nepBsn(faker);
  const iban1 = metSpaties(nepIban(faker));
  const iban2 = nepIban(faker);
  const straat = `${faker.location.street()} ${faker.number.int({ min: 1, max: 250 })}`;
  const pc1 = nepPostcode(faker);
  const pc2 = nepPostcode(faker);
  const kenteken = nepKenteken(faker);
  const kvk = nepKvk(faker);
  const gebdag = faker.date.birthdate({ mode: "age", min: 30, max: 70 });
  const geb = `${String(gebdag.getDate()).padStart(2, "0")}-${String(gebdag.getMonth() + 1).padStart(2, "0")}-${gebdag.getFullYear()}`;

  const tekst = `Beste ${naam1},

Naar aanleiding van ons gesprek van vorige week stuur ik je de gegevens voor het dossier.
Je bent geboren op ${geb} en woont op ${straat}, ${pc1}. Je BSN is ${bsn1}; dat van je partner ${naam2} is ${bsn2}.

De terugbetaling gaat naar ${iban1}. Als dat niet lukt, gebruiken we ${iban2}.
Je bent bereikbaar op ${tel1} en overdag op ${tel2}. Mail: ${mail1}.

Je werkgever, ${bedrijf} (KvK ${kvk}), heeft de verklaring gestuurd. Contact daar loopt via ${mail2} of ${tel3}.
De bedrijfsauto met kenteken ${kenteken} staat geregistreerd op het adres in ${pc2}.

Je huisarts ${arts} heeft de verwijzing doorgestuurd. Mijn collega ${collega} neemt het over als ik er niet ben.

Met vriendelijke groet,
de casemanager
`;

  const g = (type: string, waarde: string, vraagtNer = false): BriefGegeven => ({ type, waarde, vraagtNer });
  const gegevens = [
    g("PERSOON", naam1, true),
    g("DATUM", geb),
    g("ADRES", straat),
    g("POSTCODE", pc1),
    g("BSN", bsn1),
    g("PERSOON", naam2, true),
    g("BSN", bsn2),
    g("IBAN", iban1),
    g("IBAN", iban2),
    g("TELEFOON", tel1),
    g("TELEFOON", tel2),
    g("EMAIL", mail1),
    g("ORGANISATIE", bedrijf, true),
    g("KVK", kvk),
    g("EMAIL", mail2),
    g("TELEFOON", tel3),
    g("KENTEKEN", kenteken),
    g("POSTCODE", pc2),
    g("PERSOON", arts, true),
    g("PERSOON", collega, true),
  ];
  return { tekst, gegevens };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { tekst, gegevens } = maakBrief();
  await writeFile(BRIEF_PAD, tekst);
  await writeFile(BRIEF_MANIFEST_PAD, JSON.stringify({ seed: BRIEF_SEED, gegevens }, null, 2) + "\n");
  console.log(`Geschreven: ${BRIEF_PAD} (${gegevens.length} persoonsgegevens)`);
}
