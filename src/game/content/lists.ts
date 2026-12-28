import type { CategoryId, Difficulty } from '../../shared/types';

/** Hand-curated values. Approximate figures are marked "approx." in their unit text. */
export interface ValueItem {
  /** Set where the text alone does not show whether International mode should skip it. */
  norwegian?: boolean;
  label: string;
  value: number;
  flagCode?: string;
  audioId?: string;
  level?: Difficulty;
}

export interface ValueList {
  id: string;
  title: string;
  question: string;
  lowLabel: string;
  highLabel: string;
  format: (value: number) => string;
  /** Items closer than this are never in the same round, to avoid near-ties. */
  minGap: (a: number, b: number) => boolean;
  items: ValueItem[];
  theme?: string;
  category?: CategoryId;
  /** The item to place is not named until it is placed. */
  hidden?: boolean;
}

export const relativeGap = (ratio: number) => (a: number, b: number) => Math.abs(a - b) >= ratio * Math.max(Math.abs(a), Math.abs(b));
export const absoluteGap = (gap: number) => (a: number, b: number) => Math.abs(a - b) >= gap;

export const number = (value: number) => Math.round(value).toLocaleString('en-US').replace(/,/g, ' ');
export const formatYear = (year: number) => (year < 0 ? `${-year} BC` : String(year));

function parseItems(text: string): ValueItem[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [label, value, flagCode] = line.split('|').map((s) => s.trim());
      return { label, value: Number(value), ...(flagCode ? { flagCode } : {}) };
    });
}

export const MEASURE_LISTS: ValueList[] = [
  {
    id: 'mountains',
    title: 'Mountain heights',
    question: 'Sort the mountains by height',
    lowLabel: 'Lowest',
    highLabel: 'Highest',
    format: (v) => `${number(v)} m`,
    minGap: relativeGap(0.02),
    items: parseItems(`
      Mount Everest|8849|np
      K2|8611|pk
      Kangchenjunga|8586|np
      Annapurna|8091|np
      Aconcagua|6961|ar
      Chimborazo|6263|ec
      Denali|6190|us
      Kilimanjaro|5895|tz
      Mount Elbrus|5642|ru
      Mount Kenya|5199|ke
      Mount Ararat|5137|tr
      Mont Blanc|4806|fr
      Matterhorn|4478|ch
      Mount Whitney|4421|us
      Mount Rainier|4392|us
      Mauna Kea|4207|us
      Grossglockner|3798|at
      Mount Fuji|3776|jp
      Teide|3715|es
      Aoraki / Mount Cook|3724|nz
      Mount Etna|3357|it
      Zugspitze|2962|de
      Mount Olympus|2918|gr
      Triglav|2864|si
      Galdhøpiggen|2469|no
      Mount Sinai|2285|eg
      Mount Kosciuszko|2228|au
      Kebnekaise|2097|se
      Ben Nevis|1345|gb
      Vesuvius|1281|it
      Table Mountain|1085|za
    `),
  },
  {
    id: 'norwegianMountains',
    title: 'Norwegian mountain heights',
    question: 'Sort the Norwegian mountains by height',
    lowLabel: 'Lowest',
    highLabel: 'Highest',
    format: (v) => `${number(v)} m`,
    minGap: absoluteGap(25),
    items: parseItems(`
      Galdhøpiggen|2469
      Store Skagastølstind|2405
      Snøhetta|2286
      Besshøe|2258
      Rondslottet|2178
      Hallingskarvet|1933
      Gaustatoppen|1883
      Jiehkkevárri|1834
      Hårteigen|1691
      Slogen|1564
      Romsdalshornet|1550
      Stetind|1392
      Trolltunga|1180
      Ulriken|643
      Preikestolen|604
      Fløyen|400
    `),
  },
  {
    id: 'rivers',
    title: 'River lengths',
    question: 'Sort the rivers by length',
    lowLabel: 'Shortest',
    highLabel: 'Longest',
    format: (v) => `${number(v)} km`,
    minGap: relativeGap(0.05),
    items: parseItems(`
      Nile|6650
      Yangtze|6300
      Yellow River|5464
      Congo|4700
      Mekong|4350
      Niger|4180
      Mississippi|3730
      Volga|3530
      Yukon|3190
      Indus|3180
      Danube|2850
      Euphrates|2800
      Murray|2508
      Ganges|2525
      Colorado|2330
      Orinoco|2140
      Don|1870
      Rhine|1230
      Elbe|1094
      Vistula|1047
      Loire|1006
      Seine|777
      Po|652
      Glomma|621
      Thames|346
      Jordan|251
    `),
  },
  {
    id: 'lakes',
    title: 'Lake areas',
    question: 'Sort the lakes by area',
    lowLabel: 'Smallest',
    highLabel: 'Largest',
    format: (v) => `${number(v)} km²`,
    minGap: relativeGap(0.06),
    items: parseItems(`
      Caspian Sea|371000
      Lake Superior|82100
      Lake Victoria|68870
      Lake Huron|59600
      Lake Tanganyika|32600
      Lake Baikal|31500
      Lake Malawi|29600
      Lake Erie|25700
      Lake Ontario|18960
      Lake Ladoga|17700
      Lake Onega|9700
      Lake Titicaca|8372
      Vänern|5650
      Lake Peipus|3555
      Vättern|1890
      Lake Inari|1040
      Lake Balaton|592
      Lake Geneva|580
      Lake Constance|536
      Lake Tahoe|497
      Lake Garda|370
      Mjøsa|365
      Loch Ness|56
    `),
  },
  {
    id: 'islands',
    title: 'Island areas',
    question: 'Sort the islands by area',
    lowLabel: 'Smallest',
    highLabel: 'Largest',
    format: (v) => `${number(v)} km²`,
    minGap: relativeGap(0.06),
    items: parseItems(`
      Greenland|2166000
      New Guinea|785750
      Borneo|743330
      Madagascar|587041
      Sumatra|473481
      Honshu|227960
      Great Britain|209331
      Sulawesi|180681
      Java|138800
      Cuba|104556
      Iceland|101826
      Ireland|84421
      Hokkaido|78719
      Hispaniola|76192
      Tasmania|68401
      Sri Lanka|65610
      Spitsbergen|37673
      Sicily|25711
      Sardinia|24090
      Jamaica|10991
      Cyprus|9251
      Corsica|8680
      Crete|8336
      Mallorca|3640
      Gotland|2994
      Hinnøya|2198
      Senja|1586
      Bornholm|588
      Malta|246
      Manhattan|59
    `),
  },
  {
    id: 'cities',
    title: 'City populations',
    question: 'Sort the cities by population of the urban area',
    lowLabel: 'Smallest',
    highLabel: 'Largest',
    format: (v) => `${v.toLocaleString('en-US', { maximumFractionDigits: 1 })} million (approx.)`,
    minGap: relativeGap(0.12),
    items: parseItems(`
      Tokyo|37.2|jp
      Delhi|33|in
      Shanghai|29|cn
      São Paulo|22.6|br
      Cairo|22|eg
      Mumbai|21.3|in
      New York|18.9|us
      Istanbul|15.8|tr
      Buenos Aires|15.6|ar
      Rio de Janeiro|13.7|br
      Moscow|12.7|ru
      Paris|11.2|fr
      London|9.7|gb
      Seoul|10|kr
      Hong Kong|7.6|hk
      Madrid|6.8|es
      Toronto|6.4|ca
      Singapore|6|sg
      Nairobi|5.3|ke
      Sydney|5.2|au
      Rome|4.3|it
      Berlin|3.6|de
      Athens|3.2|gr
      Vienna|2|at
      Warsaw|1.8|pl
      Stockholm|1.7|se
      Copenhagen|1.4|dk
      Oslo|1.1|no
      Reykjavík|0.14|is
    `),
  },
  {
    id: 'norwegianTowns',
    title: 'Norwegian municipality populations',
    question: 'Sort the municipalities by population',
    lowLabel: 'Fewest people',
    highLabel: 'Most people',
    format: (v) => `${number(v)} (approx.)`,
    minGap: relativeGap(0.08),
    items: parseItems(`
      Oslo|717000
      Bergen|291000
      Trondheim|214000
      Stavanger|148000
      Bærum|130000
      Kristiansand|116000
      Drammen|103000
      Fredrikstad|85000
      Tromsø|78000
      Sarpsborg|59000
      Skien|56000
      Bodø|53000
      Larvik|48000
      Arendal|46000
      Haugesund|38000
      Porsgrunn|37000
      Hamar|32000
      Lillehammer|29000
      Harstad|25000
      Steinkjer|24000
      Narvik|21500
      Alta|21000
      Hammerfest|11500
      Vadsø|5800
      Røros|5600
    `),
  },
  {
    id: 'usStates',
    title: 'US states by population',
    question: 'Sort the US states by population (2020 census)',
    lowLabel: 'Fewest people',
    highLabel: 'Most people',
    format: (v) => `${(v / 1e6).toFixed(1)} million`,
    minGap: relativeGap(0.06),
    items: parseItems(`
      California|39538223
      Texas|29145505
      Florida|21538187
      New York|20201249
      Pennsylvania|13002700
      Illinois|12812508
      Ohio|11799448
      Georgia|10711908
      Michigan|10077331
      New Jersey|9288994
      Virginia|8631393
      Washington|7705281
      Arizona|7151502
      Massachusetts|7029917
      Tennessee|6910840
      Colorado|5773714
      Minnesota|5706494
      Louisiana|4657757
      Oregon|4237256
      Utah|3271616
      Nevada|3104614
      Kansas|2937880
      New Mexico|2117522
      Idaho|1839106
      Hawaii|1455271
      Maine|1362359
      Montana|1084225
      Delaware|989948
      Alaska|733391
      Vermont|643077
      Wyoming|576851
    `),
  },
  {
    id: 'latitude',
    title: 'Furthest north',
    question: 'Sort the cities from south to north',
    lowLabel: 'Furthest south',
    highLabel: 'Furthest north',
    format: (v) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? 'N' : 'S'}`,
    minGap: absoluteGap(0.5),
    items: parseItems(`
      Longyearbyen|78.22|no
      Tromsø|69.65|no
      Murmansk|68.97|ru
      Reykjavík|64.15|is
      Nuuk|64.18|gl
      Trondheim|63.43|no
      Anchorage|61.22|us
      Helsinki|60.17|fi
      Oslo|59.91|no
      Stockholm|59.33|se
      Edinburgh|55.95|gb
      Moscow|55.76|ru
      Copenhagen|55.68|dk
      Berlin|52.52|de
      London|51.51|gb
      Vancouver|49.28|ca
      Paris|48.86|fr
      Seattle|47.61|us
      Montreal|45.5|ca
      Toronto|43.65|ca
      Rome|41.9|it
      New York|40.71|us
      Madrid|40.42|es
      Beijing|39.9|cn
      Tokyo|35.68|jp
      Los Angeles|34.05|us
      Cairo|30.04|eg
      Miami|25.76|us
      Dubai|25.2|ae
      Havana|23.11|cu
      Mexico City|19.43|mx
      Bangkok|13.76|th
      Singapore|1.35|sg
      Nairobi|-1.29|ke
      Jakarta|-6.21|id
      Lima|-12.05|pe
      Rio de Janeiro|-22.91|br
      Johannesburg|-26.2|za
      Sydney|-33.87|au
      Buenos Aires|-34.6|ar
      Auckland|-36.85|nz
      Wellington|-41.29|nz
      Ushuaia|-54.8|ar
    `),
  },
  {
    id: 'tallBuildings',
    title: 'Building heights',
    question: 'Sort the buildings by height',
    lowLabel: 'Lowest',
    highLabel: 'Tallest',
    format: (v) => `${number(v)} m`,
    minGap: relativeGap(0.03),
    items: parseItems(`
      Burj Khalifa|828|ae
      Merdeka 118|679|my
      Shanghai Tower|632|cn
      Abraj Al-Bait Clock Tower|601|sa
      CN Tower|553|ca
      One World Trade Center|541|us
      Taipei 101|508|tw
      Petronas Towers|452|my
      Willis Tower|442|us
      Empire State Building|381|us
      Eiffel Tower|330|fr
      Chrysler Building|319|us
      The Shard|310|gb
      Turning Torso|190|se
      Space Needle|184|us
      Cologne Cathedral|157|de
      Great Pyramid of Giza|139|eg
      Oslo Plaza|117|no
      Big Ben's Elizabeth Tower|96|gb
      Mjøstårnet|85|no
      Leaning Tower of Pisa|56|it
    `),
  },
  {
    id: 'waterfalls',
    title: 'Waterfall heights',
    question: 'Sort the waterfalls by total drop',
    lowLabel: 'Lowest',
    highLabel: 'Highest',
    format: (v) => `${number(v)} m`,
    minGap: relativeGap(0.05),
    items: parseItems(`
      Angel Falls|979|ve
      Tugela Falls|948|za
      Vinnufossen|860|no
      Gocta Falls|771|pe
      Yosemite Falls|739|us
      Mardalsfossen|705|no
      Sutherland Falls|580|nz
      Jog Falls|253|in
      Kaieteur Falls|226|gy
      Multnomah Falls|189|us
      Vøringsfossen|182|no
      Låtefossen|165|no
      Victoria Falls|108|zm
      Iguazu Falls|82|ar
      Skógafoss|60|is
      Niagara Falls|51|ca
      Dettifoss|44|is
      Gullfoss|32|is
      Rhine Falls|23|ch
    `),
  },
  {
    id: 'deserts',
    title: 'Desert areas',
    question: 'Sort the deserts by area (approx.)',
    lowLabel: 'Smallest',
    highLabel: 'Largest',
    format: (v) => `${number(v)} km²`,
    minGap: relativeGap(0.1),
    items: parseItems(`
      Antarctic polar desert|14000000
      Sahara|9200000
      Arabian Desert|2330000
      Gobi Desert|1295000|mn
      Kalahari Desert|900000|bw
      Patagonian Desert|673000|ar
      Syrian Desert|500000
      Karakum Desert|350000|tm
      Taklamakan Desert|337000|cn
      Thar Desert|200000|in
      Mojave Desert|124000|us
      Atacama Desert|105000|cl
      Namib Desert|81000|na
    `),
  },
  {
    id: 'animalSpeeds',
    category: 'nature',
    title: 'Animal top speeds',
    question: 'Sort the animals by top speed',
    lowLabel: 'Slowest',
    highLabel: 'Fastest',
    format: (v) => `${v < 1 ? v : number(v)} km/h (approx.)`,
    minGap: relativeGap(0.12),
    items: parseItems(`
      Peregrine falcon (diving)|390
      Cheetah|110
      Pronghorn|88
      Lion|80
      Greyhound|72
      Racehorse|70
      Giraffe|60
      Grizzly bear|56
      House cat|48
      Usain Bolt|44.7
      African elephant|40
      Hippopotamus|30
      Squirrel|20
      Chicken|14
      Galápagos tortoise|0.3
      Garden snail|0.05
    `),
  },
  {
    id: 'animalWeights',
    category: 'nature',
    title: 'Animal weights',
    question: 'Sort the animals by typical adult weight',
    lowLabel: 'Lightest',
    highLabel: 'Heaviest',
    format: (v) => (v < 1 ? `${number(v * 1000)} g (approx.)` : `${number(v)} kg (approx.)`),
    minGap: relativeGap(0.2),
    items: parseItems(`
      Blue whale|150000
      African elephant|6000
      Hippopotamus|1500
      Giraffe|1200
      Moose|500
      Polar bear|450
      Grizzly bear|300
      Lion|190
      Ostrich|120
      Human|70
      Wolf|40
      Emperor penguin|30
      Red fox|6
      House cat|4.5
      Chicken|2.5
      Hedgehog|0.8
      Hamster|0.15
      Hummingbird|0.003
    `),
  },
  {
    id: 'spaceBodies',
    category: 'science',
    title: 'Planet and moon diameters',
    question: 'Sort them by diameter',
    lowLabel: 'Smallest',
    highLabel: 'Largest',
    format: (v) => `${number(v)} km`,
    minGap: relativeGap(0.04),
    items: parseItems(`
      The Sun|1392700
      Jupiter|139820
      Saturn|116460
      Uranus|50724
      Neptune|49244
      Earth|12742
      Venus|12104
      Mars|6779
      Ganymede|5268
      Titan|5150
      Mercury|4879
      The Moon|3474
      Europa|3122
      Pluto|2377
      Ceres|940
    `),
  },
  {
    id: 'seas',
    title: 'Ocean and sea areas',
    question: 'Sort the oceans and seas by area (approx.)',
    lowLabel: 'Smallest',
    highLabel: 'Largest',
    format: (v) => `${number(v)} km²`,
    minGap: relativeGap(0.1),
    items: parseItems(`
      Pacific Ocean|165200000
      Atlantic Ocean|106500000
      Indian Ocean|70600000
      Southern Ocean|21960000
      Arctic Ocean|15560000
      South China Sea|3500000
      Caribbean Sea|2750000
      Mediterranean Sea|2500000
      Bering Sea|2000000
      Gulf of Mexico|1600000
      Norwegian Sea|1380000
      Hudson Bay|1230000
      Sea of Japan|980000
      North Sea|570000
      Red Sea|438000
      Black Sea|436000
      Baltic Sea|377000
      Adriatic Sea|138000
    `),
  },
];

export const TIMELINE_LISTS: ValueList[] = [
  {
    id: 'history',
    category: 'history',
    title: 'Historic events',
    question: 'Put the events in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      The Great Pyramid of Giza is built|-2560
      Battle of Marathon|-490
      Alexander the Great dies|-323
      Julius Caesar is assassinated|-44
      Fall of the Western Roman Empire|476
      Vikings raid Lindisfarne|793
      Battle of Hastings|1066
      Magna Carta is signed|1215
      The Black Death reaches Europe|1347
      Fall of Constantinople|1453
      Columbus reaches the Americas|1492
      Luther posts his 95 theses|1517
      The Spanish Armada is defeated|1588
      The Mayflower sails to America|1620
      Great Fire of London|1666
      US Declaration of Independence|1776
      Storming of the Bastille|1789
      Battle of Waterloo|1815
      US Civil War begins|1861
      Germany is unified|1871
      The Titanic sinks|1912
      World War I begins|1914
      The Russian Revolution|1917
      Wall Street Crash|1929
      World War II begins|1939
      The United Nations is founded|1945
      India becomes independent|1947
      Cuban Missile Crisis|1962
      John F. Kennedy is assassinated|1963
      The Chernobyl disaster|1986
      The Berlin Wall falls|1989
      The Soviet Union dissolves|1991
      Nelson Mandela becomes president|1994
      The 9/11 attacks|2001
      Lehman Brothers collapses|2008
      The Brexit referendum|2016
      COVID-19 is declared a pandemic|2020
    `),
  },
  {
    id: 'science',
    category: 'science',
    title: 'Scientific discoveries',
    question: 'Put the discoveries in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Copernicus publishes the heliocentric model|1543
      Galileo discovers Jupiter's moons|1610
      Newton publishes Principia|1687
      Uranus is discovered|1781
      Jenner's smallpox vaccine|1796
      Faraday discovers electromagnetic induction|1831
      Darwin publishes On the Origin of Species|1859
      Mendeleev's periodic table|1869
      Röntgen discovers X-rays|1895
      Becquerel discovers radioactivity|1896
      The electron is discovered|1897
      Einstein's special relativity|1905
      Rutherford discovers the atomic nucleus|1911
      Einstein's general relativity|1915
      Fleming discovers penicillin|1928
      Hubble shows the universe is expanding|1929
      Pluto is discovered|1930
      Nuclear fission is discovered|1938
      The structure of DNA is described|1953
      Cosmic microwave background is detected|1965
      First planet found around a Sun-like star|1995
      Dolly the sheep is cloned|1996
      The Human Genome Project is completed|2003
      The Higgs boson is found|2012
      Gravitational waves are detected|2015
      First image of a black hole|2019
    `),
  },
  {
    id: 'inventions',
    category: 'science',
    title: 'Inventions',
    question: 'Put the inventions in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Gutenberg's printing press|1440
      The telescope|1608
      Newcomen's steam engine|1712
      First hot air balloon flight|1783
      Volta's battery|1800
      First steam locomotive|1804
      First photograph|1826
      First Morse telegraph message|1844
      Dynamite|1867
      The telephone|1876
      Edison's light bulb|1879
      Benz's motor car|1886
      Marconi's radio|1895
      The Wright brothers' aeroplane|1903
      The zip fastener|1913
      The Norwegian cheese slicer|1925
      Television demonstrated|1926
      The aerosol spray can (Norwegian)|1927
      First jet aircraft flight|1939
      ENIAC computer|1945
      The transistor|1947
      The laser|1960
      ARPANET, the first internet link|1969
      First mobile phone call|1973
      The IBM PC|1981
      The World Wide Web goes public|1991
      The iPhone|2007
      Bitcoin|2009
      ChatGPT|2022
    `),
  },
  {
    id: 'space',
    category: 'science',
    title: 'Space exploration',
    question: 'Put the space milestones in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Sputnik 1 is launched|1957
      Yuri Gagarin orbits Earth|1961
      Valentina Tereshkova, first woman in space|1963
      First spacewalk|1965
      Apollo 11 lands on the Moon|1969
      Apollo 13 accident|1970
      Voyager 1 is launched|1977
      First Space Shuttle flight|1981
      Challenger disaster|1986
      Hubble Space Telescope is launched|1990
      Mars Pathfinder lands|1997
      First module of the ISS is launched|1998
      Curiosity rover lands on Mars|2012
      Philae lands on a comet|2014
      New Horizons flies past Pluto|2015
      Chang'e 4 lands on the far side of the Moon|2019
      SpaceX flies its first crew|2020
      James Webb Space Telescope is launched|2021
    `),
  },
  {
    id: 'norwegianHistory',
    category: 'history',
    title: 'Norwegian history',
    question: 'Put the events in Norwegian history in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Battle of Hafrsfjord|872
      Battle of Stiklestad|1030
      Black Death reaches Norway|1349
      The Kalmar Union is formed|1397
      The Reformation in Norway|1537
      Christiania is founded after the Oslo fire|1624
      Kristiansand is founded|1641
      The Constitution is signed at Eidsvoll|1814
      Holmenkollen's first ski jumping competition|1892
      Hurtigruten's first voyage|1893
      The union with Sweden is dissolved|1905
      Bergensbanen railway opens|1909
      Amundsen reaches the South Pole|1911
      Women get the right to vote|1913
      Germany invades Norway|1940
      Norway joins NATO|1949
      Oslo hosts the Winter Olympics|1952
      Oil is discovered at Ekofisk|1969
      First EU referendum|1972
      Gro Harlem Brundtland becomes prime minister|1981
      Norway's first Eurovision win|1985
      The oil fund is created|1990
      Lillehammer hosts the Winter Olympics|1994
      The Oslo Opera House opens|2008
      The 22 July attacks|2011
    `),
  },
  {
    id: 'buildings',
    category: 'history',
    title: 'Famous buildings',
    question: 'Sort the buildings by when they were completed',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Great Pyramid of Giza|-2560|eg
      The Parthenon|-432|gr
      The Colosseum|80|it
      Hagia Sophia|537|tr
      Leaning Tower of Pisa|1372|it
      St. Peter's Basilica|1626|va
      Taj Mahal|1653|in
      Royal Palace in Oslo|1849|no
      Big Ben|1859|gb
      Brooklyn Bridge|1883|us
      Statue of Liberty|1886|us
      Eiffel Tower|1889|fr
      Tower Bridge|1894|gb
      Empire State Building|1931|us
      Golden Gate Bridge|1937|us
      Atomium|1958|be
      Space Needle|1962|us
      Sydney Opera House|1973|au
      CN Tower|1976|ca
      Petronas Towers|1998|my
      Oslo Opera House|2008|no
      Burj Khalifa|2010|ae
      The Shard|2012|gb
    `),
  },
  {
    id: 'olympics',
    category: 'sport',
    title: 'Olympic hosts',
    theme: 'summerOlympics',
    question: 'Put the Olympic Games in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      St. Louis (Summer)|1904|us
      Stockholm (Summer)|1912|se
      Antwerp (Summer)|1920|be
      Chamonix (Winter)|1924|fr
      Amsterdam (Summer)|1928|nl
      Berlin (Summer)|1936|de
      Oslo (Winter)|1952|no
      Melbourne (Summer)|1956|au
      Squaw Valley (Winter)|1960|us
      Grenoble (Winter)|1968|fr
      Munich (Summer)|1972|de
      Montreal (Summer)|1976|ca
      Moscow (Summer)|1980|ru
      Sarajevo (Winter)|1984|ba
      Seoul (Summer)|1988|kr
      Barcelona (Summer)|1992|es
      Lillehammer (Winter)|1994|no
      Atlanta (Summer)|1996|us
      Nagano (Winter)|1998|jp
      Sydney (Summer)|2000|au
      Salt Lake City (Winter)|2002|us
      Turin (Winter)|2006|it
      Beijing (Summer)|2008|cn
      Vancouver (Winter)|2010|ca
      Sochi (Winter)|2014|ru
      Rio de Janeiro (Summer)|2016|br
      PyeongChang (Winter)|2018|kr
      Milan–Cortina (Winter)|2026|it
    `),
  },
  {
    id: 'independence',
    category: 'history',
    title: 'Independence years',
    question: 'Sort the countries by when they became independent',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      United States|1776|us
      Haiti|1804|ht
      Mexico|1821|mx
      Brazil|1822|br
      Belgium|1830|be
      Norway|1905|no
      Finland|1917|fi
      Ireland|1922|ie
      Iceland|1944|is
      Philippines|1946|ph
      India|1947|in
      Israel|1948|il
      Ghana|1957|gh
      Nigeria|1960|ng
      Algeria|1962|dz
      Kenya|1963|ke
      Singapore|1965|sg
      Bangladesh|1971|bd
      Mozambique|1975|mz
      Zimbabwe|1980|zw
      Namibia|1990|na
      Ukraine|1991|ua
      Eritrea|1993|er
      East Timor|2002|tl
      Montenegro|2006|me
      Kosovo|2008|xk
      South Sudan|2011|ss
    `),
  },
  {
    id: 'wars',
    category: 'history',
    title: 'Wars and treaties',
    question: 'Put the wars and treaties in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Battle of Hastings|1066
      Magna Carta is sealed|1215
      The Hundred Years' War begins|1337
      Treaty of Tordesillas|1494
      The Thirty Years' War begins|1618
      Peace of Westphalia|1648
      Treaty of Kiel|1814
      Battle of Waterloo|1815
      The Crimean War begins|1853
      The American Civil War begins|1861
      The Franco-Prussian War begins|1870
      World War I begins|1914
      Treaty of Versailles|1919
      The Spanish Civil War begins|1936
      World War II begins|1939
      The United Nations is founded|1945
      The Korean War begins|1950
      Treaty of Rome|1957
      Cuban Missile Crisis|1962
      The Vietnam War ends|1975
      The Falklands War|1982
      The Berlin Wall falls|1989
      Operation Desert Storm|1991
      Dayton Agreement|1995
      Good Friday Agreement|1998
      Russia's full-scale invasion of Ukraine|2022
    `),
  },
  {
    id: 'eurovision',
    category: 'music',
    title: 'Eurovision winners',
    question: 'Put the Eurovision winners in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Lys Assia – Refrain|1956|ch
      ABBA – Waterloo|1974|se
      Brotherhood of Man – Save Your Kisses for Me|1976|gb
      Johnny Logan – What's Another Year|1980|ie
      Bucks Fizz – Making Your Mind Up|1981|gb
      Bobbysocks – La det swinge|1985|no
      Johnny Logan – Hold Me Now|1987|ie
      Céline Dion – Ne partez pas sans moi|1988|ch
      Secret Garden – Nocturne|1995|no
      Katrina and the Waves – Love Shine a Light|1997|gb
      Dana International – Diva|1998|il
      Olsen Brothers – Fly on the Wings of Love|2000|dk
      Ruslana – Wild Dances|2004|ua
      Helena Paparizou – My Number One|2005|gr
      Lordi – Hard Rock Hallelujah|2006|fi
      Dima Bilan – Believe|2008|ru
      Alexander Rybak – Fairytale|2009|no
      Lena – Satellite|2010|de
      Loreen – Euphoria|2012|se
      Emmelie de Forest – Only Teardrops|2013|dk
      Conchita Wurst – Rise Like a Phoenix|2014|at
      Måns Zelmerlöw – Heroes|2015|se
      Salvador Sobral – Amar pelos dois|2017|pt
      Netta – Toy|2018|il
      Duncan Laurence – Arcade|2019|nl
      Måneskin – Zitti e buoni|2021|it
      Kalush Orchestra – Stefania|2022|ua
      Loreen – Tattoo|2023|se
      Nemo – The Code|2024|ch
      JJ – Wasted Love|2025|at
      Dara – Bangaranga|2026|bg
    `),
  },
  {
    id: 'norwegianInventions',
    category: 'science',
    title: 'Norwegian inventions',
    question: 'Put the Norwegian inventions and firsts in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Ivar Aasen's grammar of Norwegian dialects|1848
      Huitfeldt's ski binding|1894
      The Birkeland–Eyde process for fertiliser|1903
      Thor Bjørklund's cheese slicer|1925
      Erik Rotheim's aerosol spray can|1927
      Laerdal's Resusci Anne CPR doll|1960
      The Simula 67 programming language|1967
      First salmon farmed in a sea cage, on Hitra|1970
      Tomra's reverse vending machine|1972
      The Opera web browser goes public|1996
      Kahoot! launches|2013
    `),
  },
  {
    id: 'empires',
    category: 'history',
    title: 'Empires and rulers',
    question: 'Put the events in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Alexander the Great dies|-323
      Qin Shi Huang unifies China|-221
      Augustus becomes the first Roman emperor|-27
      The Western Roman Empire falls|476
      Charlemagne is crowned emperor|800
      Genghis Khan is proclaimed Great Khan|1206
      The Ottoman Empire is founded|1299
      The Ming dynasty is founded|1368
      The Ottomans take Constantinople|1453
      The Aztec capital Tenochtitlan falls|1521
      The Mughal Empire is founded|1526
      The British East India Company is founded|1600
      Napoleon crowns himself emperor|1804
      The Holy Roman Empire is dissolved|1806
      The German Empire is proclaimed|1871
      The last Chinese emperor abdicates|1912
      The Russian tsar abdicates|1917
      The Ottoman Empire is abolished|1922
      The Soviet Union is dissolved|1991
    `),
  },
  {
    id: 'explorers',
    category: 'history',
    title: 'Famous explorers',
    question: 'Put the expeditions in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Leif Erikson reaches North America|1000
      Marco Polo reaches China|1275
      Ibn Battuta sets off from Tangier|1325
      Columbus reaches the Americas|1492
      Vasco da Gama reaches India by sea|1498
      Magellan's fleet sets off around the world|1519
      Abel Tasman reaches New Zealand|1642
      James Cook reaches Australia's east coast|1770
      Lewis and Clark set off westward|1804
      Livingstone sees Victoria Falls|1855
      Nansen crosses Greenland on skis|1888
      Amundsen completes the Northwest Passage|1906
      Amundsen reaches the South Pole|1911
      Shackleton's Endurance sets off|1914
      The Kon-Tiki expedition|1947
      Hillary and Norgay climb Everest|1953
      Piccard and Walsh reach the bottom of the Mariana Trench|1960
      Armstrong walks on the Moon|1969
      Børge Ousland crosses Antarctica alone|1997
    `),
  },
  {
    id: 'music',
    category: 'music',
    title: 'Music history',
    question: 'Put the events in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Vivaldi's The Four Seasons is published|1725
      Mozart is born|1756
      Beethoven's Ninth Symphony premieres|1824
      Grieg's Peer Gynt music premieres|1876
      Edison records sound on his phonograph|1877
      Elvis Presley releases "Heartbreak Hotel"|1956
      The Beatles release their first album|1963
      The Woodstock festival|1969
      ABBA wins Eurovision with "Waterloo"|1974
      Queen releases "Bohemian Rhapsody"|1975
      MTV starts broadcasting|1981
      Michael Jackson releases "Thriller"|1982
      The Live Aid concerts|1985
      Nirvana releases "Nevermind"|1991
      Napster launches|1999
      Apple launches the iPod|2001
      Spotify launches|2008
      "Gangnam Style" is released|2012
    `),
  },
  {
    id: 'sports',
    category: 'sport',
    title: 'Sports history',
    question: 'Put the events in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      The first recorded ancient Olympic Games|-776
      The Football Association is founded in England|1863
      The first Wimbledon championship|1877
      The first Holmenkollen ski jumping|1892
      The first modern Olympics, in Athens|1896
      The first Tour de France|1903
      The first Winter Olympics, in Chamonix|1924
      The first football World Cup|1930
      Jesse Owens wins four golds in Berlin|1936
      Oslo hosts the Winter Olympics|1952
      Roger Bannister runs the first sub-four-minute mile|1954
      Pelé wins his first World Cup|1958
      The first Super Bowl|1967
      Lillehammer hosts the Winter Olympics|1994
      Norway wins its first women's handball world title|1999
      Michael Phelps wins eight golds in Beijing|2008
      Usain Bolt runs 100 m in 9.58 seconds|2009
      Magnus Carlsen becomes world chess champion|2013
    `),
  },
  {
    id: 'digital',
    category: 'science',
    title: 'The digital age',
    question: 'Put the events in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      The ENIAC computer is unveiled|1946
      The transistor is invented|1947
      The first email is sent|1971
      The first handheld mobile phone call|1973
      Apple is founded|1976
      The IBM PC goes on sale|1981
      The first .com domain is registered|1985
      Tim Berners-Lee proposes the World Wide Web|1989
      The first text message (SMS) is sent|1992
      Google is founded|1998
      Wikipedia launches|2001
      Facebook launches|2004
      YouTube launches|2005
      The iPhone is unveiled|2007
      Bitcoin launches|2009
      Instagram launches|2010
      Pokémon Go is released|2016
      ChatGPT is released|2022
    `),
  },
  {
    id: 'artAndBooks',
    category: 'culture',
    title: 'Art and books',
    question: 'Put the works in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Leonardo begins the Mona Lisa|1503
      Michelangelo finishes the Sistine Chapel ceiling|1512
      Don Quixote is published|1605
      The Louvre opens as a museum|1793
      Pride and Prejudice is published|1813
      Frankenstein is published|1818
      Moby-Dick is published|1851
      War and Peace is published in full|1869
      Ibsen's A Doll's House premieres|1879
      Van Gogh paints The Starry Night|1889
      Hamsun's Hunger is published|1890
      Munch paints The Scream|1893
      Sigrid Undset wins the Nobel Prize in Literature|1928
      Picasso paints Guernica|1937
      Orwell's Nineteen Eighty-Four is published|1949
      Warhol shows his Campbell's Soup Cans|1962
      Harry Potter and the Philosopher's Stone is published|1997
      Jon Fosse wins the Nobel Prize in Literature|2023
    `),
  },
  {
    id: 'disasters',
    category: 'history',
    title: 'Disasters',
    question: 'Put the disasters in order',
    lowLabel: 'Oldest',
    highLabel: 'Newest',
    format: formatYear,
    minGap: absoluteGap(1),
    items: parseItems(`
      Vesuvius buries Pompeii|79
      The Black Death reaches Europe|1347
      The Great Fire of London|1666
      The Lisbon earthquake|1755
      Mount Tambora erupts|1815
      The Great Chicago Fire|1871
      Krakatoa erupts|1883
      The San Francisco earthquake|1906
      The Titanic sinks|1912
      The Spanish flu pandemic begins|1918
      The Hindenburg airship burns|1937
      Mount St. Helens erupts|1980
      The Chernobyl nuclear disaster|1986
      The Scandinavian Star ferry fire|1990
      The Indian Ocean tsunami|2004
      Hurricane Katrina hits New Orleans|2005
      Eyjafjallajökull's ash cloud grounds European flights|2010
      The Fukushima nuclear disaster|2011
      COVID-19 is declared a pandemic|2020
    `),
  },
];
