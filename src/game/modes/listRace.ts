import { matchAnswer, type AnswerEntry } from '../../shared/answers';
import { translateGameText, type GameLanguage } from '../../shared/i18n';
import type { CategoryId, MapRegionId, ModeId } from '../../shared/types';
import {
  CAPITAL_NAMES,
  COUNTRIES,
  COUNTRIES_WITH_CAPITAL,
  COUNTRY_BY_CODE,
  COUNTRY_ENTRIES,
  COUNTRY_NAMES,
  normalizeLetter,
  speaksLanguage,
  toCapitalEntry,
  type Country,
} from '../content/countries';
import { NORWEGIAN_COUNTIES, US_STATES } from '../content/places';
import { COUNTRY_SETS } from '../content/sets';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, recordTurnResult, toTurnView, type Turns } from '../turns';
import { pickRandom, RuleError, type Rng } from '../util';

export interface ListTopic {
  id: string;
  title: string;
  category?: CategoryId;
  /** Map that fills in with answers; answer ids must be map ids (country codes or US state names). */
  mapRegion?: MapRegionId;
  build(rng: Rng, language?: GameLanguage, minimumAnswers?: number): {
    question: string;
    answers: AnswerEntry[];
    /** Wider set used for matching typos and telling "not on the list" apart from gibberish. */
    universe: AnswerEntry[];
    suggestions: string[] | null;
    flagCodes?: boolean;
  };
  /** Randomized topics must check whether at least one variant meets the minimum. */
  partyEligible?(language: GameLanguage, minimumAnswers: number): boolean;
}

const CAPITAL_ENTRIES = COUNTRIES_WITH_CAPITAL.map(toCapitalEntry);
const US_STATE_ENTRIES = US_STATES.map((s) => ({ id: s.name, names: [s.name] }));
const COUNTY_ENTRIES = NORWEGIAN_COUNTIES.map((names) => ({ id: names[0], names }));

function countryList(id: string, title: string, question: string, test: (c: Country) => boolean, mapRegion?: MapRegionId): ListTopic {
  return {
    id,
    title,
    mapRegion,
    build: () => ({
      question,
      answers: COUNTRY_ENTRIES.filter((e) => test(COUNTRIES.find((c) => c.code === e.id)!)),
      universe: COUNTRY_ENTRIES,
      suggestions: COUNTRY_NAMES,
      flagCodes: true,
    }),
  };
}

export const LIST_TOPICS: ListTopic[] = [
  countryList('europe', 'Countries in Europe', 'Name countries in Europe', (c) => c.continent === 'Europe', 'europe'),
  countryList('africa', 'Countries in Africa', 'Name countries in Africa', (c) => c.continent === 'Africa', 'africa'),
  countryList('asia', 'Countries in Asia', 'Name countries in Asia', (c) => c.continent === 'Asia', 'asia'),
  countryList('southAmerica', 'Countries in South America', 'Name countries in South America', (c) => c.continent === 'South America', 'americas'),
  countryList(
    'northAmerica',
    'Countries in North and Central America',
    'Name countries in North and Central America',
    (c) => c.continent === 'North America',
    'americas',
  ),
  countryList('oceania', 'Countries in Oceania', 'Name countries in Oceania', (c) => c.continent === 'Oceania', 'world'),
  ...COUNTRY_SETS.filter((s) => ['eu', 'nato', 'monarchy', 'euro', 'schengen', 'commonwealth'].includes(s.id)).map((s) => {
    const codes = new Set(s.codes);
    return countryList(
      s.id,
      s.description,
      `Name ${s.description.charAt(0).toLowerCase()}${s.description.slice(1)}`,
      (c) => codes.has(c.code),
      s.id === 'monarchy' || s.id === 'commonwealth' ? 'world' : 'europe',
    );
  }),
  countryList('landlocked', 'Landlocked countries', 'Name landlocked countries', (c) => c.landlocked, 'world'),
  countryList('french', 'French-speaking countries', 'Name countries where French is official', (c) => speaksLanguage(c, 'French'), 'world'),
  countryList('spanish', 'Spanish-speaking countries', 'Name countries where Spanish is official', (c) => speaksLanguage(c, 'Spanish'), 'world'),
  countryList('arabic', 'Arabic-speaking countries', 'Name countries where Arabic is official', (c) => speaksLanguage(c, 'Arabic'), 'world'),
  {
    id: 'usStates',
    title: 'US states',
    mapRegion: 'usa',
    build: () => ({ question: 'Name US states', answers: US_STATE_ENTRIES, universe: US_STATE_ENTRIES, suggestions: null }),
  },
  {
    id: 'norwegianCounties',
    title: 'Norwegian counties',
    build: () => ({ question: 'Name Norwegian counties (2024)', answers: COUNTY_ENTRIES, universe: COUNTY_ENTRIES, suggestions: null }),
  },
  {
    id: 'europeanCapitals',
    title: 'European capitals',
    build: () => ({
      question: 'Name capitals in Europe',
      answers: CAPITAL_ENTRIES.filter((e) => COUNTRIES.find((c) => c.code === e.id)!.continent === 'Europe'),
      universe: CAPITAL_ENTRIES,
      suggestions: CAPITAL_NAMES,
    }),
  },
  ...(['Africa', 'Asia', 'South America'] as const).map(
    (continent): ListTopic => ({
      id: `${continent.replace(' ', '').replace(/^./, (c) => c.toLowerCase())}Capitals`,
      title: `${continent === 'Africa' ? 'African' : continent === 'Asia' ? 'Asian' : 'South American'} capitals`,
      build: () => ({
        question: `Name capitals in ${continent}`,
        answers: CAPITAL_ENTRIES.filter((e) => COUNTRY_BY_CODE.get(e.id)!.continent === continent),
        universe: CAPITAL_ENTRIES,
        suggestions: CAPITAL_NAMES,
      }),
    }),
  ),
];

const MIN_ANSWERS_PER_LETTER = 10;

function displayAnswerName(entry: AnswerEntry, language: GameLanguage): string {
  return translateGameText(entry.names[0], language);
}

function initialLetter(name: string, language: GameLanguage): string {
  return language === 'nb' ? name.trim()[0].toLocaleLowerCase('nb') : normalizeLetter(name);
}

function startsWith(name: string, letter: string, language: GameLanguage = 'en'): boolean {
  return initialLetter(name, language) === letter;
}

function qualifyingLetters(names: string[], language: GameLanguage, minimumAnswers: number): string[] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(initialLetter(name, language), (counts.get(initialLetter(name, language)) ?? 0) + 1);
  return [...counts].filter(([, count]) => count >= Math.max(MIN_ANSWERS_PER_LETTER, minimumAnswers)).map(([letter]) => letter);
}

const US_STATE_LETTER_GROUPS = [['m', 'n'], ['a', 'c', 'd', 'f', 'g', 'h'], ['i', 'k', 'l', 'o'], ['n', 'o', 'p', 'r', 's']];
const statesStartingWith = (letters: string[]) => US_STATE_ENTRIES.filter((entry) => letters.some((letter) => startsWith(entry.id, letter)));

export const LETTER_TOPICS: ListTopic[] = [
  {
    id: 'countryLetter',
    title: 'Countries by letter',
    partyEligible: (language, minimumAnswers) => qualifyingLetters(COUNTRY_ENTRIES.map((entry) => displayAnswerName(entry, language)), language, minimumAnswers).length > 0,
    build(rng, language = 'en', minimumAnswers = 0) {
      const letter = pickRandom(qualifyingLetters(COUNTRY_ENTRIES.map((entry) => displayAnswerName(entry, language)), language, minimumAnswers), rng);
      return {
        question: `Name countries starting with ${letter.toUpperCase()}`,
        answers: COUNTRY_ENTRIES.filter((e) => startsWith(displayAnswerName(e, language), letter, language)),
        universe: COUNTRY_ENTRIES,
        suggestions: COUNTRY_NAMES,
        flagCodes: true,
      };
    },
  },
  {
    id: 'capitalLetter',
    title: 'Capitals by letter',
    partyEligible: (language, minimumAnswers) => qualifyingLetters(CAPITAL_ENTRIES.map((entry) => displayAnswerName(entry, language)), language, minimumAnswers).length > 0,
    build(rng, language = 'en', minimumAnswers = 0) {
      const letter = pickRandom(qualifyingLetters(CAPITAL_ENTRIES.map((entry) => displayAnswerName(entry, language)), language, minimumAnswers), rng);
      return {
        question: `Name capitals starting with ${letter.toUpperCase()}`,
        answers: CAPITAL_ENTRIES.filter((e) => startsWith(displayAnswerName(e, language), letter, language)),
        universe: CAPITAL_ENTRIES,
        suggestions: null,
      };
    },
  },
  {
    id: 'endsInIa',
    title: 'Countries ending in -ia',
    build: (_rng, language = 'en') => ({
      question: 'Name countries ending in "-ia"',
      answers: COUNTRY_ENTRIES.filter((e) => displayAnswerName(e, language).endsWith('ia')),
      universe: COUNTRY_ENTRIES,
      suggestions: null,
      flagCodes: true,
    }),
  },
  {
    id: 'fourLetters',
    title: 'Four-letter countries',
    build: (_rng, language = 'en') => ({
      question: 'Name countries with exactly four letters',
      answers: COUNTRY_ENTRIES.filter((e) => /^\p{L}{4}$/u.test(displayAnswerName(e, language))),
      universe: COUNTRY_ENTRIES,
      suggestions: null,
      flagCodes: true,
    }),
  },
  {
    id: 'endsInStanOrLand',
    title: 'Countries ending in -stan or -land',
    build: (_rng, language = 'en') => ({
      question: 'Name countries ending in "-stan", "-land" or "-lands"',
      answers: COUNTRY_ENTRIES.filter((e) => /(stan|lands?)$/.test(displayAnswerName(e, language))),
      universe: COUNTRY_ENTRIES,
      suggestions: null,
      flagCodes: true,
    }),
  },
  {
    id: 'fiveLetters',
    title: 'Five-letter countries',
    build: (_rng, language = 'en') => ({
      question: 'Name countries with exactly five letters',
      answers: COUNTRY_ENTRIES.filter((e) => /^\p{L}{5}$/u.test(displayAnswerName(e, language))),
      universe: COUNTRY_ENTRIES,
      suggestions: null,
      flagCodes: true,
    }),
  },
  {
    id: 'doubleLetter',
    title: 'Double letters',
    build: (_rng, language = 'en') => ({
      question: 'Name countries with a double letter, like Greece',
      answers: COUNTRY_ENTRIES.filter((e) => /(\p{L})\1/iu.test(displayAnswerName(e, language))),
      universe: COUNTRY_ENTRIES,
      suggestions: null,
      flagCodes: true,
    }),
  },
  {
    id: 'rareLetters',
    title: 'Z, X or Q',
    build: (_rng, language = 'en') => ({
      question: 'Name countries containing a Z, X or Q',
      answers: COUNTRY_ENTRIES.filter((e) => /[zxq]/i.test(displayAnswerName(e, language))),
      universe: COUNTRY_ENTRIES,
      suggestions: null,
      flagCodes: true,
    }),
  },
  {
    id: 'capitalSameInitial',
    title: 'Capital with the same initial',
    build: (_rng, language = 'en') => ({
      question: 'Name capitals that start with the same letter as their country',
      answers: CAPITAL_ENTRIES.filter((e) => initialLetter(displayAnswerName(e, language), language) === initialLetter(translateGameText(COUNTRY_BY_CODE.get(e.id)!.name, language), language)),
      universe: CAPITAL_ENTRIES,
      suggestions: null,
    }),
  },
  {
    id: 'sameFirstLast',
    title: 'Same first and last letter',
    build: (_rng, language = 'en') => ({
      question: 'Name countries that start and end with the same letter',
      answers: COUNTRY_ENTRIES.filter((e) => displayAnswerName(e, language)[0].toLowerCase() === displayAnswerName(e, language).at(-1)!.toLowerCase()),
      universe: COUNTRY_ENTRIES,
      suggestions: null,
      flagCodes: true,
    }),
  },
  {
    id: 'severalWords',
    title: 'Names with several words',
    build: (_rng, language = 'en') => ({
      question: 'Name countries whose name has more than one word',
      answers: COUNTRY_ENTRIES.filter((e) => displayAnswerName(e, language).includes(' ')),
      universe: COUNTRY_ENTRIES,
      suggestions: null,
      flagCodes: true,
    }),
  },
  {
    id: 'usStateLetter',
    title: 'US states by letter',
    partyEligible: (_language, minimumAnswers) => US_STATE_LETTER_GROUPS.some((letters) => statesStartingWith(letters).length >= minimumAnswers),
    build(rng, _language, minimumAnswers = 0) {
      const letters = pickRandom(US_STATE_LETTER_GROUPS.filter((group) => statesStartingWith(group).length >= minimumAnswers), rng);
      const shown = letters.map((l) => l.toUpperCase());
      return {
        question: `Name US states starting with ${shown.slice(0, -1).join(', ')} or ${shown.at(-1)}`,
        answers: statesStartingWith(letters),
        universe: US_STATE_ENTRIES,
        suggestions: null,
      };
    },
  },
];

function partyEligibleListTopic(topic: ListTopic, language: GameLanguage, minimumAnswers: number): boolean {
  return topic.partyEligible
    ? topic.partyEligible(language, minimumAnswers)
    : topic.build(() => 0, language).answers.length >= minimumAnswers;
}

interface ListRound {
  question: string;
  mapRegion?: MapRegionId;
  turns: Turns;
  answers: AnswerEntry[];
  universe: AnswerEntry[];
  suggestions: string[] | null;
  flagCodes: boolean;
  found: { id: string; label: string; playerId: string }[];
}

function submitAnswer(round: ListRound, playerId: string, text: string | null, now: number): void {
  const id = text === null ? null : matchAnswer(text, round.universe);
  const answer = round.answers.find((a) => a.id === id);
  const alreadyFound = round.found.some((f) => f.id === id);
  const correct = !!answer && !alreadyFound;
  if (correct) round.found.push({ id: answer.id, label: answer.names[0], playerId });
  let shown = answer?.names[0] ?? `"${text}"`;
  if (text === null) shown = "Time's up";
  else if (alreadyFound) shown = `${shown} was already named`;
  else if (!answer) shown = `${shown} is not on the list`;
  recordTurnResult(round.turns, correct, shown, now);
  if (round.found.length === round.answers.length) endTurns(round.turns);
}

function createListMode(id: ModeId, name: string, description: string, topics: ListTopic[]): Mode<ListRound> {
  const topicById = new Map(topics.map((t) => [t.id, t]));
  return {
    id,
    name,
    description,
    metricLabel: 'correct answers',
    topics: topics.map((t) => ({ id: t.id, title: t.title, category: t.category })),
    partyEligible(topicId, minimumAnswers, language) {
      const topic = topicById.get(topicId);
      return !!topic && partyEligibleListTopic(topic, language, minimumAnswers);
    },
    start(topicId, ctx) {
      const topic = topicById.get(topicId);
      if (!topic) throw new RuleError('Unknown topic');
      const minimumAnswers = ctx.minimumAnswers ?? 0;
      if (minimumAnswers > 0 && !partyEligibleListTopic(topic, ctx.language ?? 'en', minimumAnswers)) throw new RuleError('Not enough answers for Party Mode');
      const built = topic.build(ctx.rng, ctx.language, minimumAnswers);
      if (built.answers.length < minimumAnswers) throw new RuleError('Not enough answers for Party Mode');
      return { ...built, mapRegion: topic.mapRegion, flagCodes: built.flagCodes ?? false, turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds), found: [] };
    },
    act(round, playerId, action, now) {
      assertActivePlayer(round.turns, playerId);
      if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type an answer');
      submitAnswer(round, playerId, action.text.slice(0, 100), now);
    },
    timeout(round, now) {
      if (endTurnPause(round.turns, now)) return;
      const playerId = round.turns.order[round.turns.index];
      if (!round.turns.over) submitAnswer(round, playerId, null, now);
    },
    deadline: (round) => round.turns.deadline,
    isFinished: (round) => round.turns.over,
    finish: (round) => endTurns(round.turns),
    addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
    metrics: (round) => round.turns.correct,
    view(round) {
      return {
        kind: 'typed',
        turn: toTurnView(round.turns),
        question: round.question,
        prompt: null,
        suggestions: round.suggestions,
        given: round.found.map((f) => ({
          label: f.label,
          playerId: f.playerId,
          flagCode: round.flagCodes ? f.id : undefined,
          mapId: round.mapRegion ? f.id : undefined,
        })),
        total: round.answers.length,
        mapRegion: round.mapRegion,
      };
    },
    missed: (round) => round.answers.filter((a) => !round.found.some((f) => f.id === a.id)).map((a) => a.names[0]),
  };
}

export const listRaceMode = createListMode('listRace', 'List race', 'Take turns naming answers that fit. A miss or repeat knocks you out.', LIST_TOPICS);
export const letterChallengeMode = createListMode(
  'letterChallenge',
  'Letter challenge',
  'Take turns naming answers that match the letter rule. A miss or repeat knocks you out.',
  LETTER_TOPICS,
);
