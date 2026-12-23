import type { AnswerEntry } from '../../shared/answers';
import type { CategoryId } from '../../shared/types';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_ENTRIES, COUNTRY_NAMES, listCountryNames, type Country, type StatKey } from './countries';
import { COUNTRY_SETS } from './sets';
import { NORWAY_TOP10_LISTS } from './norwayStats';
import { addNorwegianAnswerAliases } from './norwegian';

export interface Top10Entry {
  id: string;
  names: string[];
  /** The value behind the rank, e.g. "8 849 m". */
  display: string | null;
  flagCode?: string;
}

export interface Top10List {
  id: string;
  title: string;
  /** Shared with other modes' topics about the same statistic, so a game asks about it only once. */
  theme?: string;
  category: CategoryId;
  question: string;
  /** Ranked, number one first. */
  entries: Top10Entry[];
  /** Wider set used to tell "not on the list" apart from gibberish. */
  universe: AnswerEntry[];
  suggestions: string[] | null;
}

const spaced = (value: number) => Math.round(value).toLocaleString('en-US').replace(/,/g, ' ');
const millions = (value: number) => `${(value / 1e6).toFixed(1)} million`;
const formatTonnes = (value: number) =>
  value >= 1e9 ? `${(value / 1e9).toFixed(1)} billion t` : value >= 1e6 ? `${(value / 1e6).toFixed(1)} million t` : `${spaced(value)} t`;

function rankCountries(
  id: string,
  title: string,
  question: string,
  stat: StatKey,
  format: (value: number) => string,
  options: { lowest?: boolean; filter?: (c: Country) => boolean; category?: CategoryId; place?: (c: Country) => string | undefined } = {},
): Top10List {
  const sorted = COUNTRIES.filter((c) => c.unMember && c.stats[stat] !== undefined && (options.filter?.(c) ?? true))
    .sort((a, b) => (options.lowest ? a.stats[stat]! - b.stats[stat]! : b.stats[stat]! - a.stats[stat]!));
  // A tie at the cutoff would make a correct 11th answer count as wrong.
  if (sorted.length > 10 && format(sorted[9].stats[stat]!) === format(sorted[10].stats[stat]!)) {
    throw new Error(`Top 10 list ${id} has a tie at 10th place`);
  }
  const ranked = sorted.slice(0, 10);
  return {
    id,
    title,
    theme: `stat-${stat}`,
    category: options.category ?? 'geography',
    question,
    entries: ranked.map((c) => {
      const place = options.place?.(c);
      const value = format(c.stats[stat]!);
      return { id: c.code, names: listCountryNames(c), display: place ? `${place}, ${value}` : value, flagCode: c.code };
    }),
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
  };
}

const inContinent = (continent: string) => (c: Country) => c.continent === continent;
const inAmericas = (c: Country) => c.continent === 'North America' || c.continent === 'South America';
const percent = (v: number) => `${v.toFixed(0)} %`;
const onePercentDecimal = (v: number) => `${v.toFixed(1)} %`;
const terawattHours = (v: number) => `${spaced(v)} TWh`;
const metres = (v: number) => `${spaced(v)} m`;
const kilometres = (v: number) => `${spaced(v)} km`;
const celsius = (v: number) => `${v.toFixed(1)} °C`;
const highestPlace = { place: (c: Country) => c.highestPoint };
const EU_CODES = new Set(COUNTRY_SETS.find((s) => s.id === 'eu')!.codes);

/** Lines are "name;alt;alt|display", number one first. */
function parseEntries(text: string): Top10Entry[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [names, display] = line.split('|').map((s) => s.trim());
      const all = names.split(';').map((s) => s.trim());
      return { id: all[0], names: all, display: display || null };
    });
}

function createList(id: string, title: string, category: CategoryId, question: string, text: string): Top10List {
  const entries = addNorwegianAnswerAliases(parseEntries(text), id);
  return { id, title, category, question, entries, universe: entries, suggestions: null };
}

/** Lines are "code|display"; answers are countries. */
function createCountryList(id: string, title: string, category: CategoryId, question: string, text: string): Top10List {
  const entries = parseEntries(text).map((e) => {
    const country = COUNTRY_BY_CODE.get(e.id);
    if (!country) throw new Error(`Unknown country code in top 10: ${e.id}`);
    return { id: country.code, names: listCountryNames(country), display: e.display, flagCode: country.code };
  });
  return { id, title, category, question, entries, universe: COUNTRY_ENTRIES, suggestions: COUNTRY_NAMES };
}

// Top 10 lists that cover the same facts as a ranking or higher/lower topic share its theme, so a board never offers both.
const SHARED_THEMES: Record<string, string> = {
  tourism: 'stat-tourists',
  usStatePopulation: 'usStates',
  norwegianMunicipalities: 'norwegianTowns',
  buildings: 'tallBuildings',
};

export const TOP10_LISTS: Top10List[] = [
  rankCountries('population', 'Most populous countries', 'Name the 10 countries with the most people', 'population', millions),
  rankCountries('area', 'Largest countries', 'Name the 10 largest countries by area', 'area', (v) => `${spaced(v)} km²`),
  rankCountries('smallest', 'Smallest countries', 'Name the 10 smallest countries by area', 'area', (v) => `${spaced(v)} km²`, { lowest: true }),
  rankCountries('europePopulation', 'Most populous in Europe', 'Name the 10 European countries with the most people', 'population', millions, { filter: inContinent('Europe') }),
  rankCountries('europeArea', 'Largest in Europe', 'Name the 10 largest European countries by area', 'area', (v) => `${spaced(v)} km²`, { filter: inContinent('Europe') }),
  rankCountries('africaPopulation', 'Most populous in Africa', 'Name the 10 African countries with the most people', 'population', millions, { filter: inContinent('Africa') }),
  rankCountries('africaArea', 'Largest in Africa', 'Name the 10 largest African countries by area', 'area', (v) => `${spaced(v)} km²`, { filter: inContinent('Africa') }),
  rankCountries('asiaPopulation', 'Most populous in Asia', 'Name the 10 Asian countries with the most people', 'population', millions, { filter: inContinent('Asia') }),
  rankCountries('asiaArea', 'Largest in Asia', 'Name the 10 largest Asian countries by area', 'area', (v) => `${spaced(v)} km²`, { filter: inContinent('Asia') }),
  rankCountries('americasPopulation', 'Most populous in the Americas', 'Name the 10 countries in the Americas with the most people', 'population', millions, {
    filter: (c) => c.continent === 'North America' || c.continent === 'South America',
  }),
  rankCountries('euPopulation', 'Most populous in the EU', 'Name the 10 EU countries with the most people', 'population', millions, { filter: (c) => EU_CODES.has(c.code) }),
  rankCountries('gdpPerCapita', 'Richest countries', 'Name the 10 countries with the highest GDP per person', 'gdpPerCapita', (v) => `$${spaced(v)}`),
  rankCountries('lifeExpectancy', 'Longest lives', 'Name the 10 countries with the highest life expectancy', 'lifeExpectancy', (v) => `${v.toFixed(1)} years`),
  rankCountries('density', 'Most crowded countries', 'Name the 10 most densely populated countries', 'populationDensity', (v) => `${spaced(v)} per km²`),
  rankCountries('oldest', 'Oldest populations', 'Name the 10 countries with the highest median age', 'medianAge', (v) => `${v.toFixed(1)} years`),
  rankCountries('youngest', 'Youngest populations', 'Name the 10 countries with the lowest median age', 'medianAge', (v) => `${v.toFixed(1)} years`, { lowest: true }),
  rankCountries('co2', 'Biggest CO₂ emitters per person', 'Name the 10 countries with the most CO₂ emissions per person', 'co2PerCapita', (v) => `${v.toFixed(1)} t`, { category: 'science' }),
  rankCountries('forest', 'Most forested countries', 'Name the 10 countries with the largest share of forest', 'forestShare', (v) => `${v.toFixed(0)} %`, { category: 'nature' }),
  rankCountries('tallest', 'Tallest people', 'Name the 10 countries where men are tallest on average', 'heightMen', (v) => `${v.toFixed(1)} cm`, { category: 'nature' }),
  rankCountries('coffee', 'Coffee producers', 'Name the 10 biggest coffee producers', 'coffee', formatTonnes, { category: 'food' }),
  rankCountries('cocoa', 'Cocoa producers', 'Name the 10 biggest cocoa producers', 'cocoa', formatTonnes, { category: 'food' }),
  rankCountries('bananas', 'Banana producers', 'Name the 10 biggest banana producers', 'bananas', formatTonnes, { category: 'food' }),
  rankCountries('wine', 'Wine producers', 'Name the 10 biggest wine producers', 'wine', formatTonnes, { category: 'food' }),
  rankCountries('leastPopulous', 'Least populous countries', 'Name the 10 countries with the fewest people', 'population', (v) => spaced(v), { lowest: true }),
  rankCountries('leastCrowded', 'Most sparsely populated', 'Name the 10 countries with the fewest people per km²', 'populationDensity', (v) => `${v.toFixed(1)} per km²`, { lowest: true }),
  rankCountries('smallestEurope', 'Smallest in Europe', 'Name the 10 smallest European countries by area', 'area', (v) => `${spaced(v)} km²`, { lowest: true, filter: inContinent('Europe') }),
  rankCountries('americasArea', 'Largest in the Americas', 'Name the 10 largest countries in the Americas by area', 'area', (v) => `${spaced(v)} km²`, { filter: inAmericas }),
  rankCountries('highestPoints', 'Highest points', 'Name the 10 countries with the highest mountain peaks', 'highestPoint', metres, highestPlace),
  rankCountries('africaHighestPoints', 'Highest points in Africa', 'Name the 10 African countries with the highest mountain peaks', 'highestPoint', metres, { ...highestPlace, filter: inContinent('Africa') }),
  rankCountries('americasHighestPoints', 'Highest points in the Americas', 'Name the 10 countries in the Americas with the highest mountain peaks', 'highestPoint', metres, { ...highestPlace, filter: inAmericas }),
  rankCountries('flattest', 'Lowest highest points', 'Name the 10 countries whose highest point is the lowest', 'highestPoint', metres, { lowest: true }),
  rankCountries('lowestPoints', 'Deepest depressions', 'Name the 10 countries with the lowest point on land', 'lowestPoint', metres, { lowest: true, place: (c) => c.lowestPoint }),
  rankCountries('meanElevation', 'Highest average elevation', 'Name the 10 countries with the highest average elevation', 'meanElevation', metres),
  rankCountries('coastline', 'Longest coastlines', 'Name the 10 countries with the longest coastline', 'coastline', kilometres),
  rankCountries('europeCoastline', 'Longest coastlines in Europe', 'Name the 10 European countries with the longest coastline', 'coastline', kilometres, { filter: inContinent('Europe') }),
  rankCountries('landBorders', 'Longest land borders', 'Name the 10 countries with the longest total land borders', 'landBorders', kilometres),
  rankCountries('coldest', 'Coldest countries', 'Name the 10 countries with the lowest average temperature (1991–2020)', 'temperature', celsius, { lowest: true, category: 'nature' }),
  rankCountries('europeWarmest', 'Warmest in Europe', 'Name the 10 European countries with the highest average temperature (1991–2020)', 'temperature', celsius, { filter: inContinent('Europe'), category: 'nature' }),
  rankCountries('wettest', 'Wettest countries', 'Name the 10 countries with the most rain and snow per year', 'precipitation', (v) => `${spaced(v)} mm`, { category: 'nature' }),
  rankCountries('driest', 'Driest countries', 'Name the 10 countries with the least rain and snow per year', 'precipitation', (v) => `${spaced(v)} mm`, { lowest: true, category: 'nature' }),
  rankCountries('rural', 'Most rural countries', 'Name the 10 countries with the smallest share of people in towns and cities', 'urbanShare', percent, { lowest: true }),
  rankCountries('fertility', 'Most children per woman', 'Name the 10 countries with the most children born per woman', 'fertilityRate', (v) => `${v.toFixed(1)} children`),
  rankCountries('co2Total', 'Biggest CO₂ emitters', 'Name the 10 countries with the highest total CO₂ emissions', 'co2Total', formatTonnes, { category: 'science' }),
  rankCountries('electricity', 'Most electricity per person', 'Name the 10 countries that generate the most electricity per person', 'electricityPerCapita', (v) => `${spaced(v)} kWh`, { category: 'science' }),
  rankCountries('meat', 'Biggest meat eaters', 'Name the 10 countries that eat the most meat per person', 'meatPerCapita', (v) => `${v.toFixed(1)} kg`, { category: 'food' }),
  rankCountries('alcohol', 'Biggest drinkers', 'Name the 10 countries that drink the most alcohol per adult', 'alcohol', (v) => `${v.toFixed(1)} l`, { category: 'food' }),
  rankCountries('rice', 'Rice producers', 'Name the 10 biggest rice producers', 'rice', formatTonnes, { category: 'food' }),
  rankCountries('potatoes', 'Potato producers', 'Name the 10 biggest potato producers', 'potatoes', formatTonnes, { category: 'food' }),
  rankCountries('beer', 'Biggest beer drinkers', 'Name the 10 countries that drink the most beer per adult', 'beer', (v) => `${v.toFixed(2)} l`, { category: 'food' }),
  rankCountries('apples', 'Apple producers', 'Name the 10 biggest apple producers', 'apples', formatTonnes, { category: 'food' }),
  rankCountries('avocados', 'Avocado producers', 'Name the 10 biggest avocado producers', 'avocados', formatTonnes, { category: 'food' }),
  rankCountries('oranges', 'Orange producers', 'Name the 10 biggest orange producers', 'oranges', formatTonnes, { category: 'food' }),
  rankCountries('tomatoes', 'Tomato producers', 'Name the 10 biggest tomato producers', 'tomatoes', formatTonnes, { category: 'food' }),
  rankCountries('wheat', 'Wheat producers', 'Name the 10 biggest wheat producers', 'wheat', formatTonnes, { category: 'food' }),
  rankCountries('maize', 'Maize producers', 'Name the 10 biggest maize producers', 'maize', formatTonnes, { category: 'food' }),
  rankCountries('palmOil', 'Palm oil producers', 'Name the 10 biggest palm oil producers', 'palmOil', formatTonnes, { category: 'food' }),
  rankCountries('cattle', 'Most cattle', 'Name the 10 countries with the most cattle', 'cattle', millions, { category: 'food' }),
  rankCountries('pigs', 'Most pigs', 'Name the 10 countries with the most pigs', 'pigs', millions, { category: 'food' }),
  rankCountries('milk', 'Milk producers', 'Name the 10 biggest milk producers', 'milk', formatTonnes, { category: 'food' }),
  rankCountries('fishEaters', 'Biggest fish eaters', 'Name the 10 countries that eat the most fish and seafood per person', 'fishPerCapita', (v) => `${v.toFixed(1)} kg`, { category: 'food' }),
  rankCountries('fishCatch', 'Fishing nations', 'Name the 10 countries that catch and farm the most fish and seafood', 'fishCatch', formatTonnes, { category: 'food' }),
  rankCountries('oil', 'Oil producers', 'Name the 10 biggest oil producers', 'oil', terawattHours),
  rankCountries('gas', 'Gas producers', 'Name the 10 biggest natural gas producers', 'gas', terawattHours),
  rankCountries('coal', 'Coal producers', 'Name the 10 biggest coal producers', 'coal', terawattHours),
  rankCountries('energyUse', 'Biggest energy users', 'Name the 10 countries that use the most energy per person', 'energyPerCapita', (v) => `${spaced(v)} kWh`, { category: 'science' }),
  rankCountries('nuclearElectricity', 'Most nuclear power', 'Name the 10 countries that get the largest share of their electricity from nuclear power', 'nuclearElectricity', onePercentDecimal, { category: 'science' }),
  rankCountries('windElectricity', 'Most wind power', 'Name the 10 countries that get the largest share of their electricity from wind', 'windElectricity', onePercentDecimal, { category: 'science' }),
  rankCountries('electricCars', 'Electric car countries', 'Name the 10 countries where the largest share of new cars are electric or plug-in hybrid', 'electricCars', percent, { category: 'science' }),
  rankCountries('happiest', 'Happiest countries', 'Name the 10 countries where people say they are happiest', 'happiness', (v) => v.toFixed(2)),
  rankCountries('shortestHours', 'Shortest working hours', 'Name the 10 countries where workers put in the fewest hours each year', 'workingHours', (v) => `${spaced(v)} hours`, { lowest: true }),
  rankCountries('soldiers', 'Biggest armies', 'Name the 10 countries with the most people in the armed forces', 'soldiers', (v) => spaced(v)),
  rankCountries('militarySpending', 'Biggest military spenders', 'Name the 10 countries that spend the largest share of GDP on the military', 'militarySpending', onePercentDecimal),
  rankCountries('airPassengers', 'Biggest airline countries', 'Name the 10 countries whose own airlines fly the most passengers', 'airPassengers', millions),
  rankCountries('dearBigMac', 'Most expensive Big Macs', 'Name the 10 countries outside the euro area with the most expensive Big Macs (2026)', 'bigMac', (v) => `$${v.toFixed(2)}`, { category: 'food' }),
  rankCountries('cheapBigMac', 'Cheapest Big Macs', 'Name the 10 countries with the cheapest Big Macs (2026, among those The Economist checks)', 'bigMac', (v) => `$${v.toFixed(2)}`, { lowest: true, category: 'food' }),
  createCountryList(
    'tourism',
    'Most visited countries',
    'geography',
    'Name the 10 most visited countries (international arrivals, 2019)',
    `
fr|89.4 million
es|83.5 million
us|79.3 million
cn|65.7 million
it|64.5 million
tr|51.2 million
mx|45.0 million
th|39.8 million
de|39.6 million
gb|39.4 million
`,
  ),
  createList(
    'mountains',
    'Highest mountains',
    'geography',
    'Name the 10 highest mountains in the world',
    `
Mount Everest;Everest;Chomolungma;Sagarmatha|8 849 m
K2|8 611 m
Kangchenjunga|8 586 m
Lhotse|8 516 m
Makalu|8 485 m
Cho Oyu|8 188 m
Dhaulagiri|8 167 m
Manaslu|8 163 m
Nanga Parbat|8 126 m
Annapurna|8 091 m
`,
  ),
  createList(
    'rivers',
    'Longest rivers',
    'geography',
    'Name the 10 longest rivers in the world',
    `
Nile|6 650 km
Amazon|6 400 km
Yangtze;Chang Jiang|6 300 km
Mississippi;Missouri;Mississippi-Missouri|6 275 km
Yenisey;Yenisei|5 539 km
Yellow River;Huang He|5 464 km
Ob;Irtysh;Ob-Irtysh|5 410 km
Paraná;Parana|4 880 km
Congo|4 700 km
Amur|4 444 km
`,
  ),
  createList(
    'lakes',
    'Largest lakes',
    'geography',
    'Name the 10 largest lakes in the world by area',
    `
Caspian Sea;Caspian|371 000 km²
Lake Superior;Superior|82 100 km²
Lake Victoria;Victoria|68 870 km²
Lake Huron;Huron|59 600 km²
Lake Michigan;Michigan|58 000 km²
Lake Tanganyika;Tanganyika|32 600 km²
Lake Baikal;Baikal|31 500 km²
Great Bear Lake;Great Bear|31 000 km²
Lake Malawi;Malawi;Lake Nyasa|29 500 km²
Great Slave Lake;Great Slave|27 200 km²
`,
  ),
  createList(
    'islands',
    'Largest islands',
    'geography',
    'Name the 10 largest islands in the world',
    `
Greenland|2 130 800 km²
New Guinea|785 753 km²
Borneo|748 168 km²
Madagascar|587 041 km²
Baffin Island;Baffin|507 451 km²
Sumatra|443 066 km²
Honshu|227 960 km²
Victoria Island|217 291 km²
Great Britain;Britain|209 331 km²
Ellesmere Island;Ellesmere|196 236 km²
`,
  ),
  createList(
    'cities',
    'Biggest cities',
    'geography',
    'Name the 10 biggest urban areas in the world (UN estimate, 2023)',
    `
Tokyo|37.2 million
Delhi;New Delhi|32.9 million
Shanghai|29.2 million
Dhaka|23.2 million
São Paulo;Sao Paulo|22.6 million
Mexico City|22.3 million
Cairo|22.2 million
Beijing;Peking|21.8 million
Mumbai;Bombay|21.3 million
Osaka|19.0 million
`,
  ),
  createList(
    'usStatePopulation',
    'Most populous US states',
    'geography',
    'Name the 10 US states with the most people (2023)',
    `
California|39.0 million
Texas|30.5 million
Florida|22.6 million
New York|19.6 million
Pennsylvania|13.0 million
Illinois|12.5 million
Ohio|11.8 million
Georgia|11.0 million
North Carolina|10.8 million
Michigan|10.0 million
`,
  ),
  createList(
    'usStateArea',
    'Largest US states',
    'geography',
    'Name the 10 largest US states by area',
    `
Alaska|1 723 337 km²
Texas|695 662 km²
California|423 967 km²
Montana|380 831 km²
New Mexico|314 917 km²
Arizona|295 234 km²
Nevada|286 380 km²
Colorado|269 601 km²
Oregon|254 799 km²
Wyoming|253 335 km²
`,
  ),
  createList(
    'norwegianMunicipalities',
    'Biggest Norwegian municipalities',
    'geography',
    'Name the 10 Norwegian municipalities with the most people (2024)',
    `
Oslo|717 710
Bergen|291 940
Trondheim|214 565
Stavanger|149 048
Bærum;Baerum|130 772
Kristiansand|116 986
Drammen|103 291
Asker|98 515
Lillestrøm;Lillestrom|92 421
Fredrikstad|84 595
`,
  ),
  createList(
    'buildings',
    'Tallest buildings',
    'culture',
    'Name the 10 tallest buildings in the world',
    `
Burj Khalifa|828 m
Merdeka 118;Merdeka|679 m
Shanghai Tower|632 m
Abraj Al-Bait Clock Tower;Makkah Clock Royal Tower;Abraj Al Bait;Mecca Clock Tower|601 m
Ping An Finance Center;Ping An|599 m
Lotte World Tower|555 m
One World Trade Center;Freedom Tower;One World Trade|541 m
Guangzhou CTF Finance Centre;Guangzhou CTF;Chow Tai Fook Centre|530 m
Tianjin CTF Finance Centre;Tianjin CTF|530 m
CITIC Tower;China Zun|528 m
`,
  ),
  createList(
    'languages',
    'Most spoken languages',
    'culture',
    'Name the 10 most spoken languages, counting second-language speakers (2023)',
    `
English|1 456 million
Mandarin;Mandarin Chinese;Chinese|1 138 million
Hindi|610 million
Spanish|559 million
French|310 million
Arabic;Standard Arabic|274 million
Bengali;Bangla|273 million
Portuguese|264 million
Russian|255 million
Urdu|232 million
`,
  ),
  createList(
    'films',
    'Highest-grossing films',
    'culture',
    'Name the 10 highest-grossing films of all time (mid-2025)',
    `
Avatar|$2.92 billion
Avengers: Endgame;Endgame|$2.80 billion
Avatar: The Way of Water;The Way of Water;Avatar 2|$2.32 billion
Titanic|$2.26 billion
Ne Zha 2;Nezha 2|$2.2 billion
Star Wars: The Force Awakens;The Force Awakens;Force Awakens|$2.07 billion
Avengers: Infinity War;Infinity War|$2.05 billion
Spider-Man: No Way Home;No Way Home|$1.92 billion
Inside Out 2|$1.70 billion
Jurassic World|$1.67 billion
`,
  ),
  createList(
    'moons',
    'Largest moons',
    'science',
    'Name the 10 largest moons in the solar system',
    `
Ganymede|5 268 km
Titan|5 149 km
Callisto|4 821 km
Io|3 643 km
The Moon;Moon;Luna|3 475 km
Europa|3 122 km
Triton|2 707 km
Titania|1 578 km
Rhea|1 528 km
Oberon|1 523 km
`,
  ),
  createList(
    'crust',
    "Elements in Earth's crust",
    'science',
    "Name the 10 most common elements in Earth's crust by mass",
    `
Oxygen|46.1 %
Silicon|28.2 %
Aluminium;Aluminum|8.2 %
Iron|5.6 %
Calcium|4.2 %
Sodium|2.4 %
Magnesium|2.3 %
Potassium|2.1 %
Titanium|0.57 %
Hydrogen|0.14 %
`,
  ),
  createList(
    'firstElements',
    'The first ten elements',
    'science',
    'Name the first 10 elements of the periodic table',
    `
Hydrogen|1
Helium|2
Lithium|3
Beryllium|4
Boron|5
Carbon|6
Nitrogen|7
Oxygen|8
Fluorine|9
Neon|10
`,
  ),
  createList(
    'air',
    'Gases in the air',
    'science',
    'Name the 10 most common gases in dry air',
    `
Nitrogen|78 %
Oxygen|21 %
Argon|0.93 %
Carbon dioxide;CO2|0.04 %
Neon|18 ppm
Helium|5 ppm
Methane|1.9 ppm
Krypton|1.1 ppm
Hydrogen|0.5 ppm
Nitrous oxide;Laughing gas;N2O|0.3 ppm
`,
  ),
  ...NORWAY_TOP10_LISTS,
].map((list) => (SHARED_THEMES[list.id] ? { ...list, theme: SHARED_THEMES[list.id] } : list));
