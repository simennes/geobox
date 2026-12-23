// Downloads Norwegian statistics from Statistics Norway (SSB, CC BY 4.0) into src/content/ssb.json.
// Run with: npx tsx scripts/fetch-ssb.mts
import { writeFile } from 'node:fs/promises';
import { MUNICIPALITY_COUNTIES, NORWEGIAN_MUNICIPALITIES } from '../src/game/content/places';

const API = 'https://data.ssb.no/api/pxwebapi/v2/tables';
const OUT_FILE = new URL('../src/content/ssb.json', import.meta.url);
const NAME_YEARS = ['1950', '1980', '2000', '2025'];
const KNOWN_MUNICIPALITIES = new Set([...NORWEGIAN_MUNICIPALITIES, ...MUNICIPALITY_COUNTIES.map((m) => m.municipality)]);
/** The register writes brands in capitals and splits some of them. */
const BRAND_NAMES: Record<string, string> = { BMW: 'BMW', BYD: 'BYD', MG: 'MG', CITROEN: 'Citroën', SKODA: 'Škoda', 'MERCEDES-BENZ': 'Mercedes-Benz', DS: 'DS', XPENG: 'Xpeng', NIO: 'NIO', 'ROLLS-ROYCE': 'Rolls-Royce', SEAT: 'SEAT' };

interface Row {
  code: string;
  label: string;
  value: number;
}

/** Fetches one statistic for every value of one dimension, skipping empty cells. */
async function fetchRows(table: string, dimension: string, selection: Record<string, string>): Promise<Row[]> {
  const query = Object.entries({ [dimension]: '*', ...selection }).map(([key, value]) => `valueCodes[${key}]=${encodeURIComponent(value)}`).join('&');
  const res = await fetch(`${API}/${table}/data?lang=no&outputFormat=json-stat2&${query}`);
  if (!res.ok) throw new Error(`${res.status} for table ${table}`);
  const data: { value: (number | null)[]; dimension: Record<string, { category: { index: Record<string, number>; label: Record<string, string> } }> } = await res.json();
  const { index, label } = data.dimension[dimension].category;
  const rows = Object.entries(index).map(([code, position]) => ({ code, label: label[code], value: data.value[position] ?? 0 }));
  if (rows.length !== data.value.length) throw new Error(`Table ${table} returned more than one value per row`);
  console.log(`${table}: ${rows.length} rows`);
  return rows.filter((row) => row.value > 0);
}

const rank = (rows: Row[], count: number) => rows.sort((a, b) => b.value - a.value).slice(0, count).map((row) => [row.label, row.value] as const);
const isGirlName = (row: Row) => row.code.startsWith('1');

/** Bilingual municipalities whose Norwegian name isn't listed first. */
const NORWEGIAN_SECOND = new Set(['Hattfjelldal', 'Snåsa', 'Hamarøy', 'Røyrvik', 'Nesseby', 'Kåfjord', 'Tjeldsund', 'Lavangen']);

/** "Trondheim - Tråante" -> "Trondheim"; "Unjárga - Nesseby" -> "Nesseby". */
function cleanMunicipality(label: string): string {
  const parts = label.replace(/\s*\(.*\)$/, '').split(' - ');
  return parts.find((part) => KNOWN_MUNICIPALITIES.has(part) || NORWEGIAN_SECOND.has(part)) ?? parts[0];
}

const toBrandName = (label: string) =>
  BRAND_NAMES[label] ?? label.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());

const surnames = await fetchRows('12891', 'Etternavn', { ContentsCode: 'Personer', Tid: '2025' });
const firstNames = await fetchRows('10501', 'Fornavn', { ContentsCode: 'Personer', Tid: '2025' });
const babyNames: Record<string, { girls: readonly (readonly [string, number])[]; boys: readonly (readonly [string, number])[] }> = {};
for (const year of NAME_YEARS) {
  const rows = await fetchRows('10467', 'Fornavn', { ContentsCode: 'Personer', Tid: year });
  babyNames[year] = { girls: rank(rows.filter(isGirlName), 60), boys: rank(rows.filter((row) => !isGirlName(row)), 60) };
}

const isMunicipality = (row: Row) => /^\d{4}$/.test(row.code) && row.code !== '9999' && !/^2[12]/.test(row.code);
const land = (await fetchRows('09280', 'Region', { Arealtype: '1', ContentsCode: 'Areal1', Tid: '2026' })).filter(isMunicipality);
const fresh = new Map((await fetchRows('09280', 'Region', { Arealtype: '2', ContentsCode: 'Areal1', Tid: '2026' })).map((row) => [row.code, row.value]));
const cabins = new Map((await fetchRows('05467', 'Region', { ContentsCode: 'Fribygg', Tid: '2026' })).map((row) => [row.code, row.value]));
const elk = new Map((await fetchRows('03432', 'Region', { Dyr: '00a', Kjonn: '0', ContentsCode: 'Feltedyr', Tid: '2025-2026' })).map((row) => [row.code, row.value]));
const municipalities = land
  .map((row) => ({
    name: cleanMunicipality(row.label),
    area: Math.round(row.value + (fresh.get(row.code) ?? 0)),
    cabins: cabins.get(row.code) ?? 0,
    elk: elk.get(row.code) ?? 0,
  }))
  .sort((a, b) => b.area - a.area);

const SPLIT_BRANDS: Record<string, string> = { 'BMW I': 'BMW', 'TESLA MOTORS': 'TESLA' };
const brandTotals = new Map<string, number>();
for (const row of await fetchRows('07832', 'Kjoretoy', { Region: '0', ContentsCode: 'Personbiler1', Tid: '2025' })) {
  if (row.code === '0000') continue;
  const label = SPLIT_BRANDS[row.label] ?? row.label;
  brandTotals.set(label, (brandTotals.get(label) ?? 0) + row.value);
}
const brands = [...brandTotals].map(([label, value]) => ({ code: label, label, value }));

await writeFile(OUT_FILE, `${JSON.stringify({
  surnames: rank(surnames, 150),
  women: rank(firstNames.filter(isGirlName), 150),
  men: rank(firstNames.filter((row) => !isGirlName(row)), 150),
  babyNames,
  municipalities,
  carBrands: rank(brands, 30).map(([label, value]) => [toBrandName(label), value]),
}, null, 1)}\n`);
console.log(`${municipalities.length} municipalities`);
