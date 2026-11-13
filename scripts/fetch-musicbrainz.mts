// Looks up each song's earliest release year and lead artist on MusicBrainz, then each artist's genres, country and type.
// Writes data/raw/musicbrainz-songs.json and src/content/song-details.json. Resumable via caches in data/raw. Run with: npx tsx scripts/fetch-musicbrainz.mts
import { readFile, writeFile } from 'node:fs/promises';

const RAW_DIR = new URL('../data/raw/', import.meta.url);
const RECORDING_CACHE = new URL('musicbrainz-recordings.json', RAW_DIR);
const ARTIST_CACHE = new URL('musicbrainz-artists.json', RAW_DIR);
const OUT_FILE = new URL('musicbrainz-songs.json', RAW_DIR);
const SONGS_FILE = new URL('../src/content/songs.json', import.meta.url);
const DETAILS_FILE = new URL('../src/content/song-details.json', import.meta.url);
// MusicBrainz allows one request per second per client.
const REQUEST_GAP_MS = 1100;
const USER_AGENT = 'Geobox/0.1 (private party game; song metadata)';

interface Song {
  id: number;
  title: string;
  artist: string;
  year: number;
}

interface RecordingInfo {
  year: number | null;
  artistId: string | null;
}

interface ArtistInfo {
  name: string;
  type: string | null;
  country: string | null;
  beginYear: number | null;
  gender: string | null;
  genres: [name: string, votes: number][];
  tags: [name: string, votes: number][];
}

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
const findLeadArtist = (artist: string) => artist.split(/\s+(?:feat\.?|featuring|ft\.?|&|and|x|og|with|vs\.?)\s+|\s*[,/]\s*/i)[0].trim();
const quoteLucene = (text: string) => `"${text.replace(/[\\"]/g, '\\$&')}"`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isSameArtist(songArtist: string, creditName: string): boolean {
  const credit = new Set(listArtistWords(creditName));
  return listArtistWords(findLeadArtist(songArtist)).some((w) => credit.has(w));
}

async function fetchMusicBrainz(path: string, label: string, attempt = 0): Promise<any> {
  try {
    const res = await fetch(`https://musicbrainz.org/ws/2/${path}`, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20000) });
    if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
    return res.ok ? await res.json() : null;
  } catch (error) {
    if (attempt >= 5) {
      console.log(`gave up on ${label}: ${error}`);
      return null;
    }
    await wait(5000 * (attempt + 1));
    return fetchMusicBrainz(path, label, attempt + 1);
  }
}

function findRecordingInfo(song: Song, recordings: any[]): RecordingInfo {
  const wantedTitle = normalizeTitle(song.title.split('/')[0]);
  let year: number | null = null;
  let artistId: string | null = null;
  for (const r of recordings) {
    if (normalizeTitle(r.title ?? '') !== wantedTitle) continue;
    const credit = (r['artist-credit'] ?? []).find((c: any) => isSameArtist(song.artist, c.name ?? c.artist?.name ?? ''));
    if (!credit) continue;
    artistId ??= credit.artist?.id ?? null;
    const recordingYear = Number(String(r['first-release-date'] ?? '').slice(0, 4));
    if (recordingYear >= 1900 && (year === null || recordingYear < year)) year = recordingYear;
  }
  return { year, artistId };
}

const pickVotes = (items: any[] | undefined): [string, number][] =>
  (items ?? []).filter((g) => g.count > 0).sort((a, b) => b.count - a.count).map((g) => [g.name, g.count]);

const songs: Song[] = JSON.parse(await readFile(SONGS_FILE, 'utf8'));
const recordings: Record<string, RecordingInfo> = JSON.parse(await readFile(RECORDING_CACHE, 'utf8').catch(() => '{}'));
const artists: Record<string, ArtistInfo | null> = JSON.parse(await readFile(ARTIST_CACHE, 'utf8').catch(() => '{}'));

let looked = 0;
for (const song of songs) {
  if (String(song.id) in recordings) continue;
  const title = song.title.split('/')[0].replace(/\s*[([].*?[)\]]/g, '').trim();
  const query = `recording:${quoteLucene(title)} AND artist:${quoteLucene(findLeadArtist(song.artist))}`;
  const data = await fetchMusicBrainz(`recording?fmt=json&limit=50&query=${encodeURIComponent(query)}`, `${song.artist} - ${song.title}`);
  recordings[song.id] = findRecordingInfo(song, data?.recordings ?? []);
  await wait(REQUEST_GAP_MS);
  if (++looked % 100 === 0) {
    await writeFile(RECORDING_CACHE, JSON.stringify(recordings));
    const found = Object.values(recordings).filter((r) => r.year !== null).length;
    console.log(`songs: ${Object.keys(recordings).length}/${songs.length} looked up, ${found} with a year`);
  }
}
await writeFile(RECORDING_CACHE, JSON.stringify(recordings));

const artistIds = [...new Set(Object.values(recordings).flatMap((r) => (r.artistId ? [r.artistId] : [])))];
looked = 0;
for (const id of artistIds) {
  if (id in artists) continue;
  const a = await fetchMusicBrainz(`artist/${id}?fmt=json&inc=genres+tags`, `artist ${id}`);
  artists[id] = a && {
    name: a.name,
    type: a.type ?? null,
    country: a.country ?? null,
    beginYear: Number(String(a['life-span']?.begin ?? '').slice(0, 4)) || null,
    gender: a.gender ?? null,
    genres: pickVotes(a.genres),
    tags: pickVotes(a.tags),
  };
  await wait(REQUEST_GAP_MS);
  if (++looked % 100 === 0) {
    await writeFile(ARTIST_CACHE, JSON.stringify(artists));
    console.log(`artists: ${Object.keys(artists).length}/${artistIds.length} looked up`);
  }
}
await writeFile(ARTIST_CACHE, JSON.stringify(artists));

const merged = songs.map((s) => {
  const r = recordings[s.id];
  return { id: s.id, releaseYear: r?.year ?? null, artist: (r?.artistId && artists[r.artistId]) || null };
});
await writeFile(OUT_FILE, JSON.stringify(merged));
const earlier = merged.filter((m, i) => m.releaseYear !== null && m.releaseYear < songs[i].year).length;
const withGenre = merged.filter((m) => m.artist?.genres.length).length;
console.log(`done: ${merged.filter((m) => m.releaseYear).length}/${songs.length} with a year (${earlier} earlier than chart year), ${withGenre} with a genre`);

// Gaps of 3-9 years are mostly demos or wrong matches; 10+ are real re-charts when the artist was active by then.
const MAX_TRUSTED_GAP = 2;
const MIN_RECHART_GAP = 10;
const MIN_RECORDING_AGE = 16;
const REMIX_PATTERN = /remix|\bmix\b|edit\)/i;
// Checked by hand: MusicBrainz dates these to an unrelated earlier recording.
const WRONG_RELEASE_YEARS = new Set([
  'Adele - Hello',
  'Adele - When We Were Young',
  'Snoop Dogg & Wiz Khalifa feat. Bruno Mars - Young, Wild & Free',
  'Nicki Minaj & Ice Spice with Aqua - Barbie World',
  'Ozzy & Kelly Osbourne - Changes',
  'Rumi, Jinu, Ejae, Andrew Choi & KPop Demon Hunters Cast - Free',
]);
const GENRE_PATTERNS: [string, RegExp][] = [
  ['hiphop', /hip hop|rap|trap|grime/],
  ['rock', /rock|punk|grunge|indie|alternative|new wave|metal/],
  ['dance', /dance|house|edm|electro|techno|trance|disco/],
  ['rnb', /r&b|soul|funk/],
  ['pop', /pop/],
];

function findGenre(genres: [string, number][]): string | null {
  const top = genres.filter(([, votes]) => votes === genres[0]?.[1]).map(([name]) => name);
  return GENRE_PATTERNS.find(([, pattern]) => top.some((g) => pattern.test(g)))?.[0] ?? null;
}

const firstChartYear = new Map<string, number>();
for (const s of songs) {
  const lead = findLeadArtist(s.artist).toLowerCase();
  firstChartYear.set(lead, Math.min(firstChartYear.get(lead) ?? s.year, s.year));
}

function isArtistActiveBy(artist: ArtistInfo | null, year: number): boolean {
  if (!artist?.beginYear) return false;
  return year >= artist.beginYear + (artist.type === 'Person' ? MIN_RECORDING_AGE : 0);
}

const details = Object.fromEntries(
  merged.map((m, i) => {
    const song = songs[i];
    const gap = m.releaseYear === null ? 0 : song.year - m.releaseYear;
    const leadArtist = findLeadArtist(song.artist);
    const isSameLeadArtist = normalizeTitle(m.artist?.name ?? '') === normalizeTitle(leadArtist);
    const isRechart =
      gap >= MIN_RECHART_GAP &&
      !REMIX_PATTERN.test(song.title) &&
      !WRONG_RELEASE_YEARS.has(`${song.artist} - ${song.title}`) &&
      (m.releaseYear! >= firstChartYear.get(leadArtist.toLowerCase())! || (isSameLeadArtist && isArtistActiveBy(m.artist, m.releaseYear!)));
    const trusted = (gap > 0 && gap <= MAX_TRUSTED_GAP) || isRechart;
    const detail = { releaseYear: trusted ? m.releaseYear! : undefined, genre: m.artist ? findGenre(m.artist.genres) ?? undefined : undefined, country: m.artist?.country ?? undefined };
    return [m.id, detail];
  }),
);
await writeFile(DETAILS_FILE, JSON.stringify(details));
console.log(`details: ${Object.values(details).filter((d) => d.releaseYear).length} earlier release years trusted`);
