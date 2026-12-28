// Builds src/content/countries.json from data/raw. Run fetch-raw.mts first.
import { readFile, writeFile } from 'node:fs/promises';
import { OWID_STATS } from './fetch-raw.mts';

const RAW_DIR = new URL('../data/raw/', import.meta.url);
const OUT_FILE = new URL('../src/content/countries.json', import.meta.url);
const MAP_IDS_FILE = new URL('../src/content/mapIds.json', import.meta.url);
const WORLD_ATLAS_FILE = new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url);
const LATEST_ALLOWED_YEAR = 2025;
/** Older values are too stale to compare; height data is by birth cohort, so it is exempt. */
const EARLIEST_ALLOWED_YEAR = 2015;
const UNDATED_STATS = new Set(['heightMen']);
const CLIMATE_NORMAL = [1991, 2020] as const;
const EXTRA_COUNTRIES = new Set(['XKX', 'PSE', 'TWN']);

interface RawCountry {
  name: { common: string; official: string };
  cca2: string;
  ccn3: string;
  cca3: string;
  independent?: boolean;
  unMember: boolean;
  capital?: string[];
  altSpellings: string[];
  region: string;
  subregion?: string;
  languages?: Record<string, string>;
  latlng: [number, number];
  landlocked: boolean;
  borders: string[];
  area: number;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else cell += ch;
  }
  cells.push(cell);
  return cells;
}

async function readLatestOwidValues(key: string): Promise<Map<string, number>> {
  const earliest = UNDATED_STATS.has(key) ? -Infinity : EARLIEST_ALLOWED_YEAR;
  const lines = (await readFile(new URL(`owid-${key}.csv`, RAW_DIR), 'utf8')).trim().split('\n').slice(1);
  const latest = new Map<string, { year: number; value: number }>();
  for (const line of lines) {
    const [, code, yearText, valueText] = parseCsvLine(line);
    const year = Number(yearText);
    const value = Number(valueText);
    if (!code || code.startsWith('OWID') || valueText === '' || !Number.isFinite(value) || year > LATEST_ALLOWED_YEAR || year < earliest) continue;
    const previous = latest.get(code);
    if (!previous || year > previous.year) latest.set(code, { year, value });
  }
  return new Map([...latest].map(([code, { value }]) => [code, value]));
}

/** Latest Big Mac price in US dollars; the euro area is one row there, so its members have no value. */
async function readBigMacPrices(): Promise<Map<string, number>> {
  const rows = (await readFile(new URL('big-mac.csv', RAW_DIR), 'utf8')).trim().split('\n').slice(1).map(parseCsvLine);
  const latest = rows.map(([date]) => date).sort().at(-1);
  return new Map(rows.filter(([date]) => date === latest).map((row) => [row[1], Math.round(Number(row[6]) * 100) / 100]));
}

/** Mean of all monthly values in the climate normal; countries missing any month are skipped. */
async function readTemperatureNormals(): Promise<Map<string, number>> {
  const lines = (await readFile(new URL('owid-temperatureMonthly.csv', RAW_DIR), 'utf8')).trim().split('\n').slice(1);
  const sums = new Map<string, { total: number; months: number }>();
  for (const line of lines) {
    const [, code, month, valueText] = parseCsvLine(line);
    const year = Number(month.slice(0, 4));
    const value = Number(valueText);
    if (!code || code.startsWith('OWID') || valueText === '' || !Number.isFinite(value) || year < CLIMATE_NORMAL[0] || year > CLIMATE_NORMAL[1]) continue;
    const sum = sums.get(code) ?? { total: 0, months: 0 };
    sum.total += value;
    sum.months++;
    sums.set(code, sum);
  }
  const months = (CLIMATE_NORMAL[1] - CLIMATE_NORMAL[0] + 1) * 12;
  return new Map([...sums].filter(([, s]) => s.months === months).map(([code, s]) => [code, Math.round((s.total / months) * 100) / 100]));
}

interface FactbookText {
  text?: string;
}

interface FactbookGeography {
  Coastline?: FactbookText;
  Elevation?: { 'highest point'?: FactbookText; 'lowest point'?: FactbookText; 'mean elevation'?: FactbookText };
  'Land boundaries'?: { total?: FactbookText };
}

/** "25,148 km" -> 25148; null when the text has no leading figure. */
function parseFactbookNumber(text: string | undefined, unit: 'km' | 'm'): number | null {
  const match = text?.match(new RegExp(`^(-?[\\d,.]+) ${unit}\\b`));
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

function decodeEntities(text: string): string {
  return text.replace(/&([a-z])(acute|grave|uml|circ|tilde|ring|cedil);/gi, '$1').replace(/&amp;/g, '&');
}

/** "Mount Everest (highest point on earth) 8,849 m" -> name and elevation. Some entries leave out the "m". */
function parseFactbookPoint(text: string | undefined): { name: string; elevation: number } | null {
  const match = text?.match(/^(.*?)\s+(-?\d[\d,.]*)(?: m\b|$)/);
  if (!match) return null;
  const name = decodeEntities(match[1]).replace(/\s*\((?:[^)]*\)|.*$)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return name ? { name, elevation: Number(match[2].replace(/,/g, '')) } : null;
}

async function readFactbook(): Promise<Map<string, { stats: Record<string, number>; highestPoint?: string; lowestPoint?: string }>> {
  const raw: Record<string, { geography: FactbookGeography }> = JSON.parse(await readFile(new URL('factbook-geography.json', RAW_DIR), 'utf8'));
  const result = new Map<string, { stats: Record<string, number>; highestPoint?: string; lowestPoint?: string }>();
  for (const [iso, { geography }] of Object.entries(raw)) {
    const stats: Record<string, number> = {};
    const highest = parseFactbookPoint(geography.Elevation?.['highest point']?.text);
    const lowest = parseFactbookPoint(geography.Elevation?.['lowest point']?.text);
    const mean = parseFactbookNumber(geography.Elevation?.['mean elevation']?.text, 'm');
    const coastline = parseFactbookNumber(geography.Coastline?.text, 'km');
    const borders = parseFactbookNumber(geography['Land boundaries']?.total?.text, 'km');
    if (highest) stats.highestPoint = highest.elevation;
    if (lowest) stats.lowestPoint = lowest.elevation;
    if (mean !== null) stats.meanElevation = mean;
    if (coastline !== null) stats.coastline = coastline;
    if (borders !== null) stats.landBorders = borders;
    result.set(iso, { stats, highestPoint: highest?.name, lowestPoint: lowest?.name });
  }
  // The Factbook counts Mount Scenery in the Caribbean, but players mean the European Netherlands.
  const netherlands = result.get('NL')!;
  netherlands.highestPoint = 'Vaalserberg';
  netherlands.stats.highestPoint = 322;
  return result;
}

async function readWikidataNames(): Promise<Map<string, { nb?: string; nn?: string; capitalNb: Set<string> }>> {
  const lines = (await readFile(new URL('wikidata-countries.csv', RAW_DIR), 'utf8')).trim().split('\n').slice(1);
  const names = new Map<string, { nb?: string; nn?: string; capitalNb: Set<string> }>();
  for (const line of lines) {
    const [iso, nb, nn, capNb] = parseCsvLine(line.replace(/\r$/, ''));
    const entry = names.get(iso) ?? { capitalNb: new Set<string>() };
    entry.nb ||= nb || undefined;
    entry.nn ||= nn || undefined;
    if (capNb) entry.capitalNb.add(capNb);
    names.set(iso, entry);
  }
  return names;
}

async function readCapitalCoordinates(): Promise<Map<string, { name: string; latlng: [number, number] }[]>> {
  const lines = (await readFile(new URL('wikidata-capitals.csv', RAW_DIR), 'utf8')).trim().split('\n').slice(1);
  const capitals = new Map<string, { name: string; latlng: [number, number] }[]>();
  for (const line of lines) {
    const [iso, name, coord] = parseCsvLine(line.replace(/\r$/, ''));
    const match = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(coord);
    if (!match) continue;
    capitals.set(iso, [...(capitals.get(iso) ?? []), { name, latlng: [Number(match[2]), Number(match[1])] }]);
  }
  return capitals;
}

function findCapitalLatLng(options: { name: string; latlng: [number, number] }[] | undefined, capital: string | null): [number, number] | null {
  if (!options?.length) return null;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const best = options.find((o) => o.name === capital) ?? options.find((o) => capital && o.name.includes(capital)) ?? options[0];
  return [round(best.latlng[0]), round(best.latlng[1])];
}

function findContinent(c: RawCountry): string {
  if (c.region !== 'Americas') return c.region;
  return c.subregion === 'South America' ? 'South America' : 'North America';
}

const raw: RawCountry[] = JSON.parse(await readFile(new URL('countries.json', RAW_DIR), 'utf8'));
const included = raw.filter((c) => c.independent || c.unMember || EXTRA_COUNTRIES.has(c.cca3));
const codeByCca3 = new Map(included.map((c) => [c.cca3, c.cca2.toLowerCase()]));
const bordersByCca3 = new Map(included.map((c) => [c.cca3, new Set(c.borders)]));
// Only keep borders both sides agree on (the raw data has e.g. Sri Lanka -> India one way).
const listMutualBorders = (c: RawCountry) =>
  c.borders.filter((b) => bordersByCca3.get(b)?.has(c.cca3)).map((b) => codeByCca3.get(b)!);
const wikidata = await readWikidataNames();
const capitalCoordinates = await readCapitalCoordinates();
const atlasIds = new Set<string>(
  JSON.parse(await readFile(WORLD_ATLAS_FILE, 'utf8')).objects.countries.geometries.map((g: { id?: string }) => g.id).filter(Boolean),
);
const stats = Object.fromEntries(
  await Promise.all(Object.keys(OWID_STATS).map(async (key) => [key, await readLatestOwidValues(key)] as const)),
);

const temperatures = await readTemperatureNormals();
const factbook = await readFactbook();
const bigMacPrices = await readBigMacPrices();

const countries = included
  .map((c) => {
    const names = wikidata.get(c.cca2);
    const countryStats: Record<string, number> = { area: c.area };
    for (const [key, values] of Object.entries(stats)) {
      const value = values.get(c.cca3);
      if (value !== undefined) countryStats[key] = value;
    }
    const temperature = temperatures.get(c.cca3);
    if (temperature !== undefined) countryStats.temperature = temperature;
    const bigMac = bigMacPrices.get(c.cca3);
    if (bigMac !== undefined) countryStats.bigMac = bigMac;
    const geography = factbook.get(c.cca2);
    Object.assign(countryStats, geography?.stats);
    const nameNb = names?.nb && names.nb !== c.name.common ? names.nb : undefined;
    const nameNn = names?.nn && names.nn !== c.name.common && names.nn !== names?.nb ? names.nn : undefined;
    const capital = c.capital?.[0] ?? null;
    return {
      code: c.cca2.toLowerCase(),
      cca3: c.cca3,
      name: c.name.common,
      officialName: c.name.official,
      altNames: [
        ...new Set(
          [nameNb, nameNn, ...c.altSpellings.filter((s) => s.length > 3 && !/^[A-Z]{2,3}$/.test(s))].filter(
            (s): s is string => !!s && s !== c.name.common,
          ),
        ),
      ],
      nameNb: nameNb ?? c.name.common,
      capital,
      capitalAltNames: [...(names?.capitalNb ?? [])].filter((s) => s !== capital),
      capitalLatLng: findCapitalLatLng(capitalCoordinates.get(c.cca2), capital),
      // Kosovo has no numeric id in the map outlines; the client matches it by name.
      onMap: atlasIds.has(c.ccn3) || c.cca2 === 'XK',
      continent: findContinent(c),
      subregion: c.subregion ?? '',
      languages: Object.values(c.languages ?? {}),
      latlng: c.latlng,
      landlocked: c.landlocked,
      borders: listMutualBorders(c),
      unMember: c.unMember,
      ...(geography?.highestPoint && { highestPoint: geography.highestPoint }),
      ...(geography?.lowestPoint && { lowestPoint: geography.lowestPoint }),
      stats: countryStats,
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

await writeFile(OUT_FILE, JSON.stringify(countries, null, 1) + '\n');
const mapIds = Object.fromEntries(included.filter((c) => atlasIds.has(c.ccn3)).map((c) => [c.ccn3, c.cca2.toLowerCase()]));
await writeFile(MAP_IDS_FILE, JSON.stringify(mapIds) + '\n');
console.log(`wrote ${countries.length} countries, ${Object.keys(mapIds).length} map ids, ${countries.filter((c) => !c.capitalLatLng).length} capitals without coordinates`);
