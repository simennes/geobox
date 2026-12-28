import type { CategoryId } from '../../shared/types';
import rawWikidata from '../../content/wikidata.json';
import { COUNTRY_BY_CODE } from './countries';
import { getFameLevel } from '../difficulty';
import { absoluteGap, formatYear, number, relativeGap, type ValueItem, type ValueList } from './lists';
import type { MatchPair } from './matching';
import type { ClosestTopic } from './quizzes';

/** Rows fetched by scripts/fetch-wikidata.mts, sorted by Wikipedia language count (most known first). */
interface WikidataRow {
  id: string;
  label: string;
  links: number;
  year?: number;
  country?: string;
  capacity?: number;
  number?: number;
  symbol?: string;
  directorName?: string;
  directors?: number;
  authorName?: string;
  authors?: number;
  painterName?: string;
  painters?: number;
}

const DATA = rawWikidata as unknown as Record<string, WikidataRow[]>;
const LAST_YEAR = 2025;

// Rows with wrong or misleading Wikidata values, checked by hand.
const EXCLUDED_LABELS: Record<string, string[]> = {
  books: ['Republic', 'In Search of Lost Time', 'The Mysterious Island', 'Anabasis', 'The Protocols of the Elders of Zion', 'Quotations from Chairman Mao Tse-tung', 'The Green Book', 'Basic Law for the Federal Republic of Germany', 'First They Came'],
  paintings: ['The Raft of the Medusa', 'A Burial at Ornans', 'Madonna of Chancellor Rolin', 'Self-Portrait', 'Salvator Mundi'],
  bands: ['Kraftwerk', 'Exo', 'Pussy Riot'],
  clubs: ['Torino FC', 'Coritiba Foot Ball Club', 'Nea Salamis Famagusta FC'],
  scientists: ['Nostradamus', 'Albrecht Dürer', 'Thomas Carlyle', 'Elias Canetti', 'Lewis Carroll'],
  stadiums: ['Colosseum', 'Panathenaic Stadium', 'Education City Stadium', 'AT&T Stadium', 'White Hart Lane', 'Arsenal Stadium'],
  elements: ['Boron', 'Carbon', 'Sulfur'],
};
const EXCLUDED_COUNTRIES: Record<string, string[]> = { clubs: ['LT'] };

/** Drops hand-excluded rows and any label that names two different things (e.g. two films called "Dune"). */
function selectRows(set: string, keep: (row: WikidataRow) => boolean = () => true): WikidataRow[] {
  const rows = (DATA[set] ?? []).filter(
    (r) => !EXCLUDED_LABELS[set]?.includes(r.label) && !EXCLUDED_COUNTRIES[set]?.includes(r.country ?? '') && !/^\d+$/.test(r.label),
  );
  const labelCounts = new Map<string, number>();
  for (const r of rows) labelCounts.set(r.label, (labelCounts.get(r.label) ?? 0) + 1);
  return rows.filter((r) => labelCounts.get(r.label) === 1 && keep(r));
}

const hasPastYear = (r: WikidataRow) => r.year !== undefined && r.year <= LAST_YEAR;
const toFlagCode = (code: string | undefined) => (code && COUNTRY_BY_CODE.has(code.toLowerCase()) ? code.toLowerCase() : undefined);
const removeClubSuffix = (label: string) => label.replace(/\s+(A\.F\.C\.|F\.C\.|FC|CF|S\.K\.|J\.K\.)$/, '');

interface YearSet {
  id: string;
  set: string;
  title: string;
  category: CategoryId;
  limit: number;
  keep?: (row: WikidataRow) => boolean;
  describe?: (row: WikidataRow) => string;
  /** Closest-guess question; omitted sets only get a timeline. */
  ask?: (label: string) => string;
}

const YEAR_SETS: YearSet[] = [
  { id: 'films', set: 'films', title: 'Films', category: 'culture', limit: 150, ask: (l) => `What year was the film ${l} released?` },
  {
    id: 'books',
    set: 'books',
    title: 'Books',
    category: 'culture',
    limit: 120,
    keep: (r) => r.year! >= 1450,
    describe: (r) => (r.authors === 1 ? `${r.label} (${r.authorName})` : r.label),
    ask: (l) => `What year was ${l} first published?`,
  },
  {
    id: 'paintings',
    set: 'paintings',
    title: 'Paintings',
    category: 'culture',
    limit: 100,
    keep: (r) => r.year! >= 1300 && r.painters === 1,
    describe: (r) => `${r.label} (${r.painterName})`,
    ask: (l) => `What year was ${l} painted?`,
  },
  { id: 'videoGames', set: 'games', title: 'Video games', category: 'culture', limit: 100, ask: (l) => `What year was the video game ${l} released?` },
  {
    id: 'footballClubs',
    set: 'clubs',
    title: 'Football clubs founded',
    category: 'sport',
    limit: 80,
    describe: (r) => removeClubSuffix(r.label),
    ask: (l) => `What year was the football club ${l} founded?`,
  },
  { id: 'bandsFormed', set: 'bands', title: 'Bands formed', category: 'music', limit: 120, ask: (l) => `What year was the band ${l} formed?` },
  { id: 'scientistBirths', set: 'scientists', title: 'Scientists and thinkers born', category: 'science', limit: 100 },
  {
    id: 'elementDiscoveries',
    set: 'elements',
    title: 'Elements discovered',
    category: 'science',
    limit: 80,
    keep: (r) => r.year! >= 1600 && r.number! <= 118,
  },
];

function selectYearRows(s: YearSet): WikidataRow[] {
  return selectRows(s.set, (r) => hasPastYear(r) && (s.keep?.(r) ?? true)).slice(0, s.limit);
}

export const WIKIDATA_TIMELINE_LISTS: ValueList[] = YEAR_SETS.map((s) => ({
  id: s.id,
  category: s.category,
  title: s.title,
  question: 'Put them in order by year',
  lowLabel: 'Oldest',
  highLabel: 'Newest',
  format: formatYear,
  minGap: absoluteGap(1),
  items: selectYearRows(s).map((r, i, rows): ValueItem => ({ label: s.describe?.(r) ?? r.label, value: r.year!, level: getFameLevel(i, rows.length), ...(toFlagCode(r.country) ? { flagCode: toFlagCode(r.country) } : {}) })),
}));

export const WIKIDATA_MEASURE_LISTS: ValueList[] = [
  {
    id: 'stadiums',
    category: 'sport',
    title: 'Stadium capacities',
    question: 'Sort the stadiums by capacity',
    lowLabel: 'Smallest',
    highLabel: 'Largest',
    format: (v) => `${number(v)} seats (approx.)`,
    minGap: relativeGap(0.1),
    items: selectRows('stadiums', (r) => r.capacity !== undefined)
      .slice(0, 80)
      .map((r, i, rows) => ({ label: r.label, value: r.capacity!, level: getFameLevel(i, rows.length), ...(toFlagCode(r.country) ? { flagCode: toFlagCode(r.country) } : {}) })),
  },
];

export const WIKIDATA_CLOSEST_TOPICS: ClosestTopic[] = YEAR_SETS.filter((s) => s.ask).map((s) => ({
  id: `${s.id}Years`,
  title: `What year? ${s.title}`,
  category: s.category,
  questions: selectYearRows(s)
    .slice(0, 60)
    .map((r, i, rows) => ({ prompt: s.ask!(s.describe?.(r) ?? r.label), answer: r.year!, unit: '', level: getFameLevel(i, rows.length) })),
}));

function selectPairs(set: string, limit: number, toPair: (row: WikidataRow) => MatchPair | null): MatchPair[] {
  return selectRows(set)
    .map(toPair)
    .filter((p): p is MatchPair => p !== null)
    .slice(0, limit);
}

/** Extra pairs for existing hand-written matching topics, keyed by topic id. */
export const WIKIDATA_MATCH_PAIRS: Record<string, MatchPair[]> = {
  directors: selectPairs('films', 120, (r) => (r.directors === 1 && r.directorName ? { left: r.label, right: r.directorName } : null)),
  authors: selectPairs('books', 120, (r) => (r.authors === 1 && r.authorName && hasPastYear(r) && r.year! >= 1450 ? { left: r.label, right: r.authorName } : null)),
  painters: selectPairs('paintings', 100, (r) => (r.painters === 1 && r.painterName ? { left: r.label, right: r.painterName } : null)),
  elements: selectPairs('elements', 80, (r) => (r.number! <= 118 && r.symbol ? { left: r.label, right: r.symbol } : null)),
};
