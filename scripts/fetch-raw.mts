// Downloads raw source data into data/raw. Run with: npx tsx scripts/fetch-raw.mts
import { mkdir, writeFile } from 'node:fs/promises';

const RAW_DIR = new URL('../data/raw/', import.meta.url);
const USER_AGENT = 'geobox-content-builder/0.1 (party game, offline data build)';

export const OWID_STATS = {
  population: 'population',
  populationDensity: 'population-density',
  gdpPerCapita: 'gdp-per-capita-worldbank',
  lifeExpectancy: 'life-expectancy',
  medianAge: 'median-age',
  co2PerCapita: 'co-emissions-per-capita',
  forestShare: 'forest-area-as-share-of-land-area',
  tourists: 'international-tourist-trips',
  coffee: 'coffee-bean-production',
  cocoa: 'cocoa-bean-production',
  bananas: 'banana-production',
  wine: 'wine-production',
  heightMen: 'average-height-of-men-for-selected-countries',
  urbanShare: 'share-of-population-urban',
  internetShare: 'share-of-individuals-using-the-internet',
  fertilityRate: 'children-born-per-woman',
  obesity: 'share-of-adults-defined-as-obese',
  alcohol: 'total-alcohol-consumption-per-capita-litres-of-pure-alcohol',
  meatPerCapita: 'meat-supply-per-person',
  rice: 'rice-production',
  potatoes: 'potato-production',
  precipitation: 'average-precipitation-per-year',
  agriculturalLand: 'share-of-land-area-used-for-agriculture',
  protectedLand: 'terrestrial-protected-areas',
  co2Total: 'annual-co2-emissions-per-country',
  renewableElectricity: 'share-electricity-renewables',
  electricityPerCapita: 'per-capita-electricity-generation',
  beer: 'beer-consumption-per-person',
  apples: 'apple-production',
  avocados: 'avocado-production',
  oranges: 'orange-production',
  tomatoes: 'tomato-production',
  wheat: 'wheat-production',
  maize: 'maize-production',
  palmOil: 'palm-oil-production',
  cattle: 'cattle-livestock-count-heads',
  pigs: 'pig-livestock-count-heads',
  milk: 'milk-production-tonnes',
  milkPerCapita: 'per-capita-milk-consumption',
  eggsPerCapita: 'per-capita-egg-consumption-kilograms-per-year',
  fishPerCapita: 'fish-and-seafood-consumption-per-capita',
  fishCatch: 'fish-seafood-production',
  cerealYield: 'cereal-yield',
  oil: 'oil-production-by-country',
  gas: 'gas-production-by-country',
  coal: 'coal-production-by-country',
  energyPerCapita: 'per-capita-energy-use',
  nuclearElectricity: 'share-electricity-nuclear',
  windElectricity: 'share-electricity-wind',
  electricCars: 'electric-car-sales-share',
  happiness: 'happiness-cantril-ladder',
  humanDevelopment: 'human-development-index',
  corruption: 'ti-corruption-perception-index',
  schooling: 'average-years-of-schooling',
  workingHours: 'annual-working-hours-per-worker',
  smokers: 'share-of-adults-who-smoke',
  homicides: 'homicide-rate-unodc',
  soldiers: 'armed-forces-personnel',
  militarySpending: 'military-spending-as-a-share-of-gdp-sipri',
  womenInParliament: 'share-of-women-in-parliament',
  mobilePhones: 'mobile-cellular-subscriptions-per-100-people',
  airPassengers: 'air-passengers-carried',
} as const;

const FACTBOOK_TREE = 'https://api.github.com/repos/factbook/factbook.json/git/trees/master?recursive=1';
const FACTBOOK_RAW = 'https://raw.githubusercontent.com/factbook/factbook.json/master/';
const WIKIDATA_FIPS_QUERY = 'SELECT ?iso ?fips WHERE { ?c wdt:P297 ?iso ; wdt:P901 ?fips . }';

const WIKIDATA_COUNTRY_QUERY = `
SELECT ?iso ?nb ?nn ?capNb WHERE {
  ?c wdt:P297 ?iso .
  OPTIONAL { ?c rdfs:label ?nb FILTER(lang(?nb) = "nb") }
  OPTIONAL { ?c rdfs:label ?nn FILTER(lang(?nn) = "nn") }
  OPTIONAL { ?c wdt:P36 ?cap . ?cap rdfs:label ?capNb FILTER(lang(?capNb) = "nb") }
}`;

const WIKIDATA_CAPITAL_QUERY = `
SELECT ?iso ?capEn ?coord WHERE {
  ?c wdt:P297 ?iso ; wdt:P36 ?cap .
  ?cap rdfs:label ?capEn FILTER(lang(?capEn) = "en")
  ?cap wdt:P625 ?coord .
}`;

export async function fetchCapitalCoordinates(): Promise<void> {
  const url = `https://query.wikidata.org/sparql?query=${encodeURIComponent(WIKIDATA_CAPITAL_QUERY)}`;
  await save('wikidata-capitals.csv', await download(url, { headers: { Accept: 'text/csv' } }));
}

export async function fetchOwidStats(keys: (keyof typeof OWID_STATS)[]): Promise<void> {
  for (const key of keys) {
    await save(`owid-${key}.csv`, await download(`https://ourworldindata.org/grapher/${OWID_STATS[key]}.csv?csvType=full`));
  }
}

/** The Economist's Big Mac Index: burger prices in local currency and US dollars. */
export async function fetchBigMacPrices(): Promise<void> {
  await save('big-mac.csv', await download('https://raw.githubusercontent.com/TheEconomist/big-mac-data/master/output-data/big-mac-full-index.csv'));
}

/** Monthly ERA5 surface temperatures; build-content averages them over a climate normal. */
export async function fetchTemperature(): Promise<void> {
  await save('owid-temperatureMonthly.csv', await download('https://ourworldindata.org/grapher/average-monthly-surface-temperature.csv?csvType=full'));
}

/** Geography fields from the public-domain CIA World Factbook snapshot, keyed by ISO alpha-2 code. */
export async function fetchFactbook(): Promise<void> {
  const fipsUrl = `https://query.wikidata.org/sparql?query=${encodeURIComponent(WIKIDATA_FIPS_QUERY)}`;
  const isoByFips = new Map<string, string>();
  for (const line of (await download(fipsUrl, { headers: { Accept: 'text/csv' } })).trim().split('\n').slice(1)) {
    const [iso, fips] = line.trim().split(',');
    if (iso && fips) isoByFips.set(fips.toLowerCase(), iso);
  }
  // Wikidata lacks a FIPS code for the Netherlands. Palestine is split into West Bank and Gaza, so it is left out.
  isoByFips.set('nl', 'NL');
  const tree: { tree: { path: string }[] } = JSON.parse(await download(FACTBOOK_TREE));
  const files = tree.tree.map((t) => t.path).filter((p) => /^[a-z-]+\/[a-z]{2}\.json$/.test(p) && !p.startsWith('meta/'));
  const result: Record<string, { geography: unknown; fips: string }> = {};
  for (const file of files) {
    const fips = file.slice(-7, -5);
    const iso = isoByFips.get(fips);
    if (!iso) continue;
    const data = JSON.parse(await download(FACTBOOK_RAW + file));
    const geography = data.Geography ?? {};
    result[iso] = {
      fips,
      geography: { Coastline: geography.Coastline, Elevation: geography.Elevation, 'Land boundaries': geography['Land boundaries'] },
    };
  }
  await save('factbook-geography.json', JSON.stringify(result, null, 1));
}

async function download(url: string, init?: RequestInit): Promise<string> {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': USER_AGENT, ...init?.headers } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function save(name: string, body: string): Promise<void> {
  await writeFile(new URL(name, RAW_DIR), body);
  console.log(`saved ${name} (${body.length} bytes)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await mkdir(RAW_DIR, { recursive: true });
  await save('countries.json', await download('https://raw.githubusercontent.com/mledoze/countries/master/countries.json'));
  const sparqlUrl = `https://query.wikidata.org/sparql?query=${encodeURIComponent(WIKIDATA_COUNTRY_QUERY)}`;
  await save('wikidata-countries.csv', await download(sparqlUrl, { headers: { Accept: 'text/csv' } }));
  await fetchCapitalCoordinates();
  await fetchOwidStats(Object.keys(OWID_STATS) as (keyof typeof OWID_STATS)[]);
  await fetchBigMacPrices();
  await fetchTemperature();
  await fetchFactbook();
}
