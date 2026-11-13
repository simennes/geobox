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
} as const;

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
  for (const [key, slug] of Object.entries(OWID_STATS)) {
    await save(`owid-${key}.csv`, await download(`https://ourworldindata.org/grapher/${slug}.csv?csvType=full`));
  }
}
