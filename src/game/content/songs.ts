import { normalizeAnswer, type AnswerEntry } from '../../shared/answers';
import rawSongs from '../../content/songs.json';
import rawDetails from '../../content/song-details.json';
import type { ValueItem, ValueList } from './lists';
import type { ClosestTopic } from './quizzes';
import type { BlurTopic } from '../modes/blurReveal';
import type { NameTopic } from '../modes/nameIt';
import { shuffle } from '../util';
import { getFameLevel } from '../difficulty';
import type { Difficulty } from '../../shared/types';

/** A Norwegian VG-lista hit with a Deezer track id for its 30-second preview. */
export interface Song {
  id: number;
  title: string;
  artist: string;
  /** First year on the chart. */
  year: number;
  /** Deezer popularity; higher is better known. */
  rank: number;
  /** Earliest release year from MusicBrainz, or the chart year when that is unknown or doubtful. */
  releaseYear: number;
  genre?: string;
  /** ISO code of the lead artist's country. */
  country?: string;
}

interface SongDetails {
  releaseYear?: number;
  genre?: string;
  country?: string;
}

const DETAILS = rawDetails as Record<string, SongDetails>;
const SONGS: Song[] = (rawSongs as Omit<Song, 'releaseYear'>[]).map((s) => {
  const details = DETAILS[s.id] ?? {};
  return { ...s, releaseYear: details.releaseYear ?? s.year, genre: details.genre, country: details.country };
});

/** About how many songs count as well known within one genre or country, spread over the eras like its hits are. */
const POPULAR_GROUP_SIZE = 120;
/** Keeps a few artists with dozens of hits, like Kygo, from filling a country's songs. */
const MAX_SONGS_PER_ARTIST_AND_ERA = 3;

/** `size` is how many of the era's songs count as well known. A fixed number, since streaming lets whole albums chart. */
const ERAS = [
  { id: '60s', title: '1950s and 60s', from: 0, to: 1969, size: 80 },
  { id: '70s', title: '1970s', from: 1970, to: 1979, size: 80 },
  { id: '80s', title: '1980s', from: 1980, to: 1989, size: 100 },
  { id: '90s', title: '1990s', from: 1990, to: 1999, size: 120 },
  { id: '00s', title: '2000s', from: 2000, to: 2009, size: 150 },
  { id: '10s', title: '2010s', from: 2010, to: 2019, size: 150 },
  { id: '20s', title: '2020s', from: 2020, to: 9999, size: 120 },
];

type Era = (typeof ERAS)[number];

const listEraSongs = (era: Era, songs: Song[]) => songs.filter((s) => s.year >= era.from && s.year <= era.to).sort((a, b) => b.rank - a.rank);
const listPopularSongs = (era: Era) => listEraSongs(era, SONGS).slice(0, era.size);

/** The best known songs of one genre or country, judged against each other rather than against every hit. */
function listPopularWithin(songs: Song[]): Song[] {
  const share = Math.min(1, POPULAR_GROUP_SIZE / songs.length);
  return ERAS.flatMap((era) => {
    const inEra = listEraSongs(era, songs);
    const countByArtist = new Map<string, number>();
    const capped = inEra.filter((s) => {
      const artist = toArtistId(s);
      const count = (countByArtist.get(artist) ?? 0) + 1;
      countByArtist.set(artist, count);
      return count <= MAX_SONGS_PER_ARTIST_AND_ERA;
    });
    return capped.slice(0, Math.ceil(inEra.length * share));
  });
}

const GENRES = [
  { id: 'pop', title: 'pop' },
  { id: 'rock', title: 'rock' },
  { id: 'dance', title: 'dance and electronic' },
  { id: 'hiphop', title: 'hip hop' },
  { id: 'rnb', title: 'soul and R&B' },
];

const ARTIST_COUNTRIES = [
  { id: 'no', code: 'NO', title: 'Norwegian artists' },
  { id: 'se', code: 'SE', title: 'Swedish artists' },
  { id: 'gb', code: 'GB', title: 'British artists' },
  { id: 'us', code: 'US', title: 'American artists' },
];

export const cleanSongTitle = (title: string) =>
  title
    .replace(/\s*[([].*?[)\]]/g, '')
    .replace(/\s+[-–]\s+.*$/, '')
    .trim() || title;

const ARTIST_SPLIT = /\s+(?:feat\.?|ft\.?|featuring|with|vs\.?|x|&|and|og|med|\/|\+)\s+|,\s*/i;
export const listArtists = (artist: string) => artist.split(ARTIST_SPLIT).map((a) => a.trim()).filter(Boolean);
export const findLeadArtist = (artist: string) => listArtists(artist)[0] ?? artist;

export const describeSong = (song: Song) => `${cleanSongTitle(song.title)} – ${song.artist}`;

const toArtistId = (song: Song) => normalizeAnswer(findLeadArtist(song.artist));
const toTitleId = (song: Song) => normalizeAnswer(cleanSongTitle(song.title));
const listArtistIds = (song: Song) => listArtists(song.artist).map(normalizeAnswer).filter(Boolean);

const POPULAR_SONGS = ERAS.flatMap(listPopularSongs);

const SONG_GROUPS = [
  ...ERAS.map((e) => ({ id: e.id, title: e.title, songs: listPopularSongs(e) })),
  { id: 'all', title: 'all decades', songs: POPULAR_SONGS },
  ...GENRES.map((g) => ({ id: g.id, title: g.title, songs: listPopularWithin(SONGS.filter((s) => s.genre === g.id)) })),
  // Deezer ranks local hits low, so popularity is judged within each country.
  ...ARTIST_COUNTRIES.map((c) => ({ id: c.id, title: c.title, songs: listPopularWithin(SONGS.filter((s) => s.country === c.code)) })),
];

function buildEntries(toIdsAndNames: (s: Song) => [id: string, names: string[]][]): AnswerEntry[] {
  const byId = new Map<string, Set<string>>();
  for (const song of SONGS) {
    for (const [id, songNames] of toIdsAndNames(song)) {
      if (!id) continue;
      const names = byId.get(id) ?? new Set();
      for (const name of songNames) names.add(name);
      byId.set(id, names);
    }
  }
  return [...byId].map(([id, names]) => ({ id, names: [...names] }));
}

// Every credited artist gets an entry, and the lead artist also answers to the full credit.
const ARTIST_ENTRIES = buildEntries((s) => listArtists(s.artist).map((a, i) => [normalizeAnswer(a), i === 0 ? [a, s.artist] : [a]]));
const TITLE_ENTRIES = buildEntries((s) => [[toTitleId(s), [cleanSongTitle(s.title), s.title]]]);

/** One song per answer, so a round never asks for the same artist or title twice. */
function pickDistinct(songs: Song[], toId: (s: Song) => string, rng: () => number): Song[] {
  const seen = new Set<string>();
  return shuffle(songs, rng).filter((s) => {
    const id = toId(s);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** A song's level by popularity among the group's songs of the same era, as older hits are streamed less. */
function levelSongs(songs: Song[]): Map<number, Difficulty> {
  const levels = new Map<number, Difficulty>();
  for (const era of ERAS) listEraSongs(era, songs).forEach((s, i, inEra) => levels.set(s.id, getFameLevel(i, inEra.length)));
  return levels;
}

export const SONG_NAME_TOPICS: NameTopic[] = SONG_GROUPS.flatMap((g) => {
  const levels = levelSongs(g.songs);
  return [
  {
    id: `songArtist-${g.id}`,
    title: `Name the artist: ${g.title}`,
    category: 'music' as const,
    question: 'Who is playing?',
    universe: ARTIST_ENTRIES,
    suggestions: null,
    buildPrompts: (rng) =>
      pickDistinct(g.songs, toArtistId, rng).map((s) => ({
        prompt: { text: '', audioId: String(s.id) },
        answerId: toArtistId(s),
        acceptedIds: listArtistIds(s),
        answerLabel: describeSong(s),
        norwegian: s.country === 'NO',
        level: levels.get(s.id),
      })),
  },
  {
    id: `songTitle-${g.id}`,
    title: `Name the song: ${g.title}`,
    category: 'music' as const,
    question: 'What is this song called?',
    universe: TITLE_ENTRIES,
    suggestions: null,
    buildPrompts: (rng) =>
      pickDistinct(g.songs, toTitleId, rng).map((s) => ({ prompt: { text: '', audioId: String(s.id) }, answerId: toTitleId(s), answerLabel: describeSong(s), norwegian: s.country === 'NO', level: levels.get(s.id) })),
  },
  ];
});

export const SONG_INTRO_TOPICS: BlurTopic[] = SONG_GROUPS.flatMap((g) => [
  {
    id: `introArtist-${g.id}`,
    title: `Artist from the intro: ${g.title}`,
    category: 'music' as const,
    question: 'Who is playing?',
    universe: ARTIST_ENTRIES,
    suggestions: [],
    pictures: g.songs.map((s) => ({ image: null, flagCode: null, audioId: String(s.id), answerId: toArtistId(s), acceptedIds: listArtistIds(s), answerLabel: describeSong(s), norwegian: s.country === 'NO' })),
  },
  {
    id: `introTitle-${g.id}`,
    title: `Song from the intro: ${g.title}`,
    category: 'music' as const,
    question: 'What is this song called?',
    universe: TITLE_ENTRIES,
    suggestions: [],
    pictures: g.songs.map((s) => ({ image: null, flagCode: null, audioId: String(s.id), answerId: toTitleId(s), answerLabel: describeSong(s), norwegian: s.country === 'NO' })),
  },
]);

const POPULAR_LEVELS = levelSongs(POPULAR_SONGS);

const toTimelineItem = (s: Song): ValueItem => ({ label: describeSong(s), value: s.releaseYear, audioId: String(s.id), norwegian: s.country === 'NO', level: POPULAR_LEVELS.get(s.id) });

/** Hitster-style: the song is heard but not named until it is placed. */
export const SONG_TIMELINE_LISTS: ValueList[] = [
  { id: 'all', title: 'Hit songs', from: 0, to: 9999 },
  { id: 'old', title: 'Hit songs before 1990', from: 0, to: 1989 },
  { id: 'new', title: 'Hit songs since 1990', from: 1990, to: 9999 },
  { id: 'recent', title: 'Hit songs since 2005', from: 2005, to: 9999 },
].map((l) => ({
  id: `songs-${l.id}`,
  title: l.title,
  category: 'music' as const,
  question: 'What year is this song from?',
  lowLabel: 'Oldest',
  highLabel: 'Newest',
  format: String,
  minGap: (a, b) => a !== b,
  hidden: true,
  items: POPULAR_SONGS.filter((s) => s.releaseYear >= l.from && s.releaseYear <= l.to).map(toTimelineItem),
}));

// Within a single decade every guess is close, so those groups are left out.
export const SONG_YEAR_TOPICS: ClosestTopic[] = SONG_GROUPS.filter((g) => !ERAS.some((e) => e.id === g.id)).map((g) => ({
  id: `songYear-${g.id}`,
  title: `Song years: ${g.title}`,
  category: 'music' as const,
  questions: g.songs.map((s) => ({ prompt: `What year did ${describeSong(s)} chart in Norway?`, answer: s.year, unit: '', audioId: String(s.id), norwegian: s.country === 'NO', level: levelSongs(g.songs).get(s.id) })),
}));
