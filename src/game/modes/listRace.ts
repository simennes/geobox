import { matchAnswer, findClosestEntry, type AnswerEntry } from '../../shared/answers';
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
import { acceptTurnAnswer, addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, listTurnAppeals, noteRejectedAnswer, recordTurnResult, toTurnView, type Turns } from '../turns';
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
    /** Tells a player why a known answer can't be right. {answer} and {letters} are filled in. */
    missReason?: string;
  };
  /** Randomized topics must check whether at least one variant meets the minimum. */
  partyEligible?(language: GameLanguage, minimumAnswers: number): boolean;
}

const CAPITAL_ENTRIES = COUNTRIES_WITH_CAPITAL.map(toCapitalEntry);
const US_STATE_ENTRIES = US_STATES.map((s) => ({ id: s.name, names: [s.name] }));
const COUNTY_ENTRIES = NORWEGIAN_COUNTIES.map((names) => ({ id: names[0], names }));

function countryList(id: string, title: string, question: string, missReason: string, test: (c: Country) => boolean, mapRegion?: MapRegionId): ListTopic {
  return {
    id,
    title,
    mapRegion,
    build: () => ({
      question,
      missReason,
      answers: COUNTRY_ENTRIES.filter((e) => test(COUNTRIES.find((c) => c.code === e.id)!)),
      universe: COUNTRY_ENTRIES,
      suggestions: COUNTRY_NAMES,
      flagCodes: true,
    }),
  };
}

const SET_MISS_REASONS: Record<string, string> = {
  eu: '{answer} is not in the EU',
  nato: '{answer} is not in NATO',
  monarchy: '{answer} is not a monarchy',
  euro: '{answer} does not use the euro',
  schengen: '{answer} is not in Schengen',
  commonwealth: '{answer} is not in the Commonwealth',
};

export const LIST_TOPICS: ListTopic[] = [
  countryList('europe', 'Countries in Europe', 'Name countries in Europe', '{answer} is not in Europe', (c) => c.continent === 'Europe', 'europe'),
  countryList('africa', 'Countries in Africa', 'Name countries in Africa', '{answer} is not in Africa', (c) => c.continent === 'Africa', 'africa'),
  countryList('asia', 'Countries in Asia', 'Name countries in Asia', '{answer} is not in Asia', (c) => c.continent === 'Asia', 'asia'),
  countryList('southAmerica', 'Countries in South America', 'Name countries in South America', '{answer} is not in South America', (c) => c.continent === 'South America', 'americas'),
  countryList(
    'northAmerica',
    'Countries in North and Central America',
    'Name countries in North and Central America',
    '{answer} is not in North and Central America',
    (c) => c.continent === 'North America',
    'americas',
  ),
  countryList('oceania', 'Countries in Oceania', 'Name countries in Oceania', '{answer} is not in Oceania', (c) => c.continent === 'Oceania', 'world'),
  ...COUNTRY_SETS.filter((s) => s.id in SET_MISS_REASONS).map((s) => {
    const codes = new Set(s.codes);
    return countryList(
      s.id,
      s.description,
      `Name ${s.description.charAt(0).toLowerCase()}${s.description.slice(1)}`,
      SET_MISS_REASONS[s.id],
      (c) => codes.has(c.code),
      s.id === 'monarchy' || s.id === 'commonwealth' ? 'world' : 'europe',
    );
  }),
  countryList('landlocked', 'Landlocked countries', 'Name landlocked countries', '{answer} has a coastline', (c) => c.landlocked, 'world'),
  countryList('french', 'French-speaking countries', 'Name countries where French is official', '{answer} does not have French as an official language', (c) => speaksLanguage(c, 'French'), 'world'),
  countryList('spanish', 'Spanish-speaking countries', 'Name countries where Spanish is official', '{answer} does not have Spanish as an official language', (c) => speaksLanguage(c, 'Spanish'), 'world'),
  countryList('arabic', 'Arabic-speaking countries', 'Name countries where Arabic is official', '{answer} does not have Arabic as an official language', (c) => speaksLanguage(c, 'Arabic'), 'world'),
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
      missReason: '{answer} is not in Europe',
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
        missReason: `{answer} is not in ${continent}`,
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
        missReason: `{answer} does not start with ${letter.toUpperCase()}`,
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
        missReason: `{answer} does not start with ${letter.toUpperCase()}`,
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
      missReason: '{answer} does not end in -ia',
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
      missReason: '{answer} has {letters} letters, not 4',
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
      missReason: '{answer} does not end in -stan or -land',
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
      missReason: '{answer} has {letters} letters, not 5',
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
      missReason: '{answer} has no double letter',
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
      missReason: '{answer} has no Z, X or Q',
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
      missReason: '{answer} does not start with the same letter as its country',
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
      missReason: '{answer} does not start and end with the same letter',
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
      missReason: '{answer} is only one word',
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
        missReason: `{answer} does not start with ${shown.join('/')}`,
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

/** The parts of a round needed to check one answer; shared with Bid and prove. */
export interface AnswerList {
  answers: AnswerEntry[];
  universe: AnswerEntry[];
  missReason?: string;
  language: GameLanguage;
  found: { id: string }[];
}

interface ListRound extends AnswerList {
  question: string;
  mapRegion?: MapRegionId;
  turns: Turns;
  suggestions: string[] | null;
  flagCodes: boolean;
  found: { id: string; label: string; playerId: string }[];
}

/** Finds the answer the text refers to, or the reason it can't be right. */
export function checkListAnswer(list: AnswerList, text: string): { answer: AnswerEntry } | { rejection: string; repeated?: boolean } {
  const id = matchAnswer(text, list.universe);
  const known = list.universe.find((entry) => entry.id === id);
  if (!known) return { rejection: `"${text}" was not recognised. Check the spelling` };
  const name = known.names[0];
  if (list.found.some((f) => f.id === id)) return { rejection: `${name} was already named`, repeated: true };
  const answer = list.answers.find((entry) => entry.id === id);
  if (answer) return { answer };
  const letters = displayAnswerName(known, list.language).match(/\p{L}/gu)?.length ?? 0;
  return { rejection: (list.missReason ?? '{answer} is not on the list').replace('{answer}', name).replace('{letters}', String(letters)) };
}

/** What an answer the host accepts counts as: the closest open answer, or the text itself. */
export function resolveAcceptedAnswer(list: AnswerList, text: string): { id: string; label: string } {
  const open = list.answers.filter((a) => !list.found.some((f) => f.id === a.id));
  const known = list.universe.find((entry) => entry.id === matchAnswer(text, list.universe));
  const entry = known ?? findClosestEntry(text, open);
  return entry && !list.found.some((f) => f.id === entry.id)
    ? { id: entry.id, label: entry.names[0] }
    : { id: `host:${list.found.length}`, label: text };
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
      return { ...built, mapRegion: topic.mapRegion, flagCodes: built.flagCodes ?? false, language: ctx.language ?? 'en', turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds), found: [] };
    },
    act(round, playerId, action, now) {
      assertActivePlayer(round.turns, playerId);
      if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type an answer');
      const text = action.text.trim().slice(0, 100);
      if (!text) throw new RuleError('Type an answer');
      const result = checkListAnswer(round, text);
      if ('rejection' in result) {
        noteRejectedAnswer(round.turns, playerId, result.rejection);
        if (!result.repeated) round.turns.rejected = { playerId, text };
        return;
      }
      const { id, names } = result.answer;
      round.found.push({ id, label: names[0], playerId });
      recordTurnResult(round.turns, true, names[0], now);
      if (round.found.length === round.answers.length) endTurns(round.turns);
    },
    timeout(round, now) {
      if (endTurnPause(round.turns, now)) return;
      recordTurnResult(round.turns, false, "Time's up", now);
    },
    deadline: (round) => round.turns.deadline,
    isFinished: (round) => round.turns.over,
    finish: (round) => endTurns(round.turns),
    addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
    appealable: (round) => listTurnAppeals(round.turns),
    accept(round, playerId, now) {
      const rejected = listTurnAppeals(round.turns).find((a) => a.playerId === playerId);
      if (!rejected) throw new RuleError('There is no answer to accept');
      const { id, label } = resolveAcceptedAnswer(round, rejected.text);
      acceptTurnAnswer(round.turns, playerId, label, now);
      round.found.push({ id, label, playerId });
      if (round.found.length >= round.answers.length) endTurns(round.turns);
    },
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
          flagCode: round.flagCodes && !f.id.startsWith('host:') ? f.id : undefined,
          mapId: round.mapRegion && !f.id.startsWith('host:') ? f.id : undefined,
        })),
        total: round.answers.length,
        mapRegion: round.mapRegion,
      };
    },
    missed: (round) => round.answers.filter((a) => !round.found.some((f) => f.id === a.id)).map((a) => a.names[0]),
  };
}

export const listRaceMode = createListMode('listRace', 'List race', 'Take turns naming answers that fit. You are out if the time runs out.', LIST_TOPICS);
export const letterChallengeMode = createListMode(
  'letterChallenge',
  'Letter challenge',
  'Take turns naming answers that match the letter rule. You are out if the time runs out.',
  LETTER_TOPICS,
);
