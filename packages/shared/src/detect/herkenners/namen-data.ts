// Aanvullende namenlijsten bovenop die van Faker (nl). Faker mist veel oudere Nederlandse voornamen
// en heeft maar ~130 achternamen. Deze lijsten zijn met de hand samengesteld uit veelvoorkomende namen
// in Nederland, van verschillende herkomst. Geen echte personen: alleen losse voor- en achternamen.

export const EXTRA_VOORNAMEN = `
Aad Adrie Albert Alex Ali Anja Ank Anke Annemarie Annemieke Annet Annette Ans Arie Arjan Arjen Astrid Bart Bas Ben Bert Bianca
Carla Caroline Chantal Cor Corrie Dennis Dick Dirk Dolf Edwin Ellen Els Elly Erik Erwin Esther Ferry Frank Frans Freek Gerard
Gerda Gerrit Gert Gijs Greet Guus Hans Harm Harry Hein Henk Henny Herman Hennie Hilde Hugo Ilse Ina Ineke Ingrid Ine Inge Jacqueline
Jan Janneke Jeroen Joke Johan Johanna John Joop Jos Jose José Joost Karin Kees Klaas Koen Lia Lies Linda Loes Marcel Marga Margreet
Maria Marieke Marijke Marja Marjan Marjolein Mariska Martin Martijn Mieke Mirjam Monique Nel Nicole Noortje Paul Peter Petra Piet
Rene René Ria Richard Rien Rob Robert Rolf Ron Ronald Rudi Ruud Sandra Saskia Sietske Simone Sjaak Sjoerd Ton Toon Truus Vincent
Wendy Wilma Wim Willem Yvonne
Ahmed Ahmet Ayşe Aziz Bilal Burak Ceren Elif Emine Emre Esra Fatma Hakan Hamza Hasan Hatice Hüseyin Ibrahim Ilyas Kadir Khadija
Leyla Mehmet Meryem Mustafa Nadia Naima Nora Omar Özlem Rachid Said Samira Selin Soufiane Yasmina Yasmine Zeynep Zakaria
Anil Ashwin Deepa Ravi Priya Radjesh Sharmila Sunita Wei Mei-Lin Thanh Linh Anh Kofi Kwame Ama Abena Juan Carlos Lucía Sofía
`;

export const EXTRA_ACHTERNAMEN = `
Jong Jansen Janssen Vries Berg Dijk Bakker Visser Smit Meijer Boer Mulder Groot Bos Vos Peters Hendriks Leeuwen Dekker Brouwer Wit
Dijkstra Smits Graaf Meer Linden Kok Jacobs Haan Vermeulen Heuvel Veen Broek Bruijn Bruin Heijden Schouten Beek Willems Vliet Ven
Hoekstra Maas Verhoeven Koster Dam Wal Prins Blom Huisman Peeters Jonge Kuipers Post Kuiper Veenstra Kramer Brink Scholten Wijk
Postma Martens Vink Ridder Jonker Laan Wouters Lange Smeets Dongen Doorn Bosch Bosman Gerritsen Hermans Kok Koning Bruggen Hoek
Klein Wijngaarden Vos Timmermans Verbeek Sanders Hoogendoorn Bergman Bouwman Driessen Evers Groen Hofman Kooiman Lambregts
Yılmaz Yilmaz Kaya Demir Şahin Sahin Çelik Celik Yıldız Yildiz Öztürk Ozturk Aydın Aydin Arslan Doğan Dogan Koç Koc Kılıç Kilic
Amrani El Amrani Bouzid Benali Haddou Ouali Aziz Bakkali Tahiri Idrissi Mansouri Chaouch Ziani Boukhari
Pinas Doelwijt Ramdin Jagesar Mohan Singh Baldew Sewdien Nguyen Tran Le Pham Wong Chen Li Wang Zhang Lopez Garcia Rodriguez Mendes
`;

/** Tussenvoegsels; alleen in kleine letters herkend, behalve aan het begin van een naam na een signaalwoord. */
export const TUSSENVOEGSELS = new Set([
  "van", "de", "der", "den", "het", "ter", "ten", "te", "'t", "in", "op", "aan", "bij", "uit", "onder", "over", "voor",
  "da", "di", "do", "dos", "del", "della", "la", "le", "du", "des", "von", "zu", "el", "al", "bin", "ben", "abu", "ibn", "mc", "mac",
]);

/**
 * Woorden die ook als (voor)naam voorkomen maar in gewone tekst vaak met een hoofdletter staan:
 * maanden, dagen, en gewone woorden. Alleen staand worden ze niet als naam gezien; met een achternaam of
 * signaalwoord erbij wel ("Beste Roos," of "Roos de Wit").
 */
export const GEEN_LOSSE_NAAM = new Set(
  `Januari Februari Maart April Mei Juni Juli Augustus September Oktober November December
Maandag Dinsdag Woensdag Donderdag Vrijdag Zaterdag Zondag
Roos Mark Hoop Bloem Zon Storm Sterre Hemel Vos Bos Lente Winter Zomer Herfst Merel Fleur Jade Amber Iris Lotus Ruby Liv Sky May Pien
Rosa Dex Ties Noa Lieve Blijde Vera Lucht Zee Duin Berk Eik Linde Hazel Olijf Kers Bes Mus Uil Kraai Wolf Beer Leeuw Valk
Dean Jet Juul Lot Lux Max Puck Rik Sem Siem Teun Tijn Lynn Luna Nova Bo Do Fem Isa Ivy Kai Mila Nina Pip Saar Tess Vince Zoë
Ster Vlinder Engel Prins Koning Smit Bakker Visser Schipper Kok Mulder Boer Dekker Brouwer Kramer Kuiper Koster Ridder Groot Klein
Groen Wit Zwart Rood Blauw Geel Lange Jonge Haan
Ben Wil Will Mag Kan Zal Moet Gaat Kom Ga Zie Zeg Lees Kies Hoor Doe Sta Leg Zet Pak Hou Bel Mail`.split(/\s+/),
);

/** Woorden die direct vóór een naam staan. Hoofdletterongevoelig. */
export const SIGNAALWOORDEN = [
  "beste", "lieve", "hoi", "hallo", "hey", "hi", "dag", "dear", "hello",
  "geachte heer", "geachte mevrouw", "geachte", "beste heer", "beste mevrouw",
  "de heer", "meneer", "mevrouw", "mevr\\.?", "mw\\.?", "dhr\\.?", "mr\\.?", "mrs\\.?", "ms\\.?", "dr\\.?", "prof\\.?", "drs\\.?", "ir\\.?", "ing\\.?",
  "collega", "partner", "huisarts", "arts", "docent", "student", "leerling", "cliënt", "client", "patiënt", "patient", "klant",
  "manager", "leidinggevende", "teamleider", "contactpersoon", "begeleider", "coach", "mentor", "casemanager", "consulent",
  "zoon", "dochter", "moeder", "vader", "broer", "zus", "zwager", "schoonzus", "oom", "tante", "opa", "oma", "neef", "nicht", "vriend", "vriendin",
  "echtgenoot", "echtgenote", "man", "vrouw",
];

/** Afsluitingen waarna op de volgende regel een naam staat. */
export const AFSLUITERS = [
  "met vriendelijke groet", "vriendelijke groet", "vriendelijke groeten", "met hartelijke groet", "hartelijke groet", "hartelijke groeten",
  "groet", "groeten", "groetjes", "mvg", "m\\.v\\.g\\.", "liefs", "kind regards", "best regards", "regards", "cheers",
];

/** Woorden met een hoofdletter die geen achternaam zijn (zinsbegin, lidwoorden, voornaamwoorden). */
export const GEEN_ACHTERNAAM = new Set(
  "De Het Een Ik Jij Je Hij Zij Ze Wij We Jullie Hun Mijn Onze Uw Dit Dat Deze Die Er En Of Maar Want Dus Toen Als Op In Aan Met Voor Bij Naar Uit Om Tot Van Over Is Was Heeft Had Wordt Werd Kan Kon Zal Zou Moet Mag Wil Gaat Ging Komt Kwam Belt Belde Zegt Zei Ook Nog Niet Wel Al Toch".split(
    /\s+/,
  ),
);
