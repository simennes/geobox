// Fetches trivia data sets from Wikidata (via the QLever endpoint) into src/content/wikidata.json.
// Popularity is the number of Wikipedia language editions (sitelinks); names are English Wikipedia titles.
// Run with: npx tsx scripts/fetch-wikidata.mts [setName ...]
import { readFile, writeFile } from 'node:fs/promises';

const ENDPOINT = 'https://qlever.dev/api/wikidata';
const OUT_FILE = new URL('../src/content/wikidata.json', import.meta.url);
const PREFIXES = `
PREFIX wd: <http://www.wikidata.org/entity/>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX wikibase: <http://wikiba.se/ontology#>
PREFIX schema: <http://schema.org/>
`;

const enTitle = (v: string) => `?${v}Article schema:about ?${v}; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?${v}Title.`;
const countryCode = (prop: string) => `OPTIONAL { ?item wdt:${prop} ?origin. ?origin wdt:P297 ?code }`;

/** Each query must select ?item, ?itemTitle and ?links; other variables become fields. */
const QUERIES: Record<string, string> = {
  films: `
SELECT ?item ?itemTitle ?links (MIN(YEAR(?date)) AS ?year) (SAMPLE(?directorTitle) AS ?directorName) (COUNT(DISTINCT ?director) AS ?directors) WHERE {
  ?item wdt:P31 wd:Q11424; wdt:P577 ?date; wikibase:sitelinks ?links. FILTER(?links >= 50)
  ${enTitle('item')}
  OPTIONAL { ?item wdt:P57 ?director. ${enTitle('director')} }
} GROUP BY ?item ?itemTitle ?links`,
  books: `
SELECT ?item ?itemTitle ?links (MIN(YEAR(?date)) AS ?year) (SAMPLE(?authorTitle) AS ?authorName) (COUNT(DISTINCT ?author) AS ?authors) WHERE {
  VALUES ?type { wd:Q7725634 wd:Q8261 wd:Q47461344 wd:Q25379 wd:Q571 }
  VALUES ?job { wd:Q36180 wd:Q6625963 wd:Q49757 wd:Q214917 wd:Q4853732 }
  ?item wdt:P31 ?type; wdt:P50 ?author; wdt:P577 ?date; wikibase:sitelinks ?links. FILTER(?links >= 40)
  ?author wdt:P31 wd:Q5; wdt:P106 ?job.
  ${enTitle('item')}
  ${enTitle('author')}
} GROUP BY ?item ?itemTitle ?links`,
  paintings: `
SELECT ?item ?itemTitle ?links (MIN(YEAR(?date)) AS ?year) (SAMPLE(?painterTitle) AS ?painterName) (COUNT(DISTINCT ?painter) AS ?painters) (SAMPLE(?img) AS ?image) WHERE {
  ?item wdt:P31 wd:Q3305213; wdt:P571 ?date; wdt:P170 ?painter; wikibase:sitelinks ?links. FILTER(?links >= 20)
  ${enTitle('item')}
  ${enTitle('painter')}
  OPTIONAL { ?item wdt:P18 ?img }
} GROUP BY ?item ?itemTitle ?links`,
  elements: `
SELECT ?item ?itemTitle ?links (SAMPLE(?n) AS ?number) (SAMPLE(?sym) AS ?symbol) (MIN(YEAR(?date)) AS ?year) WHERE {
  ?item wdt:P31 wd:Q11344; wdt:P1086 ?n; wdt:P246 ?sym; wikibase:sitelinks ?links.
  ${enTitle('item')}
  OPTIONAL { ?item wdt:P575 ?date }
} GROUP BY ?item ?itemTitle ?links`,
  dishes: `
SELECT ?item ?itemTitle ?links (SAMPLE(?code) AS ?country) (COUNT(DISTINCT ?origin) AS ?origins) (SAMPLE(?img) AS ?image) WHERE {
  ?item wdt:P31/wdt:P279* wd:Q746549; wdt:P495 ?origin; wikibase:sitelinks ?links. FILTER(?links >= 25)
  ?origin wdt:P297 ?code.
  ${enTitle('item')}
  OPTIONAL { ?item wdt:P18 ?img }
} GROUP BY ?item ?itemTitle ?links`,
  bands: `
SELECT ?item ?itemTitle ?links (MIN(YEAR(?date)) AS ?year) (SAMPLE(?code) AS ?country) WHERE {
  ?item wdt:P31/wdt:P279* wd:Q215380; wdt:P136 ?genre; wdt:P571 ?date; wikibase:sitelinks ?links. FILTER(?links >= 50)
  ${enTitle('item')}
  ${countryCode('P495')}
} GROUP BY ?item ?itemTitle ?links`,
  games: `
SELECT ?item ?itemTitle ?links (MIN(YEAR(?date)) AS ?year) WHERE {
  ?item wdt:P31 wd:Q7889; wdt:P577 ?date; wikibase:sitelinks ?links. FILTER(?links >= 40)
  ${enTitle('item')}
} GROUP BY ?item ?itemTitle ?links`,
  clubs: `
SELECT ?item ?itemTitle ?links (MIN(YEAR(?date)) AS ?year) (SAMPLE(?code) AS ?country) WHERE {
  ?item wdt:P31 wd:Q476028; wdt:P571 ?date; wikibase:sitelinks ?links. FILTER(?links >= 50)
  ${enTitle('item')}
  ${countryCode('P17')}
} GROUP BY ?item ?itemTitle ?links`,
  scientists: `
SELECT ?item ?itemTitle ?links (MIN(YEAR(?date)) AS ?year) WHERE {
  VALUES ?job { wd:Q169470 wd:Q593644 wd:Q170790 wd:Q864503 wd:Q11063 }
  ?item wdt:P106 ?job; wdt:P569 ?date; wikibase:sitelinks ?links. FILTER(?links >= 100)
  FILTER NOT EXISTS { ?item wdt:P106 wd:Q82955 }
  FILTER NOT EXISTS { ?item wdt:P106 wd:Q250867 }
  ${enTitle('item')}
} GROUP BY ?item ?itemTitle ?links`,
  stadiums: `
SELECT ?item ?itemTitle ?links (MAX(?cap) AS ?capacity) (SAMPLE(?code) AS ?country) WHERE {
  ?item wdt:P31/wdt:P279* wd:Q483110; wdt:P1083 ?cap; wikibase:sitelinks ?links. FILTER(?links >= 30)
  ${enTitle('item')}
  ${countryCode('P17')}
} GROUP BY ?item ?itemTitle ?links`,
};

type Row = Record<string, string | number> & { id: string; label: string; links: number };

const stripDisambiguation = (title: string) => title.replace(/\s+\([^)]*\)$/, '');

async function runQuery(query: string, attempt = 0): Promise<Row[]> {
  const res = await fetch(`${ENDPOINT}?query=${encodeURIComponent(PREFIXES + query)}`, {
    headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'Geobox/0.1 (private party game)' },
    signal: AbortSignal.timeout(120000),
  });
  if (res.status === 429 && attempt < 5) {
    await new Promise((r) => setTimeout(r, 10000 * (attempt + 1)));
    return runQuery(query, attempt + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data: any = await res.json();
  return data.results.bindings
    .map((b: any) => {
      const row: Row = { id: b.item.value.split('/').pop(), label: stripDisambiguation(b.itemTitle.value), links: Number(b.links.value) };
      for (const [key, cell] of Object.entries<any>(b)) {
        if (['item', 'itemTitle', 'links'].includes(key)) continue;
        const numeric = /#(integer|decimal|int|double)$/.test(cell.datatype ?? '');
        row[key] = numeric ? Number(cell.value) : cell.type === 'literal' ? stripDisambiguation(cell.value) : cell.value;
      }
      return row;
    })
    .sort((a: Row, b: Row) => b.links - a.links);
}

const only = process.argv.slice(2);
const previous: Record<string, Row[]> = JSON.parse(await readFile(OUT_FILE, 'utf8').catch(() => '{}'));
const out: Record<string, Row[]> = {};
for (const [name, query] of Object.entries(QUERIES)) {
  if (only.length && !only.includes(name)) {
    if (previous[name]) out[name] = previous[name];
    continue;
  }
  try {
    out[name] = await runQuery(query);
    console.log(`${name}: ${out[name].length} rows; top: ${out[name].slice(0, 3).map((r) => JSON.stringify(r)).join(' ')}`);
  } catch (error) {
    console.log(`${name} failed: ${error}`);
    if (previous[name]) out[name] = previous[name];
  }
}
await writeFile(OUT_FILE, JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{') + '\n');
