import { addUniqueSurnames, type AnswerEntry } from '../../shared/answers';
import type { CategoryId } from '../../shared/types';
import { COUNTRIES, COUNTRIES_WITH_CAPITAL, listCountryNames, normalizeLetter, speaksLanguage, toCapitalEntry, type Country, type StatKey } from './countries';
import { US_STATES } from './places';
import { COUNTRY_SETS } from './sets';
import { addNorwegianAnswerAliases } from './norwegian';

export interface PointlessAnswer extends AnswerEntry {
  /** English Wikipedia titles to try in order; the first real article is used for page views. */
  titles: string[];
  flagCode?: string;
}

export interface PointlessQuestion {
  id: string;
  prompt: string;
  answers: PointlessAnswer[];
}

export interface PointlessTopic {
  id: string;
  title: string;
  category: CategoryId;
  questions: PointlessQuestion[];
}

/**
 * Lines are `name;alt;alt|Wikipedia title`. Without a title, `name + suffix` is tried
 * for each suffix and then the bare name.
 */
function createQuestion(id: string, prompt: string, suffixes: string[], text: string): PointlessQuestion {
  const answers = text
    .trim()
    .split('\n')
    .map((line) => {
      const [namePart, title] = line.split('|').map((s) => s.trim());
      const names = namePart.split(';').map((s) => s.trim());
      return { id: names[0], names, titles: title ? [title] : [...suffixes.map((s) => names[0] + s), names[0]] };
    });
  return { id, prompt, answers: addNorwegianAnswerAliases(answers, id) };
}

function acceptUniqueSurnames(question: PointlessQuestion): PointlessQuestion {
  return { ...question, answers: addUniqueSurnames(question.answers) };
}

/** Countries whose short name is not their article title. */
const COUNTRY_TITLES: Record<string, string> = { cg: 'Republic of the Congo', cd: 'Democratic Republic of the Congo' };

function toCountryAnswer(country: Country): PointlessAnswer {
  const titles = COUNTRY_TITLES[country.code] ? [COUNTRY_TITLES[country.code]] : [`${country.name} (country)`, country.name];
  return { id: country.code, names: listCountryNames(country), titles, flagCode: country.code };
}

function createCountryQuestion(id: string, prompt: string, test: (c: Country) => boolean): PointlessQuestion {
  return { id, prompt, answers: COUNTRIES.filter((c) => c.unMember && test(c)).map(toCountryAnswer) };
}

function createCapitalQuestion(id: string, prompt: string, test: (c: Country) => boolean): PointlessQuestion {
  const answers = COUNTRIES_WITH_CAPITAL.filter((c) => c.unMember && test(c)).map((c) => ({
    ...toCapitalEntry(c),
    titles: [`${c.capital}, ${c.name}`, c.capital!],
    flagCode: c.code,
  }));
  return { id, prompt, answers };
}

function createProducerQuestion(stat: StatKey, count: number, prompt: string): PointlessQuestion {
  const top = COUNTRIES.filter((c) => (c.stats[stat] ?? 0) > 0)
    .sort((a, b) => b.stats[stat]! - a.stats[stat]!)
    .slice(0, count);
  return { id: `${stat}Producers`, prompt, answers: top.map(toCountryAnswer) };
}

const setCodes = (id: string) => new Set(COUNTRY_SETS.find((s) => s.id === id)!.codes);
const startsWith = (letter: string) => (c: Country) => normalizeLetter(c.name) === letter.toLowerCase();

const GEOGRAPHY: PointlessQuestion[] = [
  createCountryQuestion('europe', 'Name a country in Europe', (c) => c.continent === 'Europe'),
  createCountryQuestion('africa', 'Name a country in Africa', (c) => c.continent === 'Africa'),
  createCountryQuestion('asia', 'Name a country in Asia', (c) => c.continent === 'Asia'),
  createCountryQuestion('americas', 'Name a country in North, Central or South America', (c) => c.continent === 'North America' || c.continent === 'South America'),
  createCountryQuestion('oceania', 'Name a country in Oceania', (c) => c.continent === 'Oceania'),
  createCountryQuestion('landlocked', 'Name a landlocked country', (c) => c.landlocked),
  createCountryQuestion('spanish', 'Name a country where Spanish is an official language', (c) => speaksLanguage(c, 'Spanish')),
  createCountryQuestion('french', 'Name a country where French is an official language', (c) => speaksLanguage(c, 'French')),
  createCountryQuestion('arabic', 'Name a country where Arabic is an official language', (c) => speaksLanguage(c, 'Arabic')),
  createCountryQuestion('eu', 'Name a member of the European Union', (c) => setCodes('eu').has(c.code)),
  createCountryQuestion('nato', 'Name a member of NATO', (c) => setCodes('nato').has(c.code)),
  createCountryQuestion('letterB', 'Name a country beginning with B', startsWith('B')),
  createCountryQuestion('letterM', 'Name a country beginning with M', startsWith('M')),
  createCountryQuestion('letterS', 'Name a country beginning with S', startsWith('S')),
  createCountryQuestion('letterC', 'Name a country beginning with C', startsWith('C')),
  createCapitalQuestion('capitalsEurope', 'Name a capital city in Europe', (c) => c.continent === 'Europe'),
  createCapitalQuestion('capitalsAfrica', 'Name a capital city in Africa', (c) => c.continent === 'Africa'),
  createCapitalQuestion('capitalsAsia', 'Name a capital city in Asia', (c) => c.continent === 'Asia'),
  createCapitalQuestion('capitalsAmericas', 'Name a capital city in the Americas', (c) => c.continent === 'North America' || c.continent === 'South America'),
  {
    id: 'usStates',
    prompt: 'Name a US state',
    answers: US_STATES.map((s) => ({ id: s.name, names: [s.name], titles: [`${s.name} (U.S. state)`, s.name] })),
  },
  createQuestion(
    'islands',
    'Name one of the 30 largest islands in the world',
    [],
    `
Greenland
New Guinea
Borneo
Madagascar
Baffin Island;Baffin
Sumatra
Honshu;Honshū
Victoria Island|Victoria Island (Canada)
Great Britain;Britain
Ellesmere Island;Ellesmere
Sulawesi;Celebes
South Island
Java
North Island
Luzon
Newfoundland|Newfoundland (island)
Cuba
Iceland
Mindanao
Ireland|Ireland
Hokkaido;Hokkaidō
Sakhalin
Hispaniola
Banks Island
Sri Lanka
Tasmania
Devon Island
Alexander Island
Tierra del Fuego;Isla Grande de Tierra del Fuego|Isla Grande de Tierra del Fuego
Severny Island
`,
  ),
];

const SCIENCE: PointlessQuestion[] = [
  createQuestion(
    'elements',
    'Name a chemical element',
    [' (element)'],
    `
Hydrogen
Helium
Lithium
Beryllium
Boron
Carbon
Nitrogen
Oxygen
Fluorine
Neon
Sodium
Magnesium
Aluminium;Aluminum
Silicon
Phosphorus
Sulfur;Sulphur
Chlorine
Argon
Potassium
Calcium
Scandium
Titanium
Vanadium
Chromium
Manganese
Iron
Cobalt
Nickel
Copper
Zinc
Gallium
Germanium
Arsenic
Selenium
Bromine
Krypton
Rubidium
Strontium
Yttrium
Zirconium
Niobium
Molybdenum
Technetium
Ruthenium
Rhodium
Palladium
Silver
Cadmium
Indium
Tin
Antimony
Tellurium
Iodine
Xenon
Caesium;Cesium
Barium
Lanthanum
Cerium
Praseodymium
Neodymium
Promethium
Samarium
Europium
Gadolinium
Terbium
Dysprosium
Holmium
Erbium
Thulium
Ytterbium
Lutetium
Hafnium
Tantalum
Tungsten;Wolfram
Rhenium
Osmium
Iridium
Platinum
Gold
Mercury
Thallium
Lead
Bismuth
Polonium
Astatine
Radon
Francium
Radium
Actinium
Thorium
Protactinium
Uranium
Neptunium
Plutonium
Americium
Curium
Berkelium
Californium
Einsteinium
Fermium
Mendelevium
Nobelium
Lawrencium
Rutherfordium
Dubnium
Seaborgium
Bohrium
Hassium
Meitnerium
Darmstadtium
Roentgenium
Copernicium
Nihonium
Flerovium
Moscovium
Livermorium
Tennessine
Oganesson
`,
  ),
  createQuestion(
    'moons',
    'Name a moon of a planet in our Solar System',
    [' (moon)'],
    `
The Moon;Moon;Luna|Moon
Phobos
Deimos
Io
Europa
Ganymede
Callisto
Amalthea
Himalia
Titan
Enceladus
Mimas
Tethys
Dione
Rhea
Hyperion
Iapetus
Phoebe
Pan
Miranda
Ariel
Umbriel
Titania
Oberon
Puck
Triton
Nereid
Proteus
`,
  ),
  createQuestion(
    'bones',
    'Name a bone in the human body',
    [' (bone)', ' bone'],
    `
Femur;Thigh bone
Tibia;Shin bone
Fibula
Patella;Kneecap
Humerus
Radius
Ulna
Clavicle;Collarbone
Scapula;Shoulder blade
Sternum;Breastbone
Rib;Ribs|Rib cage
Skull;Cranium
Mandible;Jawbone;Jaw
Maxilla
Vertebra;Vertebrae
Sacrum
Coccyx;Tailbone
Pelvis;Hip bone|Hip bone
Stapes;Stirrup
Incus;Anvil
Malleus;Hammer
Hyoid
Talus;Ankle bone
Calcaneus;Heel bone
Navicular
Cuboid
Cuneiform
Metatarsal;Metatarsals|Metatarsal bones
Metacarpal;Metacarpals|Metacarpal bones
Phalanx;Phalanges|Phalanx bone
Scaphoid
Lunate
Trapezium
Hamate
Pisiform
Frontal
Parietal
Occipital
Temporal
Sphenoid
Ethmoid
Zygomatic;Cheekbone
Nasal
Vomer
Atlas|Atlas (anatomy)
Axis|Axis (anatomy)
`,
  ),
  createQuestion(
    'constellations',
    'Name a constellation',
    [' (constellation)'],
    `
Aries
Taurus
Gemini
Cancer
Leo
Virgo
Libra
Scorpius;Scorpio
Sagittarius
Capricornus;Capricorn
Aquarius
Pisces
Orion
Ursa Major;Great Bear
Ursa Minor;Little Bear
Cassiopeia
Cygnus;Swan
Lyra
Aquila
Draco
Andromeda
Perseus
Pegasus
Cepheus
Hercules
Boötes;Bootes
Auriga
Canis Major
Canis Minor
Centaurus
Crux;Southern Cross
Corona Borealis
Corona Australis
Ophiuchus
Serpens
Hydra
Lepus
Monoceros
Eridanus
Carina
Vela
Puppis
Phoenix
Pavo
Tucana
Grus
Columba
Delphinus
Sagitta
Vulpecula
Camelopardalis
Lynx
Leo Minor
Coma Berenices
Triangulum
Cetus
`,
  ),
  createQuestion(
    'siUnits',
    'Name an SI base or derived unit',
    [' (unit)'],
    `
Metre;Meter
Kilogram
Second|Second
Ampere
Kelvin
Mole
Candela
Radian
Steradian
Hertz
Newton
Pascal
Joule
Watt
Coulomb
Volt
Farad
Ohm
Siemens
Weber
Tesla
Henry
Degree Celsius;Celsius|Celsius
Lumen
Lux
Becquerel
Gray
Sievert
Katal
`,
  ),
];

const NATURE: PointlessQuestion[] = [
  createQuestion(
    'wildCats',
    'Name a species of wild cat',
    [],
    `
Lion
Tiger
Leopard;Panther
Jaguar
Snow leopard
Clouded leopard
Sunda clouded leopard
Cheetah
Cougar;Puma;Mountain lion
Jaguarundi
Eurasian lynx;Lynx
Canada lynx
Iberian lynx
Bobcat
Caracal
Serval
Ocelot
Margay
Geoffroy's cat
Kodkod
Pampas cat
Andean mountain cat
African golden cat
Asian golden cat
Bay cat
Marbled cat
Leopard cat
Fishing cat
Flat-headed cat
Rusty-spotted cat
Pallas's cat;Manul
Black-footed cat
Jungle cat
Sand cat
Chinese mountain cat
European wildcat;Wildcat
African wildcat
`,
  ),
  createQuestion(
    'penguins',
    'Name a species of penguin',
    [],
    `
Emperor penguin;Emperor
King penguin;King
Adélie penguin;Adelie penguin;Adélie
Chinstrap penguin;Chinstrap
Gentoo penguin;Gentoo
Little penguin;Fairy penguin;Little blue penguin
Galápagos penguin;Galapagos penguin
Humboldt penguin
African penguin;Jackass penguin
Magellanic penguin
Macaroni penguin
Rockhopper penguin;Southern rockhopper penguin|Southern rockhopper penguin
Royal penguin
Fiordland penguin
Snares penguin
Erect-crested penguin
Yellow-eyed penguin
`,
  ),
  createQuestion(
    'bears',
    'Name a species of bear',
    [],
    `
Brown bear;Grizzly bear;Grizzly
Polar bear
American black bear;Black bear
Asian black bear;Moon bear
Giant panda;Panda
Sloth bear
Sun bear
Spectacled bear;Andean bear
`,
  ),
  createQuestion(
    'eightThousanders',
    'Name one of the 14 mountains over 8000 metres',
    [],
    `
Mount Everest;Everest
K2
Kangchenjunga
Lhotse
Makalu
Cho Oyu
Dhaulagiri
Manaslu
Nanga Parbat
Annapurna
Gasherbrum I
Broad Peak
Gasherbrum II
Shishapangma
`,
  ),
];

const CULTURE: PointlessQuestion[] = [
  createQuestion(
    'shakespeare',
    'Name a play by William Shakespeare',
    [' (play)'],
    `
Hamlet
Macbeth
Othello
King Lear
Romeo and Juliet
A Midsummer Night's Dream
The Tempest
Twelfth Night
Much Ado About Nothing
The Merchant of Venice
Julius Caesar
Antony and Cleopatra
Richard III
Richard II
Henry V
Henry IV, Part 1|Henry IV, Part 1
Henry VI, Part 1|Henry VI, Part 1
Henry VIII
King John
As You Like It
The Taming of the Shrew
The Winter's Tale
Coriolanus
Titus Andronicus
Timon of Athens
Cymbeline
Pericles, Prince of Tyre;Pericles
Measure for Measure
All's Well That Ends Well
The Comedy of Errors
Love's Labour's Lost
The Two Gentlemen of Verona
The Merry Wives of Windsor
Troilus and Cressida
The Two Noble Kinsmen
`,
  ),
  createQuestion(
    'bond',
    'Name an official James Bond film',
    [' (film)'],
    `
Dr. No;Dr No
From Russia with Love
Goldfinger
Thunderball
You Only Live Twice
On Her Majesty's Secret Service
Diamonds Are Forever
Live and Let Die
The Man with the Golden Gun
The Spy Who Loved Me
Moonraker
For Your Eyes Only
Octopussy
A View to a Kill
The Living Daylights
Licence to Kill;License to Kill
GoldenEye
Tomorrow Never Dies
The World Is Not Enough
Die Another Day
Casino Royale|Casino Royale (2006 film)
Quantum of Solace
Skyfall
Spectre|Spectre (2015 film)
No Time to Die
`,
  ),
  createQuestion(
    'pixar',
    'Name a Pixar feature film',
    [],
    `
Toy Story
A Bug's Life
Toy Story 2
Monsters, Inc.;Monsters Inc
Finding Nemo
The Incredibles
Cars|Cars (film)
Ratatouille|Ratatouille (film)
WALL-E;Wall-E
Up|Up (2009 film)
Toy Story 3
Cars 2
Brave|Brave (2012 film)
Monsters University
Inside Out|Inside Out (2015 film)
The Good Dinosaur
Finding Dory
Cars 3
Coco|Coco (2017 film)
Incredibles 2
Toy Story 4
Onward|Onward (film)
Soul|Soul (2020 film)
Luca|Luca (2021 film)
Turning Red
Lightyear|Lightyear (film)
Elemental|Elemental (2023 film)
Inside Out 2
Elio|Elio (film)
`,
  ),
  createQuestion(
    'dickens',
    'Name a novel by Charles Dickens',
    [' (novel)'],
    `
Oliver Twist
Great Expectations
A Christmas Carol
David Copperfield
Bleak House
A Tale of Two Cities
Hard Times
Little Dorrit
Nicholas Nickleby
The Pickwick Papers
Dombey and Son
Our Mutual Friend
The Old Curiosity Shop
Martin Chuzzlewit
Barnaby Rudge
The Mystery of Edwin Drood
`,
  ),
  createQuestion(
    'ibsen',
    'Name a play by Henrik Ibsen',
    [' (play)'],
    `
Peer Gynt
A Doll's House
Hedda Gabler
Ghosts
An Enemy of the People
The Wild Duck
Brand
The Master Builder
Rosmersholm
The Lady from the Sea
John Gabriel Borkman
Little Eyolf
When We Dead Awaken
Pillars of Society
The Pretenders
Emperor and Galilean
Lady Inger of Østeraad;Lady Inger;Lady Inger of Ostrat|Lady Inger of Ostrat
Catilina;Catiline
The Feast at Solhaug
Love's Comedy
The Vikings at Helgeland
`,
  ),
  createQuestion(
    'disney',
    'Name a Walt Disney Animation Studios feature film',
    [],
    `
Snow White and the Seven Dwarfs;Snow White|Snow White and the Seven Dwarfs (1937 film)
Pinocchio|Pinocchio (1940 film)
Fantasia|Fantasia (1940 film)
Dumbo
Bambi
Cinderella|Cinderella (1950 film)
Alice in Wonderland|Alice in Wonderland (1951 film)
Peter Pan|Peter Pan (1953 film)
Lady and the Tramp
Sleeping Beauty|Sleeping Beauty (1959 film)
One Hundred and One Dalmatians;101 Dalmatians
The Sword in the Stone|The Sword in the Stone (1963 film)
The Jungle Book|The Jungle Book (1967 film)
The Aristocats
Robin Hood|Robin Hood (1973 film)
The Rescuers
The Fox and the Hound
The Little Mermaid|The Little Mermaid (1989 film)
Beauty and the Beast|Beauty and the Beast (1991 film)
Aladdin|Aladdin (1992 Disney film)
The Lion King
Pocahontas|Pocahontas (1995 film)
The Hunchback of Notre Dame|The Hunchback of Notre Dame (1996 film)
Hercules|Hercules (1997 film)
Mulan|Mulan (1998 film)
Tarzan|Tarzan (1999 film)
The Emperor's New Groove
Lilo & Stitch;Lilo and Stitch
Bolt|Bolt (2008 film)
The Princess and the Frog
Tangled
Wreck-It Ralph
Frozen|Frozen (2013 film)
Big Hero 6|Big Hero 6 (film)
Zootopia;Zootropolis
Moana|Moana (2016 film)
Frozen II;Frozen 2
Encanto
Wish|Wish (film)
Moana 2
`,
  ),
];

const MUSIC: PointlessQuestion[] = [
  createQuestion(
    'beatlesNumberOnes',
    'Name a Beatles single that reached number one in the UK',
    [' (Beatles song)', ' (song)'],
    `
Please Please Me
From Me to You
She Loves You
I Want to Hold Your Hand
Can't Buy Me Love
A Hard Day's Night
I Feel Fine
Ticket to Ride
Help!;Help
Day Tripper
We Can Work It Out
Paperback Writer
Yellow Submarine
Eleanor Rigby
All You Need Is Love
Hello, Goodbye;Hello Goodbye
Lady Madonna
Hey Jude
Get Back
The Ballad of John and Yoko
`,
  ),
  createQuestion(
    'abbaGold',
    'Name a song on ABBA Gold',
    [' (ABBA song)', ' (song)'],
    `
Dancing Queen
Knowing Me, Knowing You;Knowing Me Knowing You
Take a Chance on Me
Mamma Mia
Lay All Your Love on Me
Super Trouper
I Have a Dream
The Winner Takes It All
Money, Money, Money;Money Money Money
SOS
Chiquitita
Fernando
Voulez-Vous
Gimme! Gimme! Gimme! (A Man After Midnight);Gimme Gimme Gimme
Does Your Mother Know
One of Us
The Name of the Game
Thank You for the Music
Waterloo
`,
  ),
  createQuestion(
    'queenHits',
    "Name a song on Queen's first Greatest Hits album",
    [' (Queen song)', ' (song)'],
    `
Bohemian Rhapsody
Another One Bites the Dust
Killer Queen
Fat Bottomed Girls
Bicycle Race
You're My Best Friend
Don't Stop Me Now
Save Me
Crazy Little Thing Called Love
Somebody to Love
Now I'm Here
Good Old-Fashioned Lover Boy
Play the Game
Flash
Seven Seas of Rhye
We Will Rock You
We Are the Champions
`,
  ),
  createQuestion(
    'lloydWebber',
    'Name a musical by Andrew Lloyd Webber',
    [' (musical)'],
    `
Joseph and the Amazing Technicolor Dreamcoat;Joseph
Jesus Christ Superstar
Evita
Cats
Starlight Express
The Phantom of the Opera;Phantom of the Opera|The Phantom of the Opera (1986 musical)
Aspects of Love
Sunset Boulevard
Whistle Down the Wind
The Beautiful Game
The Woman in White
Love Never Dies
School of Rock
Cinderella|Cinderella (Lloyd Webber musical)
By Jeeves
Tell Me on a Sunday
Song and Dance
Stephen Ward
The Likes of Us
Bad Cinderella
`,
  ),
  createQuestion(
    'eurovision',
    'Name a country that has won Eurovision',
    [' in the Eurovision Song Contest'],
    `
Ireland
Sweden
Luxembourg
France
United Kingdom;UK;Britain
Netherlands;Holland
Israel
Norway
Denmark
Italy
Spain
Switzerland
Germany
Monaco
Austria
Ukraine
Serbia
Finland
Greece
Russia
Azerbaijan
Turkey
Latvia
Estonia
Belgium
Yugoslavia
Portugal
`,
  ),
  createQuestion(
    'orchestra',
    'Name an instrument in a symphony orchestra',
    [' (instrument)', ' (musical instrument)'],
    `
Violin
Viola
Cello
Double bass;Bass
Harp
Flute
Piccolo
Oboe
Cor anglais;English horn
Clarinet
Bass clarinet
Bassoon
Contrabassoon
French horn;Horn
Trumpet
Trombone
Tuba
Timpani;Kettledrum
Snare drum
Bass drum
Cymbal;Cymbals
Triangle
Xylophone
Glockenspiel
Celesta
Tubular bells
Piano
Organ|Pipe organ
Tambourine
Castanets
Gong
Marimba
Vibraphone
Saxophone
`,
  ),
];

const SPORT: PointlessQuestion[] = [
  acceptUniqueSurnames(createQuestion(
    'f1Champions',
    'Name a Formula One world champion',
    [' (racing driver)'],
    `
Giuseppe Farina;Nino Farina
Juan Manuel Fangio;Fangio
Alberto Ascari
Mike Hawthorn
Jack Brabham
Phil Hill
Graham Hill
Jim Clark
John Surtees
Denny Hulme
Jackie Stewart
Jochen Rindt
Emerson Fittipaldi
Niki Lauda
James Hunt
Mario Andretti
Jody Scheckter
Alan Jones
Nelson Piquet
Keke Rosberg
Alain Prost
Ayrton Senna
Nigel Mansell
Michael Schumacher
Damon Hill
Jacques Villeneuve
Mika Häkkinen;Mika Hakkinen
Fernando Alonso
Kimi Räikkönen;Kimi Raikkonen
Lewis Hamilton
Jenson Button
Sebastian Vettel
Nico Rosberg
Max Verstappen
Lando Norris
`,
  )),
  acceptUniqueSurnames(createQuestion(
    'ballonDor',
    "Name a man who has won the Ballon d'Or",
    [],
    `
Stanley Matthews
Alfredo Di Stéfano;Alfredo Di Stefano
Raymond Kopa
Luis Suárez Miramontes;Luis Suárez;Luis Suarez
Omar Sívori;Omar Sivori
Josef Masopust
Lev Yashin
Denis Law
Eusébio;Eusebio
Bobby Charlton
Flórián Albert
George Best
Gianni Rivera
Gerd Müller;Gerd Muller
Johan Cruyff
Franz Beckenbauer
Oleg Blokhin
Allan Simonsen
Kevin Keegan
Karl-Heinz Rummenigge
Paolo Rossi
Michel Platini
Igor Belanov
Ruud Gullit
Marco van Basten
Lothar Matthäus;Lothar Matthaus
Jean-Pierre Papin
Roberto Baggio
Hristo Stoichkov
George Weah
Matthias Sammer
Ronaldo;Ronaldo Nazário|Ronaldo (Brazilian footballer)
Zinedine Zidane;Zidane
Rivaldo
Luís Figo;Luis Figo
Michael Owen
Pavel Nedvěd;Pavel Nedved
Andriy Shevchenko
Fabio Cannavaro
Kaká;Kaka
Cristiano Ronaldo
Lionel Messi;Messi
Luka Modrić;Luka Modric
Karim Benzema
Rodri|Rodri (footballer, born 1996)
Ousmane Dembélé;Ousmane Dembele
`,
  )),
  acceptUniqueSurnames(createQuestion(
    'grandSlam',
    'Name a man who has won a Grand Slam singles title since 1990',
    [' (tennis)'],
    `
Ivan Lendl
Andrés Gómez;Andres Gomez
Stefan Edberg
Pete Sampras
Boris Becker
Michael Stich
Jim Courier
Andre Agassi
Sergi Bruguera
Thomas Muster
Richard Krajicek
Yevgeny Kafelnikov
Gustavo Kuerten
Patrick Rafter
Petr Korda
Carlos Moyá;Carlos Moya
Marat Safin
Goran Ivanišević;Goran Ivanisevic
Lleyton Hewitt
Thomas Johansson
Albert Costa
Juan Carlos Ferrero
Andy Roddick
Roger Federer
Gastón Gaudio;Gaston Gaudio
Rafael Nadal
Novak Djokovic
Juan Martín del Potro;Juan Martin del Potro;Del Potro
Andy Murray
Stan Wawrinka
Marin Čilić;Marin Cilic
Dominic Thiem
Daniil Medvedev
Carlos Alcaraz
Jannik Sinner
`,
  )),
  createQuestion(
    'summerSports',
    'Name a sport at the 2024 Summer Olympics',
    [' (sport)'],
    `
Archery
Artistic swimming;Synchronised swimming
Athletics;Track and field
Badminton
Basketball
Beach volleyball
Boxing
Breaking;Breakdancing|Breakdancing
Canoeing;Kayaking;Canoe
Cycling;BMX
Diving
Equestrian;Horse riding;Dressage;Show jumping|Equestrian sports
Fencing
Field hockey;Hockey
Football;Soccer|Association football
Golf
Gymnastics
Handball
Judo
Modern pentathlon
Rowing
Rugby sevens;Rugby
Sailing
Shooting|Shooting sports
Skateboarding
Sport climbing;Climbing
Surfing
Swimming
Table tennis;Ping pong
Taekwondo
Tennis
Trampolining;Trampoline
Triathlon
Volleyball
Water polo
Weightlifting|Olympic weightlifting
Wrestling
`,
  ),
  createQuestion(
    'winterSports',
    'Name a sport at the Winter Olympics',
    [' (sport)'],
    `
Alpine skiing;Downhill;Slalom
Cross-country skiing
Ski jumping
Nordic combined
Biathlon
Freestyle skiing
Snowboarding
Figure skating
Speed skating
Short track speed skating;Short track|Short-track speed skating
Ice hockey
Curling
Bobsleigh;Bobsled
Luge
Skeleton
Ski mountaineering
`,
  ),
  createQuestion(
    'premierLeague',
    'Name a club that has played in the Premier League',
    [' F.C.'],
    `
Arsenal
Aston Villa;Villa
Barnsley
Birmingham City
Blackburn Rovers;Blackburn
Blackpool
Bolton Wanderers;Bolton
Bournemouth|A.F.C. Bournemouth
Bradford City
Brentford
Brighton & Hove Albion;Brighton
Burnley
Cardiff City
Charlton Athletic;Charlton
Chelsea
Coventry City
Crystal Palace
Derby County
Everton
Fulham
Huddersfield Town
Hull City
Ipswich Town
Leeds United;Leeds
Leicester City;Leicester
Liverpool
Luton Town
Manchester City;Man City
Manchester United;Man United;Man Utd
Middlesbrough
Newcastle United;Newcastle
Norwich City
Nottingham Forest
Oldham Athletic
Portsmouth
Queens Park Rangers;QPR
Reading
Sheffield United
Sheffield Wednesday
Southampton
Stoke City
Sunderland
Swansea City
Swindon Town
Tottenham Hotspur;Tottenham;Spurs
Watford
West Bromwich Albion;West Brom
West Ham United;West Ham
Wigan Athletic;Wigan
Wimbledon
Wolverhampton Wanderers;Wolves
`,
  ),
];

const FOOD: PointlessQuestion[] = [
  createProducerQuestion('coffee', 20, 'Name one of the 20 biggest coffee-producing countries'),
  createProducerQuestion('cocoa', 15, 'Name one of the 15 biggest cocoa-producing countries'),
  createProducerQuestion('bananas', 20, 'Name one of the 20 biggest banana-producing countries'),
  createProducerQuestion('wine', 20, 'Name one of the 20 biggest wine-producing countries'),
  createQuestion(
    'pasta',
    'Name a type of Italian pasta',
    [' (pasta)'],
    `
Spaghetti
Penne
Fusilli
Farfalle
Linguine
Fettuccine
Tagliatelle
Rigatoni
Macaroni
Lasagne;Lasagna
Ravioli
Tortellini
Cannelloni
Orzo
Gnocchi
Pappardelle
Conchiglie;Shells
Orecchiette
Ziti
Bucatini
Vermicelli
Cavatappi
Capellini;Angel hair
Ditalini
Paccheri
Agnolotti
Trofie
Strozzapreti
Gemelli
Radiatori
Casarecce
Anelli
Tortelloni
Mafaldine
Cappelletti
Pici
Garganelli
`,
  ),
];

export const POINTLESS_TOPICS: PointlessTopic[] = [
  { id: 'geography', title: 'Geography', category: 'geography', questions: GEOGRAPHY },
  { id: 'science', title: 'Science', category: 'science', questions: SCIENCE },
  { id: 'nature', title: 'Nature', category: 'nature', questions: NATURE },
  { id: 'culture', title: 'Books, plays and film', category: 'culture', questions: CULTURE },
  { id: 'music', title: 'Music', category: 'music', questions: MUSIC },
  { id: 'sport', title: 'Sport', category: 'sport', questions: SPORT },
  { id: 'food', title: 'Food and drink', category: 'food', questions: FOOD },
];
