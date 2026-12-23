// Downloads national anthems from Wikimedia Commons as short mp3 clips in data/audio/anthems, with credits. Needs ffmpeg.
// Only missing clips are fetched. Run with: npx tsx scripts/fetch-anthems.mts
import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { COUNTRIES } from '../src/game/content/countries';
import { FAMOUS_COUNTRY_FACTS, OTHER_COUNTRY_FACTS } from '../src/game/content/mysteryFacts';
import { describeCredit, fetchJson, fetchWithRetry, type MediaCredit } from './commons.mts';

const AUDIO_DIR = new URL('../data/audio/', import.meta.url);
const CREDITS_FILE = new URL('credits.json', AUDIO_DIR);
const CLIP_SECONDS = 25;
const FREE_LICENSE = /public domain|^cc0|^cc by|^pd/i;
const QUERY = `PREFIX wdt: <http://www.wikidata.org/prop/direct/>
SELECT ?iso ?audio WHERE { ?country wdt:P297 ?iso ; wdt:P85 ?anthem . ?anthem wdt:P51 ?audio . }`;

const run = promisify(execFile);

/** Countries can have several recordings, so a US Navy Band one is preferred: they are clean, instrumental and public domain. */
async function listAnthemFiles(): Promise<Map<string, string[]>> {
  const data = await fetchJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(QUERY)}`);
  const files = new Map<string, string[]>();
  for (const row of data.results.bindings) {
    const iso = row.iso.value.toLowerCase();
    const file = decodeURIComponent(row.audio.value.split('/').pop()!).replace(/_/g, ' ');
    if (!/\.midi?$/i.test(file)) files.set(iso, [...(files.get(iso) ?? []), file]);
  }
  // Wikidata gives Liechtenstein the recording of God Save the King, whose tune it shares.
  const godSaveTheKing = files.get('li');
  if (godSaveTheKing && !files.has('gb')) files.set('gb', godSaveTheKing);
  files.delete('li');
  for (const list of files.values()) list.sort((a, b) => Number(/navy band/i.test(b)) - Number(/navy band/i.test(a)) || a.localeCompare(b));
  return files;
}

await mkdir(new URL('anthems/', AUDIO_DIR), { recursive: true });
const credits: Record<string, MediaCredit> = await readFile(CREDITS_FILE, 'utf8').then(JSON.parse, () => ({}));
const files = await listAnthemFiles();
// Wikimedia limits downloads, so the mystery countries come first.
/** Cyprus uses Greece's anthem, Estonia Finland's tune and Liechtenstein Britain's, so a clip would fit two countries. */
const SHARED_TUNES = new Set(['cy', 'ee', 'li']);
const mysteryCodes = [FAMOUS_COUNTRY_FACTS, OTHER_COUNTRY_FACTS].flatMap((facts) => facts.trim().split('\n').map((line) => line.split('|')[0].trim()));
const countries = [...mysteryCodes.map((code) => COUNTRIES.find((c) => c.code === code)!), ...COUNTRIES.filter((c) => !mysteryCodes.includes(c.code))].filter((c) => !SHARED_TUNES.has(c.code));
for (const country of countries) {
  const file = files.get(country.code)?.[0];
  const target = `anthems/${country.code}.mp3`;
  if (credits[target]) continue;
  if (!file) {
    console.warn(`no recording for ${country.name}`);
    continue;
  }
  const data = await fetchJson(
    `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1&prop=imageinfo&iiprop=url|extmetadata&titles=${encodeURIComponent(`File:${file}`)}`,
  );
  const info = Object.values<any>(data.query.pages)[0].imageinfo?.[0];
  const credit = info && describeCredit(file, info);
  if (!credit || !FREE_LICENSE.test(credit.license)) {
    console.warn(`skipped ${country.name}: ${file} (${credit?.license ?? 'missing'})`);
    continue;
  }
  const res = await fetchWithRetry(info.url);
  if (!res.ok) {
    console.warn(`${res.status} ${info.url}`);
    continue;
  }
  const source = path.join(tmpdir(), `geobox-anthem-${country.code}`);
  await writeFile(source, Buffer.from(await res.arrayBuffer()));
  const filters = [
    'silenceremove=start_periods=1:start_threshold=-45dB',
    `atrim=0:${CLIP_SECONDS}`,
    'loudnorm=I=-16:TP=-1.5',
    `afade=t=out:st=${CLIP_SECONDS - 2}:d=2`,
  ];
  await run('ffmpeg', [
    ...['-y', '-loglevel', 'error', '-i', source, '-vn', '-map_metadata', '-1', '-af', filters.join(',')],
    ...['-ac', '1', '-ar', '32000', '-b:a', '56k', fileURLToPath(new URL(target, AUDIO_DIR))],
  ]);
  await rm(source);
  credits[target] = credit;
  const sorted = Object.fromEntries(Object.entries(credits).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(CREDITS_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`saved ${target} (${file})`);
  await new Promise((resolve) => setTimeout(resolve, 3000));
}
