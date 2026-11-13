import { addUniqueSurnames, matchAnswer, type AnswerEntry } from '../../shared/answers';
import type { CategoryId, Prompt } from '../../shared/types';
import {
  CAPITAL_NAMES,
  COUNTRIES,
  COUNTRIES_WITH_CAPITAL,
  COUNTRY_ENTRIES,
  COUNTRY_NAMES,
  CONTINENT_GROUPS,
  isCountryInContinentGroup,
  isWellKnownCountry,
  toCapitalEntry,
} from '../content/countries';
import { findImage } from '../content/images';
import { LANDMARKS } from '../content/landmarks';
import { PEOPLE, type Person, type PersonCategory } from '../content/people';
import { MUNICIPALITY_COUNTIES, NORWEGIAN_COUNTIES, US_STATES } from '../content/places';
import { SONG_NAME_TOPICS } from '../content/songs';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, isTurnPaused, recordTurnResult, toTurnView, type Turns } from '../turns';
import { RuleError, shuffle, type Rng } from '../util';

export interface NamePrompt {
  prompt: Prompt;
  answerId: string;
  /** Other answers that also count, e.g. any credited artist on a song. */
  acceptedIds?: string[];
  answerLabel: string;
}

export interface NameTopic {
  id: string;
  title: string;
  category?: CategoryId;
  question: string;
  /** All answers that can be typed; matching against all of them keeps typo tolerance from picking the wrong one. */
  universe: AnswerEntry[];
  suggestions: string[] | null;
  buildPrompts(rng: Rng): NamePrompt[];
}

const TLD_OVERRIDES: Record<string, string> = { gb: 'uk' };
const CAPITAL_ENTRIES = COUNTRIES_WITH_CAPITAL.map(toCapitalEntry);
const US_CAPITAL_ENTRIES = US_STATES.map((s) => ({ id: s.name, names: [s.capital] }));
const COUNTRY_NAME_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c.name]));

const ARMS_PROMPTS: NamePrompt[] = COUNTRIES.filter(isWellKnownCountry).flatMap((c) => {
  const image = findImage('arms', c.code);
  return image ? [{ prompt: { text: '', image }, answerId: c.code, answerLabel: c.name }] : [];
});

const LANDMARK_PROMPTS: NamePrompt[] = LANDMARKS.flatMap((l) => {
  const image = findImage('landmarks', l.id);
  return image ? [{ prompt: { text: '', image }, answerId: l.countryCode, answerLabel: `${COUNTRY_NAME_BY_CODE.get(l.countryCode)} (${l.label})` }] : [];
});

const toCityId = (city: string) => city.toLowerCase();
const LANDMARK_CITIES = [...new Set(LANDMARKS.filter((l) => l.city).map((l) => l.city))];
const LANDMARK_CITY_ENTRIES: AnswerEntry[] = [
  ...LANDMARK_CITIES.map((city) => ({ id: toCityId(city), names: [city] })),
  ...CAPITAL_ENTRIES.filter((e) => !LANDMARK_CITIES.some((city) => e.names.includes(city))).map((e) => ({ id: toCityId(e.names[0]), names: e.names })),
];

const LANDMARK_CITY_PROMPTS: NamePrompt[] = LANDMARKS.flatMap((l) => {
  const image = l.city ? findImage('landmarks', l.id) : null;
  return image ? [{ prompt: { text: '', image }, answerId: toCityId(l.city), answerLabel: `${l.city} (${l.label})` }] : [];
});

const COUNTY_ENTRIES = NORWEGIAN_COUNTIES.map((names) => ({ id: names[0], names }));

const MIN_PEOPLE_PER_TOPIC = 10;
const PERSON_ENTRIES = addUniqueSurnames(PEOPLE.map((p) => ({ id: p.id, names: [p.name, ...p.altNames] })));
const PERSON_CATEGORY_TITLES: Record<PersonCategory, string> = {
  leader: 'Leaders and rulers',
  science: 'Scientists',
  arts: 'Artists and entertainers',
  explorer: 'Explorers',
};
const PERSON_CATEGORY_CATEGORIES: Record<PersonCategory, CategoryId> = { leader: 'history', science: 'science', arts: 'culture', explorer: 'history' };

function createPeopleTopic(id: string, title: string, filter: (p: Person) => boolean, category: CategoryId = 'history'): NameTopic & { size: number } {
  const prompts: NamePrompt[] = PEOPLE.filter(filter).flatMap((p) => {
    const image = findImage('people', p.id);
    return image ? [{ prompt: { text: '', image }, answerId: p.id, answerLabel: p.name }] : [];
  });
  return { id, title, category, question: 'Who is this?', universe: PERSON_ENTRIES, suggestions: null, buildPrompts: (rng) => shuffle(prompts, rng), size: prompts.length };
}

const PEOPLE_TOPICS: NameTopic[] = [
  createPeopleTopic('people', 'Famous faces', (p) => p.difficulty !== 'hard'),
  createPeopleTopic('people-hard', 'Hard famous faces', (p) => p.difficulty === 'hard'),
  ...(Object.keys(PERSON_CATEGORY_TITLES) as PersonCategory[]).map((c) =>
    createPeopleTopic(`people-${c}`, PERSON_CATEGORY_TITLES[c], (p) => p.category === c, PERSON_CATEGORY_CATEGORIES[c]),
  ),
  createPeopleTopic('people-europe', 'Famous Europeans', (p) => isCountryInContinentGroup(p.countryCode, 'europe')),
  createPeopleTopic('people-americas', 'Famous faces of the Americas', (p) => isCountryInContinentGroup(p.countryCode, 'americas')),
  createPeopleTopic('people-norway', 'Famous Norwegians', (p) => p.countryCode === 'no'),
].filter((t) => t.size >= MIN_PEOPLE_PER_TOPIC);

function buildFlagPrompts(countries: typeof COUNTRIES, rng: Rng): NamePrompt[] {
  return shuffle(countries, rng).map((c) => ({ prompt: { text: '', flagCode: c.code }, answerId: c.code, answerLabel: c.name }));
}

const CONTINENT_FLAG_TOPICS: NameTopic[] = CONTINENT_GROUPS.map((group) => ({
  id: `flags-${group.id}`,
  title: `Flags of ${group.title}`,
  question: 'Which country has this flag?',
  universe: COUNTRY_ENTRIES,
  suggestions: COUNTRY_NAMES,
  buildPrompts: (rng) => buildFlagPrompts(COUNTRIES.filter((c) => isCountryInContinentGroup(c.code, group.id)), rng),
}));

export const NAME_TOPICS: NameTopic[] = [
  {
    id: 'flags',
    title: 'Flags',
    question: 'Which country has this flag?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) => buildFlagPrompts(COUNTRIES.filter(isWellKnownCountry), rng),
  },
  {
    id: 'flagsHard',
    title: 'Hard flags',
    question: 'Which country has this flag?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) => buildFlagPrompts(COUNTRIES.filter((c) => !isWellKnownCountry(c)), rng),
  },
  ...CONTINENT_FLAG_TOPICS,
  {
    id: 'silhouettes',
    title: 'Silhouettes',
    question: 'Which country has this shape?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) =>
      shuffle(COUNTRIES.filter((c) => c.onMap && isWellKnownCountry(c)), rng).map((c) => ({
        prompt: { text: '', shapeCode: c.code },
        answerId: c.code,
        answerLabel: c.name,
      })),
  },
  {
    id: 'coatsOfArms',
    title: 'Coats of arms',
    question: 'Which country has this coat of arms?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) => shuffle(ARMS_PROMPTS, rng),
  },
  {
    id: 'landmarks',
    title: 'Landmarks',
    question: 'Which country is this in?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) => shuffle(LANDMARK_PROMPTS, rng),
  },
  {
    id: 'landmarkCities',
    title: 'Landmark cities',
    question: 'Which city is this in?',
    universe: LANDMARK_CITY_ENTRIES,
    suggestions: LANDMARK_CITY_ENTRIES.map((e) => e.names[0]),
    buildPrompts: (rng) => shuffle(LANDMARK_CITY_PROMPTS, rng),
  },
  {
    id: 'municipalityCounty',
    title: 'Municipality to county',
    question: 'Which county is this municipality in?',
    universe: COUNTY_ENTRIES,
    suggestions: COUNTY_ENTRIES.map((e) => e.id),
    buildPrompts: (rng) =>
      shuffle(MUNICIPALITY_COUNTIES, rng).map((m) => ({ prompt: { text: m.municipality }, answerId: m.county, answerLabel: m.county })),
  },
  {
    id: 'capitals',
    title: 'Capitals',
    question: 'What is the capital?',
    universe: CAPITAL_ENTRIES,
    suggestions: CAPITAL_NAMES,
    buildPrompts: (rng) =>
      shuffle(COUNTRIES_WITH_CAPITAL.filter(isWellKnownCountry), rng).map((c) => ({
        prompt: { text: c.name, flagCode: c.code },
        answerId: c.code,
        answerLabel: c.capital!,
      })),
  },
  {
    id: 'capitalToCountry',
    title: 'Whose capital?',
    question: 'Which country has this capital?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) =>
      shuffle(COUNTRIES_WITH_CAPITAL.filter(isWellKnownCountry), rng).map((c) => ({ prompt: { text: c.capital! }, answerId: c.code, answerLabel: c.name })),
  },
  {
    id: 'usCapitals',
    title: 'US state capitals',
    question: 'What is the capital of this US state?',
    universe: US_CAPITAL_ENTRIES,
    suggestions: US_STATES.map((s) => s.capital),
    buildPrompts: (rng) => shuffle(US_STATES, rng).map((s) => ({ prompt: { text: s.name }, answerId: s.name, answerLabel: s.capital })),
  },
  {
    id: 'domains',
    title: 'Internet domains',
    question: 'Which country uses this internet domain?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) =>
      shuffle(COUNTRIES.filter(isWellKnownCountry), rng).map((c) => ({
        prompt: { text: `.${TLD_OVERRIDES[c.code] ?? c.code}` },
        answerId: c.code,
        answerLabel: c.name,
      })),
  },
  ...SONG_NAME_TOPICS,
  ...PEOPLE_TOPICS,
];

const TOPIC_BY_ID = new Map(NAME_TOPICS.map((t) => [t.id, t]));

interface NameItRound {
  topic: NameTopic;
  turns: Turns;
  prompts: NamePrompt[];
  current: NamePrompt | null;
}

function drawNextPrompt(round: NameItRound): void {
  round.current = round.prompts.pop() ?? null;
  if (!round.current) endTurns(round.turns);
}

function answerCurrent(round: NameItRound, text: string | null, now: number): void {
  const current = round.current!;
  const id = text === null ? null : matchAnswer(text, round.topic.universe);
  const correct = id !== null && (id === current.answerId || !!current.acceptedIds?.includes(id));
  const shown = text === null ? "Time's up" : correct ? current.answerLabel : `"${text}" is wrong`;
  recordTurnResult(round.turns, correct, shown, now, correct ? undefined : current.answerLabel);
  if (!isTurnPaused(round.turns)) drawNextPrompt(round);
}

export const nameItMode: Mode<NameItRound> = {
  id: 'nameIt',
  name: 'Name it',
  description: 'Take turns naming what you see. A wrong answer knocks you out.',
  metricLabel: 'correct answers',
  topics: NAME_TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const prompts = topic.buildPrompts(ctx.rng);
    return { topic, turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds), prompts, current: prompts.pop() ?? null };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type an answer');
    answerCurrent(round, action.text.slice(0, 100), now);
  },
  timeout(round, now) {
    if (endTurnPause(round.turns, now)) {
      if (!round.turns.over) drawNextPrompt(round);
    } else if (round.current) answerCurrent(round, null, now);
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
      question: round.topic.question,
      prompt: round.current?.prompt ?? null,
      suggestions: round.topic.suggestions,
      given: [],
      total: null,
    };
  },
};
