import rawFrequencies from '../../content/pointless-survey.json';
import type { AnswerEntry } from '../../shared/answers';
import type { CategoryId } from '../../shared/types';
import { NORWEGIAN_NAMES } from './norwegian';
import { POINTLESS_TOPICS } from './pointless';

export interface SurveyAnswer extends AnswerEntry {
  labelNb: string;
  named: number;
}

export interface SurveyQuestion {
  id: string;
  prompt: string;
  sampleSize: number;
  answers: SurveyAnswer[];
}

export interface SurveyTopic {
  id: string;
  title: string;
  category: CategoryId;
  questions: SurveyQuestion[];
}

const SAMPLE_SIZE = 20;
const frequencies: Record<string, Record<string, number>> = rawFrequencies;

function frequency(category: string, key: string): number {
  const count = frequencies[category]?.[key];
  if (!Number.isInteger(count) || count < 0 || count > SAMPLE_SIZE) throw new Error(`Missing or invalid survey frequency: ${category}/${key}`);
  return count;
}

// Each line is English | Norwegian | source term (or "-" if unmentioned) | additional aliases.
function question(id: string, prompt: string, lines: string): SurveyQuestion {
  const source = frequencies[id];
  if (!source) throw new Error(`Missing survey category: ${id}`);
  const answers = lines.trim().split('\n').map((line): SurveyAnswer => {
    const [english, labelNb, sourceName = english.toLowerCase(), ...aliases] = line.split('|').map((part) => part.trim());
    if (!english || !labelNb) throw new Error(`Invalid survey answer: ${id}/${line}`);
    if (sourceName === '-' && Object.hasOwn(source, english.toLowerCase())) throw new Error(`Survey answer was mentioned: ${id}/${english}`);
    const named = sourceName === '-' ? 0 : frequency(id, sourceName);
    return { id: english, names: [...new Set([english, labelNb, ...aliases])], labelNb, named };
  });
  return { id, prompt, sampleSize: SAMPLE_SIZE, answers };
}

const animal = question('animal', 'Name an animal', `
Aardvark|Jordsvin
Alligator|Alligator
Ant|Maur
Anteater|Maursluker
Antelope|Antilope
Armadillo|Beltebil
Baboon|Bavian
Badger|Grevling
Bat|Flaggermus
Bear|Bjørn
Bee|Bie
Butterfly|Sommerfugl
Camel|Kamel
Cat|Katt
Cheetah|Gepard
Chicken|Kylling
Chimpanzee|Sjimpanse
Chinchilla|Chinchilla
Cobra|Kobra
Cow|Ku
Crab|Krabbe
Crocodile|Krokodille
Crow|Kråke
Deer|Hjort
Dog|Hund
Dolphin|Delfin
Donkey|Esel
Duck|And
Eagle|Ørn
Elephant|Elefant
Ferret|Ilder
Fish|Fisk
Flamingo|Flamingo
Fox|Rev
Frog|Frosk
Gazelle|Gaselle
Giraffe|Sjiraff
Goat|Geit
Goldfish|Gullfisk
Goose|Gås
Gorilla|Gorilla
Guinea pig|Marsvin
Hamster|Hamster
Hedgehog|Pinnsvin
Hippo|Flodhest|hippo|Hippopotamus
Horse|Hest
Iguana|Leguan
Jaguar|Jaguar
Jellyfish|Manet
Kangaroo|Kenguru
Killer whale|Spekkhogger
Koala|Koala
Ladybird|Marihøne|ladybird|Ladybug
Lemur|Lemur
Leopard|Leopard
Lion|Løve
Lizard|Øgle
Lynx|Gaupe
Meerkat|Surikat
Monkey|Ape|monkey|Ape
Mouse|Mus
Octopus|Blekksprut
Ostrich|Struts
Panda|Panda
Pelican|Pelikan
Penguin|Pingvin
Pig|Gris
Pigeon|Due
Platypus|Nebbdyr
Polar bear|Isbjørn
Rabbit|Kanin
Raccoon|Vaskebjørn
Rat|Rotte
Raven|Ravn
Rhinoceros|Neshorn|rhino|Rhino
Salamander|Salamander
Salmon|Laks
Seagull|Måke
Shark|Hai
Sheep|Sau
Sloth|Dovendyr
Snail|Snegl
Snake|Slange
Sparrow|Spurv
Spider|Edderkopp|spiders
Squirrel|Ekorn
Swan|Svane
Tiger|Tiger
Turkey|Kalkun
Walrus|Hvalross|-
Whale|Hval
Wild boar|Villsvin
Wolf|Ulv
Wombat|Vombat
Zebra|Sebra
Caracal|Karakal|-
Moose|Elg|-
Narwhal|Narhval|-
Otter|Oter|-
Quokka|Quokka|-
Serval|Serval|-
`);

const bird = question('bird', 'Name a bird', `
Albatross|Albatross
Blackbird|Svarttrost
Blue tit|Blåmeis
Budgie|Undulat
Canary|Kanarifugl
Chicken|Høne
Crow|Kråke
Cuckoo|Gjøk
Duck|And
Eagle|Ørn
Emu|Emu
Falcon|Falk
Finch|Fink
Flamingo|Flamingo
Gannet|Havsule
Goose|Gås
Great tit|Kjøttmeis
Hawk|Hauk
Hummingbird|Kolibri
Jackdaw|Kaie
Magpie|Skjære
Osprey|Fiskeørn
Ostrich|Struts
Owl|Ugle
Parrot|Papegøye
Pelican|Pelikan
Penguin|Pingvin
Pheasant|Fasan
Pigeon|Due|pigeon|Dove
Puffin|Lundefugl
Raven|Ravn
Robin|Rødstrupe
Seagull|Måke
Sparrow|Spurv
Starling|Stær
Stork|Stork
Swallow|Svale
Swan|Svane
Toucan|Tukan
Turkey|Kalkun
Vulture|Gribb
Woodpecker|Hakkespett
Goldcrest|Fuglekonge|-
Guillemot|Lomvi|-
Ibis|Ibis|-
Kiwi|Kiwifugl|-
`);

const fish = question('fish', 'Name a fish', `
Angelfish|Skalar|angelfish
Anglerfish|Brekiflabb
Blobfish|Blobfisk
Carp|Karpe
Catfish|Malle
Clownfish|Klovnefisk
Cod|Torsk
Flounder|Flyndre
Flying fish|Flygefisk
Goldfish|Gullfisk
Guppy|Guppy|guppies
Haddock|Hyse
Hake|Lysing
Halibut|Kveite
Herring|Sild
Mackerel|Makrell
Marlin|Marlin
Minnow|Ørekyt
Parrotfish|Papegøyefisk
Plaice|Rødspette
Pufferfish|Kulefisk
Saithe|Sei|coley|Coley
Salmon|Laks
Sardine|Sardin
Shark|Hai
Stingray|Rokke
Swordfish|Sverdfisk
Trout|Ørret
Tuna|Tunfisk
Arctic char|Røye|-
Lamprey|Niøye|-
`);

const insect = question('insect', 'Name an insect', `
Ant|Maur
Bee|Bie
Beetle|Bille
Bumblebee|Humle
Butterfly|Sommerfugl
Caterpillar|Larve
Cicada|Sikade
Cockroach|Kakerlakk
Cricket|Siriss
Damselfly|Vannymfe
Dragonfly|Øyenstikker
Earwig|Saksedyr
Flea|Loppe
Fly|Flue
Grasshopper|Gresshoppe
Ladybird|Marihøne|ladybird|Ladybug
Louse|Lus
Mosquito|Mygg
Moth|Møll
Praying mantis|Kneler
Silverfish|Sølvkre
Stick insect|Vandrende pinne
Termite|Termitt
Wasp|Veps
Firefly|Ildflue|-
Lacewing|Gulløye|-
Mayfly|Døgnflue|-
Stonefly|Steinflue|-
`);

const fruit = question('fruit', 'Name a fruit', `
Apple|Eple
Apricot|Aprikos
Avocado|Avokado
Banana|Banan
Blackberry|Bjørnebær|blackberries
Blackcurrant|Solbær|blackcurrants
Blueberry|Blåbær|blueberries
Cherry|Kirsebær|cherries
Clementine|Klementin
Coconut|Kokosnøtt
Date|Daddel|dates
Dragon fruit|Dragefrukt
Durian|Durian
Elderberry|Hyllebær
Fig|Fiken
Goji berry|Gojibær
Gooseberry|Stikkelsbær
Grape|Drue
Grapefruit|Grapefrukt
Guava|Guava
Kiwi|Kiwi
Lemon|Sitron
Lime|Lime
Lychee|Litsji
Mandarin|Mandarin
Mango|Mango
Melon|Melon
Nectarine|Nektarin
Orange|Appelsin
Papaya|Papaya
Passion fruit|Pasjonsfrukt
Peach|Fersken
Pear|Pære
Physalis|Physalis
Pineapple|Ananas
Plum|Plomme
Pomegranate|Granateple
Rambutan|Rambutan
Raspberry|Bringebær|raspberries
Redcurrant|Rips
Star fruit|Stjernefrukt
Strawberry|Jordbær
Tomato|Tomat
Watermelon|Vannmelon
Cloudberry|Multe|-
Lingonberry|Tyttebær|-
Mangosteen|Mangostan|-
Persimmon|Kaki|-
Pomelo|Pomelo|-
`);

const vegetable = question('vegetable', 'Name a vegetable', `
Asparagus|Asparges
Aubergine|Aubergine|aubergine|Eggplant
Avocado|Avokado
Bean sprouts|Bønnespirer
Beans|Bønner
Beetroot|Rødbete
Broccoli|Brokkoli
Brussels sprouts|Rosenkål
Cabbage|Kål
Carrot|Gulrot
Cauliflower|Blomkål
Chilli|Chili
Courgette|Squash|courgette|Zucchini
Cucumber|Agurk
Garlic|Hvitløk
Green beans|Grønne bønner
Horseradish|Pepperrot
Kale|Grønnkål
Leek|Purre
Lettuce|Salat
Mushroom|Sopp|mushrooms
Onion|Løk
Parsnip|Pastinakk|parsnips
Peas|Erter
Pepper|Paprika
Potato|Potet
Pumpkin|Gresskar
Radish|Reddik
Red cabbage|Rødkål
Spinach|Spinat
Swede|Kålrot|swede|Kålrabi
Sweet potato|Søtpotet
Sweetcorn|Mais
Tomato|Tomat
Turnip|Nepe
Watercress|Brønnkarse
Celeriac|Sellerirot|-
Kohlrabi|Knutekål|-
`);

const citrus = question('citrus fruit', 'Name a citrus fruit', `
Blood orange|Blodappelsin
Clementine|Klementin
Grapefruit|Grapefrukt
Lemon|Sitron
Lime|Lime
Mandarin|Mandarin
Orange|Appelsin
Satsuma|Satsuma
Tangelo|Tangelo|tangelos
Tangerine|Tangerin
Kumquat|Kumquat|-
Pomelo|Pomelo|-
Yuzu|Yuzu|-
`);

const nut = question('nut', 'Name a nut', `
Almond|Mandel|almonds
Brazil nut|Paranøtt
Cashew nut|Cashewnøtt|cashew nut|Cashew
Chestnut|Kastanje
Coconut|Kokosnøtt
Hazelnut|Hasselnøtt
Macadamia|Makadamianøtt
Peanut|Peanøtt
Pine nut|Pinjekjerne
Pistachio|Pistasjnøtt|pistachio|Pistasj
Walnut|Valnøtt
Pecan|Pekannøtt|-
`);

const elements = POINTLESS_TOPICS.find((topic) => topic.id === 'science')?.questions.find((entry) => entry.id === 'elements');
if (!elements) throw new Error('Missing chemical element list');
const chemicalElement: SurveyQuestion = {
  id: 'chemical element',
  prompt: 'Name a chemical element',
  sampleSize: SAMPLE_SIZE,
  answers: elements.answers.map((entry) => ({
    id: entry.id,
    names: entry.id === 'Livermorium' ? [...entry.names, 'Ununhexium'] : entry.names,
    labelNb: entry.id === 'Mercury' ? 'Kvikksølv' : NORWEGIAN_NAMES[entry.id]?.[0] ?? entry.names[0],
    named: frequency('chemical element', entry.id.toLowerCase()),
  })),
};

const prime: SurveyQuestion = {
  id: 'prime number',
  prompt: 'Name a prime number less than 100',
  sampleSize: SAMPLE_SIZE,
  answers: `
2|two|to
3|three|tre
5|five|fem
7|seven|sju|syv
11|eleven|elleve
13|thirteen|tretten
17|seventeen|sytten
19|nineteen|nitten
23|twenty-three|tjuetre
29|twenty-nine|tjueni
31|thirty-one|trettien
37|thirty-seven|trettisju|trettisyv
41|forty-one|førtien
43|forty-three|førtitre
47|forty-seven|førtisju|førtisyv
53|fifty-three|femtitre
59|fifty-nine|femtini
61|sixty-one|sekstien
67|sixty-seven|sekstisju|sekstisyv
71|seventy-one|søttien
73|seventy-three|søttitre
79|seventy-nine|søttini
83|eighty-three|åttitre
89|eighty-nine|åttini
97|ninety-seven|nittisju|nittisyv
`.trim().split('\n').map((line) => {
    const [number, ...names] = line.split('|');
    return { id: number, names: [number, ...names], labelNb: number, named: frequency('prime number', number) };
  }),
};

const shape = question('geometric shape', 'Name a geometric shape', `
Circle|Sirkel
Cube|Kube
Cylinder|Sylinder
Decagon|Tikant
Dodecagon|Tolvkant
Dodecahedron|Dodekaeder
Heptagon|Sjukant|heptagon|Syvkant
Hexagon|Sekskant
Nonagon|Nikant
Octagon|Åttekant
Oval|Oval
Parallelogram|Parallellogram
Pentagon|Femkant
Rectangle|Rektangel
Rhombus|Rombe
Sphere|Kule
Square|Kvadrat
Triangle|Trekant
Cone|Kjegle|-
Icosahedron|Ikosaeder|-
`);

const time = question('unit of time', 'Name a unit of time', `
Century|Århundre
Day|Dag|days
Decade|Tiår|decades
Fortnight|Fjorten dager
Hour|Time|hours
Microsecond|Mikrosekund
Millennium|Årtusen|millennia
Millisecond|Millisekund|milliseconds
Minute|Minutt|minutes
Month|Måned|months
Nanosecond|Nanosekund
Second|Sekund|seconds
Week|Uke|weeks
Year|År|years
Picosecond|Pikosekund|-
`);

const sport = question('sport', 'Name a sport', `
American football|Amerikansk fotball
Archery|Bueskyting
Athletics|Friidrett
Badminton|Badminton
Baseball|Baseball
Basketball|Basketball
Boxing|Boksing
Canoeing|Kanopadling
Chess|Sjakk
Cricket|Cricket
Curling|Curling
Cycling|Sykling
Darts|Dart
Diving|Stuping
Fencing|Fekting
Football|Fotball
Golf|Golf
Gymnastics|Turn
Handball|Håndball
Hockey|Landhockey
Ice hockey|Ishockey
Ice skating|Skøyter
Judo|Judo
Karate|Karate
Kayaking|Kajakkpadling
Lacrosse|Lacrosse
Netball|Netball
Polo|Polo
Rowing|Roing
Rugby|Rugby
Running|Løping
Sailing|Seiling
Skiing|Skigåing|skiing|Ski
Snowboarding|Snowboard
Squash|Squash
Surfing|Surfing
Swimming|Svømming
Table tennis|Bordtennis|table tennis|Ping pong
Taekwondo|Taekwondo
Tennis|Tennis
Volleyball|Volleyball
Water polo|Vannpolo
Weightlifting|Vektløfting
Wrestling|Bryting
Bandy|Bandy|-
Biathlon|Skiskyting|-
Orienteering|Orientering|-
`);

const teamSport = question('team sport', 'Name a team sport', `
American football|Amerikansk fotball
Baseball|Baseball
Basketball|Basketball
Cricket|Cricket
Dodgeball|Kanonball
Football|Fotball|football|Soccer
Handball|Håndball
Hockey|Landhockey
Ice hockey|Ishockey
Korfball|Korfball
Lacrosse|Lacrosse
Netball|Netball
Polo|Polo
Rugby|Rugby
Ultimate frisbee|Ultimate frisbee
Volleyball|Volleyball
Water polo|Vannpolo
Bandy|Bandy|-
Floorball|Innebandy|-
Kabaddi|Kabaddi|-
`);

const winterSport = question('winter sport', 'Name a winter sport', `
Bobsleigh|Bob|bobsleigh|Bobsled
Cross-country skiing|Langrenn
Curling|Curling
Downhill skiing|Alpint
Figure skating|Kunstløp
Ice climbing|Isklatring
Ice hockey|Ishockey
Ice skating|Skøyter
Luge|Aking
Skeleton|Skeleton
Ski jump|Skihopp|ski jump|Ski jumping
Skiing|Skigåing|skiing|Ski
Slalom|Slalåm
Snowboarding|Snowboard
Speed skating|Hurtigløp
Biathlon|Skiskyting|-
Nordic combined|Kombinert|-
`);

const waterSport = question('water sport', 'Name a water sport', `
Canoeing|Kanopadling
Diving|Stuping
Jet skiing|Vannscooter|jetskiing
Kayaking|Kajakkpadling
Kite surfing|Kitesurfing
Paddle boarding|Padlebrett
Rowing|Roing
Sailing|Seiling
Scuba diving|Dykking
Surfing|Surfing
Swimming|Svømming
Synchronised swimming|Synkronsvømming
Wakeboarding|Wakeboard
Water polo|Vannpolo
Water skiing|Vannski|waterskiing
White-water rafting|Elverafting
Windsurfing|Brettseiling
Freediving|Fridykking|-
`);

const bodyOfWater = question('body of water', 'Name a body of water', `
Lake|Innsjø|lake|Vann
Sea|Hav|sea|Sjø
Ocean|Verdenshav|ocean|Osean
River|Elv
Pond|Dam|pond|Dam
Puddle|Vanndam|puddle|Sølepytt|Pytt
Stream|Bekk
Canal|Kanal
Reservoir|Vannmagasin|reservoir|Reservoar
Swimming pool|Svømmebasseng|swimming pool|Basseng|Pool
Tarn|Tjern
Swamp|Sump
Marsh|Myr|marsh|Våtmark
Lagoon|Lagune
Spring|Kilde|spring
Waterfall|Foss|waterfall|Fossefall
Atlantic Ocean|Atlanterhavet|atlantic ocean|Atlantic
Pacific Ocean|Stillehavet|pacific ocean|Pacific
Indian Ocean|Det indiske hav|indian ocean|Indiahavet
Arctic Ocean|Polhavet|arctic ocean|Nordishavet
Mediterranean Sea|Middelhavet|mediterranean sea|Mediterranean
Dead Sea|Dødehavet|dead sea
Red Sea|Rødehavet|red sea
South China Sea|Sørkinahavet|south china sea
Gulf of Thailand|Thailandbukta|gulf of thailand
English Channel|Den engelske kanal|english channel|Kanalen
Windermere|Windermere|windermere
Buttermere|Buttermere|buttermere
Rutland Water|Rutland Water|rutland water
Southern Ocean|Sørishavet|-
North Sea|Nordsjøen|-
Baltic Sea|Østersjøen|-
Caribbean Sea|Det karibiske hav|-|Caribbean|Karibhavet
Black Sea|Svartehavet|-
Caspian Sea|Det kaspiske hav|-|Caspian
Norwegian Sea|Norskehavet|-
Barents Sea|Barentshavet|-
Fjord|Fjord|-
Bay|Bukt|-
Estuary|Elvemunning|-
Strait|Sund|-
Loch Ness|Loch Ness|-
Lake Victoria|Victoriasjøen|-
Lake Superior|Øvresjøen|-|Øvre sjø
Lake Baikal|Bajkalsjøen|-|Baikal|Bajkal
Mjøsa|Mjøsa|-
Amazon|Amazonas|-|Amazon River
Nile|Nilen|-|Nile River
`);

const landform = question('natural landform', 'Name a natural landform', `
Mountain|Fjell
Hill|Bakke|hill|Haug|Ås
Volcano|Vulkan
Cliff|Klippe|cliff|Stup
River|Elv
Valley|Dal|valley
Beach|Strand|beaches|Beaches
Glacier|Isbre|glaciers|Bre|Glaciers
Lake|Innsjø|lake|Vann
Cave|Grotte|cave|Hule
Desert|Ørken
Island|Øy
Drumlin|Drumlin
Ocean|Hav|oceans|Oceans
Bay|Bukt|bay
Canyon|Kløft|canyon|Juv|Canyon
Coral reef|Korallrev
Sand dune|Sanddyne|sand dune|Dune|Dyne
Plain|Slette
Plateau|Platå|plateau|Vidde|Høyslette
Ocean trench|Dyphavsgrav|ocean trenches|Ocean trenches
Ocean basin|Havbasseng|ocean basins
Continental shelf|Kontinentalsokkel
Rift valley|Riftdal|rifts|Rift
Gully|Gjel|gully|Ravine
Marsh|Myr|marsh
Waterfall|Foss|waterfalls|Fossefall
Tributary|Sideelv|tributary
U-shaped valley|U-dal|u-shaped valleys
V-shaped valley|V-dal|v-shaped valleys
Fjord|Fjord|-
Peninsula|Halvøy|-
Isthmus|Eid|-
Cape|Kapp|-|Nes
Archipelago|Øygruppe|-|Skjærgård
Moraine|Morene|-
Delta|Delta|-|Elvedelta
Atoll|Atoll|-
Geyser|Geysir|-
Ridge|Rygg|-|Fjellrygg
Crater|Krater|-
Cirque|Botn|-|Corrie
Sinkhole|Synkehull|-
Oasis|Oase|-
Mesa|Mesa|-
Strait|Sund|-
Esker|Esker|-|Rullesteinsås
`);

const weather = question('weather', 'Name a type of weather', `
Rain|Regn|rainy|Rainy|Regnvær
Sun|Sol|sunny|Sunny|Solskinn|Sunshine
Wind|Vind|windy|Windy|Vindfullt
Cloudy|Skyet|cloudy|Clouds|Skyer
Overcast|Overskyet
Snow|Snø
Hail|Hagl
Hot|Hett|hot|Hete
Warm|Varmt|warm|Varme
Storm|Storm|stormy|Stormy|Stormfullt
Cold|Kaldt|cold|Kulde
Lightning|Lyn
Dry|Tørt|dry
Drought|Tørke
Fog|Tåke
Humid|Fuktig|humid
Thunder|Torden
Thunderstorm|Tordenvær
Breeze|Bris|breezy|Breezy
Icy|Isete|icy|Glatt
Drizzle|Yr|drizzle|Duskregn
Frost|Frost|frosty|Frosty
Hurricane|Orkan
Sleet|Sludd
Snowstorm|Snøstorm
Blizzard|Snøkav|blizzard
Clear|Klarvær|clear|Klart
Mist|Dis|mist
Tornado|Tornado|tornado|Skypumpe
Cyclone|Syklon
Gale|Kuling
Sandstorm|Sandstorm
Flooding|Flom|flooding|Flood
Torrential rain|Styrtregn|torrential rain|Skybrudd|Downpour
Mild|Mildt|mild
Freezing|Iskaldt|freezing
Heatwave|Hetebølge|-|Heat wave
Monsoon|Monsun|-
Typhoon|Tyfon|-
Freezing rain|Underkjølt regn|-|Isregn
Dew|Dugg|-
`);

const gemstone = question('gemstone', 'Name a gemstone', `
Ruby|Rubin
Sapphire|Safir
Diamond|Diamant
Emerald|Smaragd
Topaz|Topas
Opal|Opal
Amethyst|Ametyst
Pearl|Perle
Garnet|Granat
Amber|Rav
Onyx|Onyks
Quartz|Kvarts
Aquamarine|Akvamarin
Obsidian|Obsidian
Peridot|Peridot
Tiger's eye|Tigerøye|tiger's eye|Tigers eye
Turquoise|Turkis
Jade|Jade|-
Lapis lazuli|Lapis lasuli|-|Lapis
Tanzanite|Tanzanitt|-
Tourmaline|Turmalin|-
Zircon|Zirkon|-
Moonstone|Månestein|-
Alexandrite|Aleksandritt|-
Spinel|Spinell|-
Jasper|Jaspis|-
Agate|Agat|-
Citrine|Sitrin|-
Malachite|Malakitt|-
Thulite|Thulitt|-
`);

const tree = question('tree', 'Name a tree', `
Oak|Eik
Apple tree|Epletre|apple tree|Apple
Pine|Furu|pine|Pine tree
Scots pine|Skogfuru|scots pine
Willow|Pil|willow|Selje
Sycamore|Platanlønn|sycamore|Sykomor
Ash|Ask
Birch|Bjørk
Silver birch|Hengebjørk|silver birch
Pear tree|Pæretre|pear|Pear
Chestnut|Kastanje
Horse chestnut|Hestekastanje
Sweet chestnut|Edelkastanje|sweet chestnut|Søtkastanje
Elm|Alm
Fir|Edelgran|fir|Fir tree
Douglas fir|Douglasgran
Spruce|Gran|spruce
Norway spruce|Vanlig gran|norway spruce
Maple|Lønn
Cedar|Seder
Cherry tree|Kirsebærtre|cherry|Cherry
Christmas tree|Juletre
Palm tree|Palme|palm tree|Palm|Palmetre
Coconut palm|Kokospalme|coconut|Coconut
Beech|Bøk
Elder|Hyll
Ginkgo|Ginkgo|gingko
Hawthorn|Hagtorn
Hazel|Hassel
Holly|Kristtorn
Laurel|Laurbær
Lemon tree|Sitrontre|lemon|Lemon
Mahogany|Mahogni
Mango tree|Mangotre|mango|Mango
Plane|Platan|plane|Plane tree
Plum tree|Plommetre|plum|Plum
Redwood|Kystsequoia|redwood|Sequoia
Rosewood|Palisander
Rowan|Rogn
Yew|Barlind|-
Larch|Lerk|-
Aspen|Osp|-
Alder|Older|-|Or
Linden|Lind|-|Lime tree
Juniper|Einer|-
Olive tree|Oliventre|-|Olive
Baobab|Baobab|-
Eucalyptus|Eukalyptus|-
Bird cherry|Hegg|-
Cypress|Sypress|-
Magnolia|Magnolia|-
Teak|Teak|-
Walnut tree|Valnøttre|-|Walnut
`);

const flower = question('flower', 'Name a flower', `
Rose|Rose
Daisy|Tusenfryd
Marguerite|Margeritt|marguerites|Prestekrage
Lily|Lilje
Sunflower|Solsikke
Daffodil|Påskelilje
Tulip|Tulipan
Bluebell|Klokkeblomst|bluebell|Blåklokke
Dandelion|Løvetann
Buttercup|Soleie
Petunia|Petunia
Lavender|Lavendel
Orchid|Orkidé|orchid|Orkide
Poppy|Valmue
Violet|Fiol|violets
Viola|Viola
Carnation|Nellik
Pansy|Stemorsblomst
Rhododendron|Rhododendron
Snowdrop|Snøklokke
Agapanthus|Afrikalilje|agapanthuses
Begonia|Begonia|begonias
Cherry blossom|Kirsebærblomst
Chrysanthemum|Krysantemum
Clematis|Klematis
Clover|Kløver
Crocus|Krokus|crocuses
Freesia|Fresia
Fuchsia|Fuksia
Geranium|Pelargonium|geraniums|Geranium
Hibiscus|Hibiskus
Marigold|Ringblomst
Primrose|Primula|primrose|Kusymre
Red campion|Rød jonsokblom
Pink campion|Rosa jonsokblom
Morning glory|Praktvindel
Fritillary|Rutelilje
Forget-me-not|Forglemmegei|-
Lily of the valley|Liljekonvall|-
Heather|Røsslyng|-|Lyng
Hyacinth|Hyasint|-
Iris|Iris|-
Peony|Peon|-|Pion
Lotus|Lotus|-
Dahlia|Georgine|-|Dahlia
Gerbera|Gerbera|-
Edelweiss|Edelweiss|-
Wood anemone|Hvitveis|-|Anemone
Cornflower|Kornblomst|-
Jasmine|Sjasmin|-|Jasmin
Hydrangea|Hortensia|-
`);

const birdOfPrey = question('bird of prey', 'Name a bird of prey', `
Eagle|Ørn
Owl|Ugle
Falcon|Falk
Hawk|Hauk
Buzzard|Musvåk
Kite|Glente
Red kite|Rødglente
Vulture|Gribb
Bald eagle|Hvithodehavørn
Golden eagle|Kongeørn
Barn owl|Tårnugle
Snowy owl|Snøugle
Tawny owl|Kattugle
Kestrel|Tårnfalk
Osprey|Fiskeørn
Peregrine falcon|Vandrefalk
Sparrowhawk|Spurvehauk
Southern pale chanting goshawk|Blek sangerhauk
Goshawk|Hønsehauk|-
White-tailed eagle|Havørn|-|Sea eagle
Gyrfalcon|Jaktfalk|-
Eagle owl|Hubro|-
Condor|Kondor|-
Secretary bird|Sekretærfugl|-
Merlin|Dvergfalk|-
Honey buzzard|Vepsevåk|-
Rough-legged buzzard|Fjellvåk|-
Great grey owl|Lappugle|-
Harpy eagle|Harpyørn|-
Harrier|Kjerrhauk|-
`);

const snake = question('snake', 'Name a snake', `
Python|Pyton
Cobra|Kobra
Rattlesnake|Klapperslange
Boa constrictor|Kvelerslange|boa constrictor|Boa
Grass snake|Buorm|grass snake|Snok
Anaconda|Anakonda
Corn snake|Kornslange
Viper|Viper
Adder|Hoggorm|adder|Huggorm|Black adder
Water snake|Vannslange
Sand snake|Sandslange
Sea snake|Havslange|sea snake|Sjøslange
Coral snake|Korallslange|coral|Coral
Cottonmouth|Mokasinslange|cottonmouth|Water moccasin
Garter snake|Strømpebåndsnok
Green mamba|Grønn mamba
King cobra|Kongekobra
Milk snake|Melkeslange
Black mamba|Svart mamba|-
Smooth snake|Slettsnok|-
Taipan|Taipan|-
Boomslang|Boomslang|-
Sidewinder|Sidewinder|-
Kingsnake|Kongesnok|-
`);

const metal = question('metal', 'Name a metal', `
Iron|Jern
Silver|Sølv
Gold|Gull
Aluminium|Aluminium|aluminium|Aluminum
Copper|Kobber
Titanium|Titan
Steel|Stål
Tin|Tinn
Bronze|Bronse
Platinum|Platina
Zinc|Sink
Brass|Messing
Cobalt|Kobolt
Nickel|Nikkel
Potassium|Kalium
Sodium|Natrium
Cadmium|Kadmium
Cast iron|Støpejern
Chromium|Krom|chrome|Chrome
Magnesium|Magnesium
Mercury|Kvikksølv
Wrought iron|Smijern
Lead|Bly|-
Tungsten|Wolfram|-
Lithium|Litium|-
Uranium|Uran|-
Plutonium|Plutonium|-
Calcium|Kalsium|-
Manganese|Mangan|-
Palladium|Palladium|-
Osmium|Osmium|-
Gallium|Gallium|-
Vanadium|Vanadium|-
Molybdenum|Molybden|-
Iridium|Iridium|-
Rhodium|Rodium|-
Bismuth|Vismut|-
Beryllium|Beryllium|-
Caesium|Cesium|-|Cesium
`);

const length = question('unit of length', 'Name a unit of length', `
Centimetre|Centimeter|centimetre|cm|Centimeter
Metre|Meter|metre|Meter
Foot|Fot|foot|Feet
Inch|Tomme|inches|Inches
Millimetre|Millimeter|millimetre|mm|Millimeter
Mile|Engelsk mil|mile|Miles
Kilometre|Kilometer|kilometre|km|Kilometer
Yard|Yard
Nanometre|Nanometer|nanometre|nm|Nanometer
Light year|Lysår|light year|Light-year
Micrometre|Mikrometer|micrometre|Micron|Micrometer
Parsec|Parsek|parsec|Parsec
Cubit|Alen|cubit
Fathom|Favn
Hand|Hånd|hands|Hands
League|League|league
Nautical mile|Nautisk mil|nautical mile|Sjømil
Picometre|Pikometer|picometre|Picometer
Scandinavian mile|Mil|-|Norsk mil|Svensk mil
Decimetre|Desimeter|-|dm|Decimeter
Astronomical unit|Astronomisk enhet|-|AU|AE
Angstrom|Ångstrøm|-|Ångström
Furlong|Furlong|-
Femtometre|Femtometer|-|Femtometer
Planck length|Plancklengde|-
`);

const mass = question('unit of weight', 'Name a unit of weight', `
Kilogram|Kilogram|kilogram|kg|Kilo
Pound|Pund|pound|lb|Pounds
Gram|Gram
Ounce|Unse|ounce|oz
Stone|Stone
Ton|Tonn|ton|Tonne
Milligram|Milligram|milligram|mg
Microgram|Mikrogram|microgram|µg
Megagram|Megagram
Carat|Karat|-
Hundredweight|Centner|-|Cwt
Grain|Grain|-
Dalton|Dalton|-|Atomic mass unit
Hectogram|Hektogram|-|hg
Nanogram|Nanogram|-|ng
Solar mass|Solmasse|-
`);

const solid = question('three-dimensional shape', 'Name a three-dimensional shape', `
Cube|Kube|cube|Terning
Sphere|Kule|sphere|Ball
Cuboid|Kuboid|cuboid|Rectangular prism|Rett prisme
Pyramid|Pyramide
Prism|Prisme
Cone|Kjegle
Cylinder|Sylinder
Dodecahedron|Dodekaeder
Hemisphere|Halvkule
Icosahedron|Ikosaeder
Octahedron|Oktaeder
Ovoid|Ovoid|ovoid|Eggform
Parallelepiped|Parallellepiped
Tetrahedron|Tetraeder
Torus|Torus|torus|Donut|Smultring
Triangular prism|Trekantet prisme|triangular based prism
Ellipsoid|Ellipsoide|-
Frustum|Avkortet kjegle|-
Hexagonal prism|Sekskantet prisme|-
Hexahedron|Heksaeder|-
Truncated icosahedron|Avkortet ikosaeder|-
`);

export const SURVEY_TOPICS: SurveyTopic[] = [
  { id: 'survey-nature', title: 'Animals and nature', category: 'nature', questions: [animal, bird, fish, insect] },
  { id: 'survey-food', title: 'Food and drink', category: 'food', questions: [fruit, vegetable, citrus, nut] },
  { id: 'survey-science', title: 'Numbers and science', category: 'science', questions: [chemicalElement, prime, shape, time] },
  { id: 'survey-sport', title: 'Sport', category: 'sport', questions: [sport, teamSport, winterSport, waterSport] },
  { id: 'survey-geography', title: 'Geography and weather', category: 'geography', questions: [bodyOfWater, landform, weather, gemstone] },
  { id: 'survey-wildlife', title: 'Plants and wildlife', category: 'nature', questions: [tree, flower, birdOfPrey, snake] },
  { id: 'survey-measure', title: 'Science and measurement', category: 'science', questions: [metal, length, mass, solid] },
];
