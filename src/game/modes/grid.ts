import type { Difficulty } from '../../shared/types';
import { matchAnswer } from '../../shared/answers';
import { translateGameText, type GameLanguage } from '../../shared/i18n';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_ENTRIES, COUNTRY_NAMES, speaksLanguage, type Country, type StatKey } from '../content/countries';
import { COUNTRY_SET_BY_ID } from '../content/sets';
import type { Mode, StartContext } from '../mode';
import { pickRandom, RuleError, shuffle, type Rng } from '../util';
import { acceptPartyAnswer, partyAppeals, addPartyPlayer, advancePartyRound, createPartyRound, finishPartyRound, recordPartyAnswer, revealPartyAnswers, settlePartyReveal, toPartyView, type PartyRound } from './party';

const MIN_ANSWERS_PER_CELL = 2;
const MAX_ATTEMPTS = 400;
/** From this many players the grid grows to 4×4 so everyone gets more than one go. */
const LARGE_GRID_PLAYERS = 5;

interface Condition {
  label: string;
  /** Conditions in one group are never crossed with each other, so every grid mixes kinds of clues. */
  group: string;
  test: (c: Country, language: GameLanguage) => boolean;
}

const inSet = (id: string, label: string, group: string): Condition => {
  const codes = new Set(COUNTRY_SET_BY_ID.get(id)!.codes);
  return { label, group, test: (c) => codes.has(c.code) };
};
const population = (c: Country) => c.stats.population ?? 0;
/** Clear cases where the data source has no figure, so these countries are not marked wrong. */
const KNOWN_WITHOUT_FIGURE: Record<string, string[]> = {
  'GDP per person over $30 000': ['li', 'mc'],
  'GDP per person under $3 000': ['er', 'kp', 'ss', 'ye'],
  'Average temperature over 25 °C': ['bb', 'dm', 'fm', 'gd', 'kn', 'lc', 'mh', 'mv', 'nr', 'pw', 'sg'],
  'Average temperature under 10 °C': ['li'],
  'At least 40% women in parliament': ['ad'],
  'Over 10 million foreign tourists a year': ['ru'],
};
const continent = (name: string, group = 'continent'): Condition => ({ label: name, group, test: (c) => c.continent === name });
const subregion = (name: string): Condition => ({ label: name, group: 'subregion', test: (c) => c.subregion === name });
const startsWith = (letter: string): Condition => ({
  label: `Starts with ${letter}`,
  group: 'firstLetter',
  test: (c, language) => translateGameText(c.name, language).startsWith(letter),
});
const official = (language: string): Condition => ({
  label: `${language} is official`,
  group: 'language',
  test: (c) => speaksLanguage(c, language),
});
const stat = (key: StatKey, label: string, group: string, test: (value: number) => boolean): Condition => ({
  label,
  group,
  test: (c) => {
    const value = c.stats[key];
    return value === undefined ? !!KNOWN_WITHOUT_FIGURE[label]?.includes(c.code) : test(value);
  },
});

const OIL_TOP_20 = COUNTRIES.map((c) => c.stats.oil ?? 0).sort((a, b) => b - a)[19];

const CONDITIONS: Condition[] = [
  ...['Europe', 'Africa', 'Asia', 'North America', 'South America', 'Oceania'].map((name) => continent(name)),
  { label: 'Landlocked', group: 'geography', test: (c) => c.landlocked },
  { label: 'Has a coastline', group: 'geography', test: (c) => !c.landlocked },
  { label: 'No land borders', group: 'geography', test: (c) => c.borders.length === 0 },
  { label: '5+ neighbours', group: 'geography', test: (c) => c.borders.length >= 5 },
  stat('area', 'Area over 1 million km²', 'size', (v) => v > 1e6),
  stat('area', 'Area under 30 000 km²', 'size', (v) => v < 30_000),
  { label: 'Population over 50 million', group: 'population', test: (c) => population(c) > 50e6 },
  { label: 'Population under 5 million', group: 'population', test: (c) => population(c) < 5e6 },
  stat('gdpPerCapita', 'GDP per person over $30 000', 'wealth', (v) => v > 30_000),
  stat('gdpPerCapita', 'GDP per person under $3 000', 'wealth', (v) => v < 3_000),
  inSet('monarchy', 'Monarchy', 'government'),
  inSet('nato', 'In NATO', 'alliances'),
  inSet('eu', 'In the EU', 'alliances'),
  inSet('commonwealth', 'In the Commonwealth', 'alliances'),
  inSet('schengen', 'In the Schengen Area', 'alliances'),
  inSet('euro', 'Uses the euro', 'alliances'),
  inSet('opec', 'In OPEC', 'alliances'),
  inSet('g20', 'In the G20', 'power'),
  inSet('nuclear', 'Has nuclear weapons', 'power'),
  inSet('driveLeft', 'Drives on the left', 'driving'),
  ...['English', 'French', 'Spanish', 'Arabic', 'Portuguese'].map(official),
  ...['A', 'B', 'C', 'G', 'M', 'N', 'S', 'T'].map(startsWith),
  { label: 'Name ends in "-ia"', group: 'nameShape', test: (c, language) => translateGameText(c.name, language).endsWith('ia') },
  { label: 'Name has 6 letters or fewer', group: 'nameShape', test: (c, language) => translateGameText(c.name, language).replace(/[^\p{L}]/gu, '').length <= 6 },
  { label: 'Name has two or more words', group: 'nameShape', test: (c, language) => translateGameText(c.name, language).trim().includes(' ') },
  stat('lifeExpectancy', 'Life expectancy over 80', 'living', (v) => v > 80),
  stat('lifeExpectancy', 'Life expectancy under 65', 'living', (v) => v < 65),
  stat('medianAge', 'Median age over 40', 'living', (v) => v > 40),
  stat('heightMen', 'Men average over 178 cm', 'living', (v) => v > 178),
  stat('forestShare', 'Over half covered by forest', 'land', (v) => v > 50),
  stat('populationDensity', 'Over 200 people per km²', 'land', (v) => v > 200),
  { label: 'More cattle than people', group: 'food', test: (c) => (c.stats.cattle ?? 0) > population(c) },
  stat('coffee', 'Grows over 100 000 t of coffee a year', 'food', (v) => v > 100_000),
  stat('bananas', 'Grows over 1 million t of bananas a year', 'food', (v) => v > 1e6),
  stat('wine', 'Makes over 100 000 t of wine a year', 'food', (v) => v > 100_000),
  stat('nuclearElectricity', 'Has nuclear power', 'energy', (v) => v > 0),
  stat('oil', 'Among the 20 biggest oil producers', 'energy', (v) => v >= OIL_TOP_20),
  stat('womenInParliament', 'At least 40% women in parliament', 'society', (v) => v >= 40),
  stat('tourists', 'Over 10 million foreign tourists a year', 'society', (v) => v > 10e6),
  stat('highestPoint', 'Has a peak over 4 000 m', 'height', (v) => v > 4_000),
  stat('highestPoint', 'Highest point under 500 m', 'height', (v) => v < 500),
  stat('temperature', 'Average temperature over 25 °C', 'climate', (v) => v > 25),
  stat('temperature', 'Average temperature under 10 °C', 'climate', (v) => v < 10),
  inSet('worldCup', 'Has hosted the World Cup', 'sport'),
  inSet('eurovision', 'Has won Eurovision', 'sport'),
  inSet('summerOlympics', 'Has hosted the Summer Olympics', 'sport'),
];

const listConditionsInGroups = (...groups: string[]) => CONDITIONS.filter((c) => groups.includes(c.group));

interface GridTopic {
  id: string;
  title: string;
  /** Every row comes from the theme, so the title says what to expect. Empty for a fully mixed grid. */
  theme: Condition[];
  /** Regional topics only accept countries in the region. */
  scope?: { name: string; test: (c: Country) => boolean };
}

const createRegionTopic = (id: string, title: string, continents: string[], theme: Condition[]): GridTopic => ({
  id,
  title,
  theme,
  scope: { name: title, test: (c) => continents.includes(c.continent) },
});

const GRID_TOPICS: GridTopic[] = [
  { id: 'general', title: 'General', theme: [] },
  { id: 'continents', title: 'Continents', theme: listConditionsInGroups('continent') },
  // Subregions such as Middle vs Western Africa are too unclear to use as rows.
  createRegionTopic('europe', 'Europe', ['Europe'], []),
  createRegionTopic('africa', 'Africa', ['Africa'], []),
  createRegionTopic('asia', 'Asia', ['Asia'], []),
  createRegionTopic('americas', 'The Americas', ['North America', 'South America'], [
    subregion('Caribbean'),
    subregion('Central America'),
    continent('South America', 'subregion'),
  ]),
  { id: 'clubs', title: 'Clubs and alliances', theme: listConditionsInGroups('alliances', 'power') },
  { id: 'languages', title: 'Languages', theme: listConditionsInGroups('language') },
  { id: 'letters', title: 'Names and letters', theme: listConditionsInGroups('firstLetter', 'nameShape') },
  { id: 'numbers', title: 'By the numbers', theme: listConditionsInGroups('living', 'land', 'size', 'wealth', 'society') },
  { id: 'foodAndEnergy', title: 'Food and energy', theme: listConditionsInGroups('food', 'energy') },
  { id: 'climateAndHeights', title: 'Climate and heights', theme: listConditionsInGroups('climate', 'height') },
  { id: 'sportAndPower', title: 'Sport and power', theme: listConditionsInGroups('sport', 'power') },
  { id: 'landAndBorders', title: 'Land and borders', theme: listConditionsInGroups('geography', 'size') },
];

interface GridRound {
  language: GameLanguage;
  size: number;
  scope: GridTopic['scope'];
  rows: Condition[];
  columns: Condition[];
  cells: ({ code: string; playerId: string } | null)[];
}

/** Takes conditions in order, skipping any whose group is already used. */
function pickConditionsFromDistinctGroups(conditions: Condition[], count: number, usedGroups: Set<string>): Condition[] {
  const groups = new Set(usedGroups);
  const picked: Condition[] = [];
  for (const condition of conditions) {
    if (picked.length === count) break;
    if (groups.has(condition.group)) continue;
    picked.push(condition);
    groups.add(condition.group);
  }
  return picked;
}

/** Gives as many squares as possible a country of their own, preferring each square's earlier options. */
function assignDistinctCountries(options: string[][]): (string | undefined)[] {
  const taken = new Map<string, number>();
  const place = (cell: number, tried: Set<string>): boolean => options[cell].some((code) => {
    if (tried.has(code)) return false;
    tried.add(code);
    const holder = taken.get(code);
    if (holder !== undefined && !place(holder, tried)) return false;
    taken.set(code, cell);
    return true;
  });
  options.forEach((_, cell) => place(cell, new Set()));
  const assigned: (string | undefined)[] = Array(options.length).fill(undefined);
  for (const [code, cell] of taken) assigned[cell] = code;
  return assigned;
}

/** Condition groups that take more than general knowledge, left out below Hard. */
const EXCLUDED_GROUPS: Record<Difficulty, Set<string>> = {
  easy: new Set(['nameShape', 'wealth', 'living', 'land', 'food', 'energy', 'society', 'height', 'climate', 'subregion', 'driving']),
  medium: new Set(['nameShape', 'living', 'land', 'energy', 'society', 'height']),
  hard: new Set(),
};

export function buildGrid(topic: GridTopic, size: number, rng: Rng, language: GameLanguage = 'en', difficulty: Difficulty = 'hard'): { rows: Condition[]; columns: Condition[] } | null {
  const countries = topic.scope ? COUNTRIES.filter(topic.scope.test) : COUNTRIES;
  const allowed = (c: Condition) => !EXCLUDED_GROUPS[difficulty].has(c.group);
  const theme = topic.theme.filter(allowed);
  const themeLabels = new Set(theme.map((c) => c.label));
  const pool = CONDITIONS.filter((c) => allowed(c) && !themeLabels.has(c.label) && !(topic.scope && c.group === 'continent'));
  const matchesByLabel = new Map<string, Set<string>>();
  const listMatches = (condition: Condition) => {
    let codes = matchesByLabel.get(condition.label);
    if (!codes) {
      codes = new Set(countries.filter((country) => condition.test(country, language)).map((c) => c.code));
      matchesByLabel.set(condition.label, codes);
    }
    return codes;
  };
  const countAnswers = (row: Condition, column: Condition) => {
    const columnMatches = listMatches(column);
    let count = 0;
    for (const code of listMatches(row)) if (columnMatches.has(code)) count++;
    return count;
  };
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    // Some themes cannot fill every row (e.g. Central Asia is too small), so later attempts mix in other rows.
    const themeRowCount = size - Math.floor((attempt * size) / MAX_ATTEMPTS);
    const themeRows = shuffle(theme, rng).slice(0, themeRowCount);
    const otherRows = pickConditionsFromDistinctGroups(shuffle(pool, rng), size - themeRows.length, new Set(themeRows.map((r) => r.group)));
    const rows = shuffle([...themeRows, ...otherRows], rng);
    if (rows.length < size) continue;
    const rowGroups = new Set(rows.map((r) => r.group));
    const fitting = pool.filter((c) => !rowGroups.has(c.group) && rows.every((r) => countAnswers(r, c) >= MIN_ANSWERS_PER_CELL));
    const columns = pickConditionsFromDistinctGroups(shuffle(fitting, rng), size, new Set());
    if (columns.length !== size) continue;
    const options = rows.flatMap((row) => columns.map((column) => [...listMatches(row)].filter((code) => listMatches(column).has(code))));
    if (assignDistinctCountries(options).every(Boolean)) return { rows, columns };
  }
  return null;
}

const isUsed = (round: GridRound, code: string) => round.cells.some((c) => c?.code === code);

/** Unused countries that fit an empty cell, the most populous (better known) first. */
function listOpenAnswers(round: GridRound, cell: number): Country[] {
  const row = round.rows[Math.floor(cell / round.size)];
  const column = round.columns[cell % round.size];
  return COUNTRIES.filter(
    (c) => (!round.scope || round.scope.test(c)) && row.test(c, round.language) && column.test(c, round.language) && !isUsed(round, c.code),
  ).sort((a, b) => population(b) - population(a));
}

/** Empty cells whose every possible country is already on the grid. */
function listBlockedCells(round: GridRound): number[] {
  return round.cells.flatMap((c, i) => (!c && !listOpenAnswers(round, i).length ? [i] : []));
}

/** Some squares are empty and none of them can be filled. */
function isStuck(round: GridRound): boolean {
  const empty = round.cells.filter((c) => !c).length;
  return empty > 0 && listBlockedCells(round).length === empty;
}

function viewGridCells(round: GridRound, revealing: boolean) {
  const examples = revealing
    ? assignDistinctCountries(round.cells.map((c, i) => (c ? [] : listOpenAnswers(round, i).map((country) => country.code))))
    : [];
  return round.cells.map((c, i) => {
    if (c) return { label: COUNTRY_BY_CODE.get(c.code)!.name, playerId: c.playerId, flagCode: c.code };
    const example = examples[i] ? COUNTRY_BY_CODE.get(examples[i]) : undefined;
    return example ? { label: example.name, playerId: '', flagCode: example.code, revealed: true } : null;
  });
}

function startGrid(topicId: string, ctx: StartContext): GridRound {
  const topic = GRID_TOPICS.find((t) => t.id === topicId);
  if (!topic) throw new RuleError('Unknown topic');
  let size = ctx.playerIds.length >= LARGE_GRID_PLAYERS ? 4 : 3;
  const language = ctx.language ?? 'en';
  let grid = buildGrid(topic, size, ctx.rng, language, ctx.difficulty);
  if (!grid && size > 3) grid = buildGrid(topic, (size = 3), ctx.rng, language, ctx.difficulty);
  if (!grid) throw new RuleError('Could not build a grid');
  return { language, size, scope: topic.scope, rows: grid.rows, columns: grid.columns, cells: Array(size * size).fill(null) };
}

interface PartyGridAnswer {
  text: string;
  cell: number;
  code: string | null;
}

interface PartyGridRound {
  grid: GridRound;
  party: PartyRound<PartyGridAnswer>;
  rng: Rng;
}

function revealGridAnswers(round: PartyGridRound): void {
  const votes = new Map<number, Map<string, number>>();
  revealPartyAnswers(round.party, ({ code, cell, text }) => {
    const country = code ? COUNTRY_BY_CODE.get(code) : undefined;
    const row = round.grid.rows[Math.floor(cell / round.grid.size)];
    const column = round.grid.columns[cell % round.grid.size];
    const correct = !!country && (!round.grid.scope || round.grid.scope.test(country))
      && row.test(country, round.grid.language) && column.test(country, round.grid.language);
    if (correct) {
      const byCountry = votes.get(cell) ?? new Map<string, number>();
      byCountry.set(country.code, (byCountry.get(country.code) ?? 0) + 1);
      votes.set(cell, byCountry);
    }
    return { correct, text, cell };
  });
  for (const [cell, byCountry] of votes) {
    const mostVotes = Math.max(...byCountry.values());
    const tied = [...byCountry].filter(([, count]) => count === mostVotes).map(([code]) => code);
    const code = tied.length === 1 ? tied[0] : pickRandom(tied, round.rng);
    round.grid.cells[cell] = { code, playerId: '' };
  }
  settlePartyReveal(round.party, round.grid.cells.every(Boolean) || isStuck(round.grid));
}

export const gridMode: Mode<PartyGridRound> = {
  id: 'grid',
  name: 'Grid',
  topics: GRID_TOPICS.map((t) => ({ id: t.id, title: t.title, theme: `grid-${t.id}` })),
  persistent: Object.fromEntries([
    ...CONDITIONS.map((c) => [`condition:${c.label}`, c]),
    // Subregion rows are built inline in their topic rather than listed in CONDITIONS.
    ...GRID_TOPICS.flatMap((t) => t.theme.map((c) => [`condition:${c.group}:${c.label}`, c] as const).filter(([, c]) => !CONDITIONS.includes(c))),
    ...GRID_TOPICS.filter((t) => t.scope).map((t) => [`scope:${t.id}`, t.scope!]),
  ]),
  turnSecondsFactor: 2,
  description: 'Everyone picks a square at once. Correct players stay in; the most common answer fills each square.',
  metricLabel: 'correct answers',
  start(topicId, ctx) {
    return { grid: startGrid(topicId, ctx), party: createPartyRound(ctx), rng: ctx.rng };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type a country');
    const cell = action.cell;
    if (cell === undefined || !Number.isInteger(cell) || cell < 0 || cell >= round.grid.cells.length) throw new RuleError('Choose a square');
    if (round.grid.cells[cell]) throw new RuleError('That square is taken');
    if (!listOpenAnswers(round.grid, cell).length) throw new RuleError('No country fits that square any more');
    const text = action.text.slice(0, 100);
    const code = matchAnswer(text, COUNTRY_ENTRIES);
    const country = code ? COUNTRY_BY_CODE.get(code) : undefined;
    if (!country) throw new RuleError(`"${text}" is not a country`);
    if (round.grid.scope && !round.grid.scope.test(country)) {
      throw new RuleError(`${country.name} is not in ${round.grid.scope.name}. Try another country`);
    }
    // Answers to the same question are not on the grid yet, so they may share a country.
    if (isUsed(round.grid, country.code)) throw new RuleError(`${country.name} is already on the grid`);
    recordPartyAnswer(round.party, playerId, { text, cell, code }, now, () => revealGridAnswers(round));
  },
  timeout: (round) => revealGridAnswers(round),
  deadline: (round) => round.party.deadline,
  advance(round, now) {
    advancePartyRound(round.party, now);
  },
  isFinished: (round) => round.party.stage === 'done',
  finish: (round) => finishPartyRound(round.party),
  addPlayer: (round, playerId) => addPartyPlayer(round.party, playerId),
  appealable: partyAppeals.appealable,
  accept(round, playerId) {
    const { code, cell } = acceptPartyAnswer(round.party, playerId);
    const { grid } = round;
    if (code && !grid.cells[cell] && !isUsed(grid, code)) grid.cells[cell] = { code, playerId: '' };
    settlePartyReveal(round.party, grid.cells.every(Boolean) || isStuck(grid));
  },
  metrics: (round) => round.party.scores,
  view(round) {
    return {
      kind: 'partyGrid',
      ...toPartyView(round.party),
      rows: round.grid.rows.map((r) => r.label),
      columns: round.grid.columns.map((c) => c.label),
      cells: viewGridCells(round.grid, round.party.closing || round.party.stage === 'done'),
      blocked: listBlockedCells(round.grid),
      stuck: isStuck(round.grid),
      suggestions: COUNTRY_NAMES,
    };
  },
};
