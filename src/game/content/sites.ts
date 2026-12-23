import coordinatesJson from '../../content/site-coordinates.json';
import { findImage, type ImageRef } from './images';
import type { MapPlace } from './mapPlaces';

export type SiteKind = 'heritage' | 'castles' | 'volcanoes' | 'parks';

/** A place whose photo and position come from its English Wikipedia article (see scripts/fetch-images.mts). */
export interface Site {
  id: string;
  label: string;
  wikiTitle: string;
  countryCode: string;
}

const COORDINATES = coordinatesJson as unknown as Record<string, [number, number]>;

export const toMediaId = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Lines are `label|country code|Wikipedia title when it differs from the label`. */
function parseSites(text: string): Site[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [label, countryCode, wikiTitle = label] = line.split('|').map((part) => part.trim());
      return { id: toMediaId(wikiTitle), label, wikiTitle, countryCode };
    });
}

export const SITES: Record<SiteKind, Site[]> = {
  heritage: parseSites(`
    Pompeii|it
    Trulli of Alberobello|it|Trullo
    Cinque Terre|it
    Matera cave dwellings|it|Sassi di Matera
    Palace of Versailles|fr
    Pont du Gard|fr
    Carcassonne|fr
    Aqueduct of Segovia|es
    Great Mosque of Córdoba|es|Mosque–Cathedral of Córdoba
    Giant's Causeway|gb
    Hadrian's Wall|gb
    Skellig Michael|ie
    Bryggen|no
    Urnes Stave Church|no
    Rock carvings at Alta|no
    Meteora|gr
    Delphi|gr
    Walls of Dubrovnik|hr
    Diocletian's Palace|hr
    Stari Most|ba
    Rila Monastery|bg
    Voroneț Monastery|ro
    Kizhi Pogost|ru
    Hallstatt|at
    Speicherstadt|de
    Ġgantija|mt
    Göbekli Tepe|tr
    Cappadocia|tr
    Ephesus|tr
    Pamukkale|tr
    Baalbek|lb
    Persepolis|ir
    Registan|uz
    Shibam|ye
    Karnak|eg
    Leptis Magna|ly
    Amphitheatre of El Jem|tn
    Aït Benhaddou|ma
    Great Zimbabwe|zw
    Pyramids of Meroë|sd|Meroë
    Island of Gorée|sn|Gorée
    Hampi|in
    Ajanta Caves|in
    Ellora Caves|in
    Konark Sun Temple|in
    Sigiriya|lk
    Bagan|mm
    Boudhanath|np
    Potala Palace|cn
    Leshan Giant Buddha|cn
    Himeji Castle|jp
    Itsukushima Shrine|jp
    Prambanan|id
    Hoi An|vn|Hội An
    Banaue Rice Terraces|ph
    Teotihuacan|mx
    Palenque|mx
    Tikal|gt
    Copán|hn
    Nazca Lines|pe
    Tiwanaku|bo
    Old Havana|cu
    Independence Hall|us
    Mesa Verde|us|Mesa Verde National Park
    L'Anse aux Meadows|ca
  `),
  castles: parseSites(`
    Akershus Fortress|no
    Kronborg|dk
    Frederiksborg Castle|dk
    Egeskov Castle|dk
    Kalmar Castle|se
    Gripsholm Castle|se
    Olavinlinna|fi
    Trakai Island Castle|lt
    Malbork Castle|pl
    Prague Castle|cz
    Karlštejn|cz
    Bojnice Castle|sk
    Spiš Castle|sk
    Bran Castle|ro
    Peleș Castle|ro
    Corvin Castle|ro
    Bled Castle|si
    Predjama Castle|si
    Hohensalzburg Fortress|at
    Hohenwerfen Castle|at
    Heidelberg Castle|de
    Hohenzollern Castle|de
    Eltz Castle|de
    Chillon Castle|ch
    Vaduz Castle|li
    Château de Chambord|fr
    Château de Chenonceau|fr
    Alcázar of Segovia|es
    Pena Palace|pt
    Windsor Castle|gb
    Eilean Donan|gb
    Bodiam Castle|gb
    Caernarfon Castle|gb
    Blarney Castle|ie
    Gravensteen|be
    Muiderslot|nl
    Castel del Monte|it|Castel del Monte, Apulia
    Castel Sant'Angelo|it
    Buda Castle|hu
    Krak des Chevaliers|sy
    Citadel of Aleppo|sy
    Bodrum Castle|tr
    Osaka Castle|jp
    Matsumoto Castle|jp
    Amber Fort|in
    Mehrangarh|in
    Red Fort|in
    Lahore Fort|pk
    Castle of Good Hope|za
    Mir Castle|by|Mir Castle Complex
  `),
  volcanoes: parseSites(`
    Vesuvius|it|Mount Vesuvius
    Etna|it|Mount Etna
    Stromboli|it
    Eyjafjallajökull|is
    Hekla|is
    Teide|es
    Santorini|gr
    Beerenberg|no
    Krakatoa|id
    Tambora|id|Mount Tambora
    Bromo|id|Mount Bromo
    Merapi|id|Mount Merapi
    Pinatubo|ph|Mount Pinatubo
    Mayon|ph
    Taal|ph|Taal Volcano
    Sakurajima|jp
    Aso|jp|Mount Aso
    Klyuchevskaya Sopka|ru
    Elbrus|ru|Mount Elbrus
    Mount St. Helens|us
    Mount Rainier|us
    Mauna Loa|us
    Popocatépetl|mx
    Parícutin|mx
    Volcán de Fuego|gt
    Arenal|cr|Arenal Volcano
    Cotopaxi|ec
    Chimborazo|ec
    Nevado del Ruiz|co
    Villarrica|cl|Villarrica (volcano)
    Ojos del Salado|cl
    Nyiragongo|cd|Mount Nyiragongo
    Ol Doinyo Lengai|tz
    Erta Ale|et
    Mount Cameroon|cm
    Piton de la Fournaise|re
    Ruapehu|nz|Mount Ruapehu
    Mount Erebus|aq
    Damavand|ir|Mount Damavand
    Ararat|tr|Mount Ararat
    Pico|pt|Mount Pico
    Soufrière Hills|ms
    Mount Pelée|mq
  `),
  parks: parseSites(`
    Yellowstone|us|Yellowstone National Park
    Yosemite|us|Yosemite National Park
    Zion|us|Zion National Park
    Arches|us|Arches National Park
    Everglades|us|Everglades National Park
    Bryce Canyon|us|Bryce Canyon National Park
    Banff|ca|Banff National Park
    Jotunheimen|no|Jotunheimen National Park
    Rondane|no|Rondane National Park
    Hardangervidda|no
    Sarek|se|Sarek National Park
    Abisko|se|Abisko National Park
    Þingvellir|is
    Vatnajökull|is|Vatnajökull National Park
    Plitvice Lakes|hr|Plitvice Lakes National Park
    Triglav|si|Triglav National Park
    Białowieża Forest|pl
    Saxon Switzerland|de|Saxon Switzerland National Park
    Snowdonia|gb
    Lake District|gb
    Killarney|ie|Killarney National Park
    Serengeti|tz|Serengeti National Park
    Ngorongoro|tz|Ngorongoro Conservation Area
    Maasai Mara|ke
    Amboseli|ke|Amboseli National Park
    Kruger|za|Kruger National Park
    Etosha|na|Etosha National Park
    Sossusvlei|na
    Chobe|bw|Chobe National Park
    Virunga|cd|Virunga National Park
    Volcanoes National Park|rw
    Bwindi|ug|Bwindi Impenetrable National Park
    Tsingy de Bemaraha|mg|Tsingy de Bemaraha National Park
    Ranthambore|in|Ranthambore National Park
    Chitwan|np|Chitwan National Park
    Zhangjiajie|cn|Zhangjiajie National Forest Park
    Jiuzhaigou|cn
    Komodo|id|Komodo National Park
    Gunung Mulu|my|Gunung Mulu National Park
    Phong Nha-Kẻ Bàng|vn|Phong Nha-Kẻ Bàng National Park
    Kakadu|au|Kakadu National Park
    Fiordland|nz|Fiordland National Park
    Tongariro|nz|Tongariro National Park
    Galápagos|ec|Galápagos National Park
    Canaima|ve|Canaima National Park
    Los Glaciares|ar|Los Glaciares National Park
    Manú|pe|Manú National Park
    Corcovado|cr|Corcovado National Park
    Tortuguero|cr|Tortuguero National Park
  `),
};

/** Dishes with one undisputed home country. */
export const DISHES: Site[] = parseSites(`
    Paella|es
    Gazpacho|es
    Churros|es|Churro
    Bacalhau à Brás|pt
    Pastel de nata|pt
    Moussaka|gr
    Greek salad|gr
    Lasagne|it|Lasagna
    Pizza Margherita|it
    Tiramisu|it
    Carbonara|it
    Bouillabaisse|fr
    Ratatouille|fr
    Coq au vin|fr
    Croque monsieur|fr
    Fondue|ch
    Rösti|ch
    Wiener schnitzel|at
    Sachertorte|at
    Currywurst|de
    Pretzel|de
    Goulash|hu
    Lángos|hu
    Pierogi|pl
    Bigos|pl
    Borscht|ua
    Pelmeni|ru
    Blini|ru
    Svíčková|cz
    Sarmale|ro|Sarma (food)
    Khachapuri|ge
    Khinkali|ge
    Surströmming|se
    Smörgåstårta|se
    Smørrebrød|dk
    Hákarl|is
    Fårikål|no
    Lutefisk|no
    Brunost|no
    Karelian pasty|fi
    Fish and chips|gb
    Haggis|gb
    Full breakfast|gb
    Irish stew|ie
    Stroopwafel|nl
    Bitterballen|nl
    Moules-frites|be
    Baklava|tr
    Döner kebab|tr
    Koshary|eg
    Jollof rice|ng
    Bobotie|za
    Biltong|za
    Injera|et
    Tajine|ma
    Biryani|in
    Masala dosa|in
    Samosa|in
    Pad thai|th
    Tom yum|th
    Phở|vn|Pho
    Bánh mì|vn
    Rendang|id
    Nasi goreng|id
    Nasi lemak|my
    Chicken adobo|ph|Philippine adobo
    Kimchi|kr
    Bibimbap|kr
    Sushi|jp
    Ramen|jp
    Takoyaki|jp
    Okonomiyaki|jp
    Peking duck|cn
    Mapo tofu|cn
    Xiaolongbao|cn
    Tacos|mx|Taco
    Mole poblano|mx|Mole (sauce)
    Chiles en nogada|mx
    Ceviche|pe
    Feijoada|br|Feijoada (Brazilian dish)
    Asado|ar
    Arepa|ve
    Poutine|ca
    Pavlova|nz|Pavlova (dessert)
    Vegemite|au
    Hamburger|us
    Pecan pie|us
    Clam chowder|us
    Jerk chicken|jm|Jerk (cooking)
`);

/** Parks are large, so pins get more leeway there. */
const RADIUS_KM: Record<SiteKind, number> = { heritage: 5, castles: 5, volcanoes: 10, parks: 25 };

export const listSitePlaces = (kind: SiteKind): MapPlace[] =>
  SITES[kind].flatMap((site) => {
    const latlng = COORDINATES[site.id];
    return latlng ? [{ label: site.label, latlng, radiusKm: RADIUS_KM[kind] }] : [];
  });

export const listSitePhotos = (kind: SiteKind): (Site & { image: ImageRef })[] =>
  SITES[kind].flatMap((site) => {
    const image = findImage(kind, site.id);
    return image ? [{ ...site, image }] : [];
  });

export interface PhotoSubject {
  id: string;
  /** The first name is shown; all are accepted as answers. */
  names: string[];
  wikiTitle: string;
}

/** Lines are `name;alternative;…|Wikipedia title when it differs from the name`. */
function parseSubjects(text: string): PhotoSubject[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [nameList, wikiTitle] = line.split('|').map((part) => part.trim());
      const names = nameList.split(';').map((name) => name.trim());
      return { id: toMediaId(names[0]), names, wikiTitle: wikiTitle ?? names[0] };
    });
}

export const DOG_BREEDS = parseSubjects(`
  Labrador Retriever;Labrador
  Golden Retriever
  German Shepherd;Alsatian
  Poodle
  Dachshund;Sausage dog;Wiener dog
  Chihuahua|Chihuahua (dog breed)
  Pug
  Dalmatian|Dalmatian dog
  Siberian Husky;Husky
  Saint Bernard;St. Bernard;St Bernard|St. Bernard (dog breed)
  Border Collie
  Beagle
  Boxer|Boxer (dog breed)
  Great Dane
  Rottweiler
  Dobermann;Doberman;Doberman Pinscher
  English Bulldog;Bulldog|Bulldog
  French Bulldog
  Greyhound
  Shih Tzu
  Pekingese
  Yorkshire Terrier;Yorkie
  Bernese Mountain Dog
  English Cocker Spaniel;Cocker Spaniel
  Shar Pei
  Afghan Hound
  Basset Hound
  Bull Terrier
  Chow Chow
  Akita;Akita Inu|Akita (dog breed)
  Shiba Inu;Shiba
  Rough Collie;Collie
  Pembroke Welsh Corgi;Welsh Corgi;Corgi
  Norwegian Elkhound;Elkhound
  Norwegian Lundehund;Lundehund
  Norwegian Buhund;Buhund
  Newfoundland;Newfoundland dog|Newfoundland dog
  Samoyed|Samoyed dog
  Irish Setter
  Papillon|Papillon dog
  Pomeranian|Pomeranian dog
  Schnauzer;Standard Schnauzer|Standard Schnauzer
  Airedale Terrier
  Irish Wolfhound
  West Highland White Terrier;Westie
  Jack Russell Terrier;Jack Russell
  Australian Shepherd;Aussie
  Weimaraner
  Puli|Puli dog
  Whippet
`);

/** Photos for the animal clues; the first name matches the answer in clues.ts. */
export const ANIMAL_PHOTOS = parseSubjects(`
  Giraffe
  Elephant|African bush elephant
  Penguin|King penguin
  Octopus|Common octopus
  Kangaroo|Red kangaroo
  Polar bear
  Cheetah
  Blue whale
  Koala
  Giant panda
  Flamingo|American flamingo
  Owl|Eurasian eagle-owl
  Shark|Great white shark
  Dolphin|Common bottlenose dolphin
  Camel|Dromedary
  Bat|Greater mouse-eared bat
  Chameleon|Panther chameleon
  Hummingbird|Anna's hummingbird
  Crocodile|Nile crocodile
  Wolf
  Moose
  Bee|Western honey bee
  Snail|Helix pomatia
  Peacock|Indian peafowl
  Gorilla|Western lowland gorilla
  Sloth|Brown-throated sloth
  Lion
  Zebra|Plains zebra
  Platypus
  Ostrich|Common ostrich
  Puffin|Atlantic puffin
  Reindeer
  Walrus
  Narwhal
  Orca
  Beaver|Eurasian beaver
  Hedgehog|European hedgehog
  Tiger|Bengal tiger
  Hippopotamus
  Rhinoceros|White rhinoceros
  Komodo dragon
  Seahorse|Hippocampus hippocampus
  Woodpecker|Great spotted woodpecker
  Meerkat
  Tasmanian devil
`);
