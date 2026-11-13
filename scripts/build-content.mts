// Builds src/content/countries.json from data/raw. Run fetch-raw.mts first.
import { readFile, writeFile } from 'node:fs/promises';
import { OWID_STATS } from './fetch-raw.mts';

const RAW_DIR = new URL('../data/raw/', import.meta.url);
const OUT_FILE = new URL('../src/content/countries.json', import.meta.url);
const MAP_IDS_FILE = new URL('../src/content/mapIds.json', import.meta.url);
const WORLD_ATLAS_FILE = new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url);
const LATEST_ALLOWED_YEAR = 2025;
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
  const lines = (await readFile(new URL(`owid-${key}.csv`, RAW_DIR), 'utf8')).trim().split('\n').slice(1);
  const latest = new Map<string, { year: number; value: number }>();
  for (const line of lines) {
    const [, code, yearText, valueText] = parseCsvLine(line);
    const year = Number(yearText);
    const value = Number(valueText);
    if (!code || code.startsWith('OWID') || valueText === '' || !Number.isFinite(value) || year > LATEST_ALLOWED_YEAR) continue;
    const previous = latest.get(code);
    if (!previous || year > previous.year) latest.set(code, { year, value });
  }
  return new Map([...latest].map(([code, { value }]) => [code, value]));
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

const countries = included
  .map((c) => {
    const names = wikidata.get(c.cca2);
    const countryStats: Record<string, number> = { area: c.area };
    for (const [key, values] of Object.entries(stats)) {
      const value = values.get(c.cca3);
      if (value !== undefined) countryStats[key] = value;
    }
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
      stats: countryStats,
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

await writeFile(OUT_FILE, JSON.stringify(countries, null, 1) + '\n');
const mapIds = Object.fromEntries(included.filter((c) => atlasIds.has(c.ccn3)).map((c) => [c.ccn3, c.cca2.toLowerCase()]));
await writeFile(MAP_IDS_FILE, JSON.stringify(mapIds) + '\n');
console.log(`wrote ${countries.length} countries, ${Object.keys(mapIds).length} map ids, ${countries.filter((c) => !c.capitalLatLng).length} capitals without coordinates`);
