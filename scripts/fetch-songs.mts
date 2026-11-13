// Matches VG-lista chart entries (data/raw/vg-lista-first-chart-years.json) to Deezer tracks for 30-second previews.
// Resumable: lookups are cached in data/raw/deezer-cache.json. Run with: npx tsx scripts/fetch-songs.mts
import { readFile, writeFile } from 'node:fs/promises';

const RAW_DIR = new URL('../data/raw/', import.meta.url);
const CACHE_FILE = new URL('deezer-cache.json', RAW_DIR);
const OUT_FILE = new URL('../src/content/songs.json', import.meta.url);
const REQUEST_GAP_MS = 120;
const VERSION_WORDS = /\b(live|acoustic|karaoke|instrumental|cover|remix|tribute|re-?recorded|unplugged|demo|edit|version|mix|session|8-bit|lullaby)\b/i;

interface CachedTrack {
  id: number;
  title: string;
  artist: string;
  rank: number;
}

type ChartEntry = [year: number, artist: string, title: string];

const removeAccents = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '');
const normalizeTitle = (title: string) =>
  removeAccents(title.toLowerCase())
    .replace(/[([].*?[)\]]/g, '')
    .replace(/\s+[-–]\s+.*$/, '')
    .replace(/^the\s+/, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
const listArtistWords = (artist: string) =>
  removeAccents(artist.toLowerCase())
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2 && !['the', 'and', 'feat', 'featuring', 'with', 'og', 'his', 'her', 'orchestra'].includes(w));

function isSameArtist(chartArtist: string, deezerArtist: string): boolean {
  const deezer = new Set(listArtistWords(deezerArtist));
  const chart = listArtistWords(chartArtist);
  return chart.length > 0 && deezer.size > 0 && (chart.some((w) => deezer.has(w)) || [...deezer].some((w) => chart.includes(w)));
}

async function searchDeezer(query: string, attempt = 0): Promise<any[]> {
  const res = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=15`);
  const data: any = await res.json().catch(() => null);
  if (data?.error?.code === 4 || !res.ok) {
    if (attempt >= 5) return [];
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
    return searchDeezer(query, attempt + 1);
  }
  return data?.data ?? [];
}

function pickBestTrack(entry: ChartEntry, tracks: any[]): CachedTrack | null {
  const [, artist, title] = entry;
  const wantedTitle = normalizeTitle(title.split('/')[0]);
  const candidates = tracks.filter(
    (t) =>
      t.preview &&
      isSameArtist(artist, t.artist?.name ?? '') &&
      normalizeTitle(t.title_short ?? t.title) === wantedTitle &&
      (VERSION_WORDS.test(title) || !VERSION_WORDS.test(`${t.title} ${t.title_version ?? ''}`)),
  );
  const best = candidates.sort((a, b) => b.rank - a.rank)[0];
  return best ? { id: best.id, title: best.title_short ?? best.title, artist: best.artist.name, rank: best.rank } : null;
}

const entries: ChartEntry[] = JSON.parse(await readFile(new URL('vg-lista-first-chart-years.json', RAW_DIR), 'utf8'));
const cache: Record<string, CachedTrack | null> = JSON.parse(await readFile(CACHE_FILE, 'utf8').catch(() => '{}'));
let looked = 0;
for (const entry of entries) {
  const key = `${entry[1]}|${entry[2]}`;
  if (key in cache) continue;
  const query = `${entry[1].replace(/&|feat\.?|featuring/gi, ' ')} ${entry[2].split('/')[0]}`;
  cache[key] = pickBestTrack(entry, await searchDeezer(query));
  await new Promise((r) => setTimeout(r, REQUEST_GAP_MS));
  if (++looked % 100 === 0) {
    await writeFile(CACHE_FILE, JSON.stringify(cache));
    console.log(`${looked} looked up, ${Object.values(cache).filter(Boolean).length} matched`);
  }
}
await writeFile(CACHE_FILE, JSON.stringify(cache));

const seen = new Set<number>();
const songs = entries.flatMap(([year, artist, title]) => {
  const track = cache[`${artist}|${title}`];
  if (!track || seen.has(track.id)) return [];
  seen.add(track.id);
  return [{ id: track.id, title: title.split('/')[0].trim(), artist, year, rank: track.rank }];
});
await writeFile(OUT_FILE, JSON.stringify(songs, null, 0).replace(/\},\{/g, '},\n{') + '\n');
console.log(`wrote ${songs.length} songs of ${entries.length} chart entries`);
