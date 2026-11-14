import { matchAnswer } from '../../shared/answers';
import { translateGameText, type GameLanguage } from '../../shared/i18n';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_ENTRIES, COUNTRY_NAMES, speaksLanguage, type Country, type StatKey } from '../content/countries';
import { COUNTRY_SET_BY_ID } from '../content/sets';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, recordTurnResult, toTurnView, type Turns } from '../turns';
import { RuleError, shuffle, type Rng } from '../util';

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
  test: (c) => c.stats[key] !== undefined && test(c.stats[key]),
});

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
  { id: 'numbers', title: 'By the numbers', theme: listConditionsInGroups('living', 'land', 'size', 'wealth') },
  { id: 'sportAndPower', title: 'Sport and power', theme: listConditionsInGroups('sport', 'power') },
  { id: 'landAndBorders', title: 'Land and borders', theme: listConditionsInGroups('geography', 'size') },
];

interface GridRound {
  language: GameLanguage;
  turns: Turns;
  size: number;
  scope: GridTopic['scope'];
  rows: Condition[];
  columns: Condition[];
  cells: ({ code: string; playerId: string } | null)[];
  /** Turns each player has had, so the round can stop once everyone has had the same number. */
  taken: Record<string, number>;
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

export function buildGrid(topic: GridTopic, size: number, rng: Rng, language: GameLanguage = 'en'): { rows: Condition[]; columns: Condition[] } | null {
  const countries = topic.scope ? COUNTRIES.filter(topic.scope.test) : COUNTRIES;
  const themeLabels = new Set(topic.theme.map((c) => c.label));
  const pool = CONDITIONS.filter((c) => !themeLabels.has(c.label) && !(topic.scope && c.group === 'continent'));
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
    const themeRows = shuffle(topic.theme, rng).slice(0, themeRowCount);
    const otherRows = pickConditionsFromDistinctGroups(shuffle(pool, rng), size - themeRows.length, new Set(themeRows.map((r) => r.group)));
    const rows = shuffle([...themeRows, ...otherRows], rng);
    if (rows.length < size) continue;
    const rowGroups = new Set(rows.map((r) => r.group));
    const fitting = pool.filter((c) => !rowGroups.has(c.group) && rows.every((r) => countAnswers(r, c) >= MIN_ANSWERS_PER_CELL));
    const columns = pickConditionsFromDistinctGroups(shuffle(fitting, rng), size, new Set());
    if (columns.length === size) return { rows, columns };
  }
  return null;
}

/** Equal turns for everyone: leftover squares stay empty rather than giving early players an extra go. */
function countTurnsEach(round: GridRound): number {
  return Math.max(1, Math.floor(round.cells.length / round.turns.order.length));
}

/** An unused country that fits an empty cell, preferring populous (better known) ones. */
export function findExampleAnswer(round: GridRound, cell: number): Country | undefined {
  const row = round.rows[Math.floor(cell / round.size)];
  const column = round.columns[cell % round.size];
  return COUNTRIES.filter(
    (c) => (!round.scope || round.scope.test(c)) && row.test(c, round.language) && column.test(c, round.language) && !round.cells.some((x) => x?.code === c.code),
  ).sort((a, b) => population(b) - population(a))[0];
}

function submitCell(round: GridRound, playerId: string, text: string | null, cell: number, now: number): void {
  const code = text === null ? null : matchAnswer(text, COUNTRY_ENTRIES);
  const country = code ? COUNTRY_BY_CODE.get(code) : undefined;
  if (country && round.scope && !round.scope.test(country)) {
    throw new RuleError(`${country.name} is not in ${round.scope.name}. Try another country`);
  }
  const row = round.rows[Math.floor(cell / round.size)];
  const column = round.columns[cell % round.size];
  const used = !!country && round.cells.some((c) => c?.code === country.code);
  const correct = !!country && !used && row.test(country, round.language) && column.test(country, round.language);
  if (correct) round.cells[cell] = { code: country.code, playerId };
  let shown = country?.name ?? `"${text}"`;
  if (text === null) shown = "Time's up";
  else if (used) shown = `${shown} is already on the grid`;
  else if (!correct) shown = `${shown} doesn't fit ${row.label} + ${column.label}`;
  const example = correct ? undefined : findExampleAnswer(round, cell);
  const isLastPlayer = round.turns.order.filter((id) => !round.turns.eliminated.includes(id)).length === 1;
  round.taken[playerId] = (round.taken[playerId] ?? 0) + 1;
  recordTurnResult(round.turns, correct, shown, now, !correct && isLastPlayer && example ? `Could have been ${example.name}` : undefined);
  const turnsEach = countTurnsEach(round);
  const everyoneDone = round.turns.order
    .filter((id) => !round.turns.eliminated.includes(id))
    .every((id) => (round.taken[id] ?? 0) >= turnsEach);
  if (round.turns.over || !(everyoneDone || round.cells.every(Boolean))) return;
  if (round.turns.paused) round.turns.closing = true;
  else endTurns(round.turns);
}

export const gridMode: Mode<GridRound> = {
  id: 'grid',
  name: 'Grid',
  description: 'Claim a square with a country that fits both its row and column. A miss knocks you out.',
  metricLabel: 'squares claimed',
  turnSecondsFactor: 2,
  topics: GRID_TOPICS.map((t) => ({ id: t.id, title: t.title, theme: `grid-${t.id}` })),
  start(topicId, ctx) {
    const topic = GRID_TOPICS.find((t) => t.id === topicId);
    if (!topic) throw new RuleError('Unknown topic');
    let size = ctx.playerIds.length >= LARGE_GRID_PLAYERS ? 4 : 3;
    const language = ctx.language ?? 'en';
    let grid = buildGrid(topic, size, ctx.rng, language);
    if (!grid && size > 3) grid = buildGrid(topic, (size = 3), ctx.rng, language);
    if (!grid) throw new RuleError('Could not build a grid');
    return {
      language,
      turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds),
      size,
      scope: topic.scope,
      rows: grid.rows,
      columns: grid.columns,
      cells: Array(size * size).fill(null),
      taken: {},
    };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type a country');
    const cell = action.cell;
    if (cell === undefined || !Number.isInteger(cell) || cell < 0 || cell >= round.cells.length) throw new RuleError('Choose a square');
    if (round.cells[cell]) throw new RuleError('That square is taken');
    submitCell(round, playerId, action.text.slice(0, 100), cell, now);
  },
  timeout(round, now) {
    if (endTurnPause(round.turns, now) || round.turns.over) return;
    const playerId = round.turns.order[round.turns.index];
    submitCell(round, playerId, null, round.cells.findIndex((c) => !c), now);
  },
  deadline: (round) => round.turns.deadline,
  isFinished: (round) => round.turns.over,
  finish: (round) => endTurns(round.turns),
  addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
  metrics: (round) => round.turns.correct,
  view(round) {
    const revealing = round.turns.closing || round.turns.over;
    return {
      kind: 'grid',
      turn: toTurnView(round.turns),
      rows: round.rows.map((r) => r.label),
      columns: round.columns.map((c) => c.label),
      cells: round.cells.map((c, i) => {
        if (c) return { label: COUNTRY_BY_CODE.get(c.code)!.name, playerId: c.playerId, flagCode: c.code };
        const example = revealing ? findExampleAnswer(round, i) : undefined;
        return example ? { label: example.name, playerId: '', flagCode: example.code, revealed: true } : null;
      }),
      suggestions: COUNTRY_NAMES,
      turnsEach: countTurnsEach(round),
    };
  },
};
