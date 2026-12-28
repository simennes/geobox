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
import { CAR_BRANDS } from '../content/carBrands';
import { findAnthem, findImage } from '../content/images';
import { LANDMARKS } from '../content/landmarks';
import { PEOPLE, type Person, type PersonCategory } from '../content/people';
import { addNorwegianAnswerAliases } from '../content/norwegian';
import { MUNICIPALITY_COUNTIES, NORWEGIAN_COUNTIES, US_STATES } from '../content/places';
import { DISHES, DOG_BREEDS, listSitePhotos, type Site, type SiteKind } from '../content/sites';
import { SONG_NAME_TOPICS } from '../content/songs';
import type { Mode } from '../mode';
import { RuleError, shuffle, type Rng } from '../util';
import { addScoredPlayer, advanceAfterReveal, advanceSimultaneousRound, createSimultaneousRound, recordSimultaneousAnswer, type SimultaneousRound } from './simultaneous';
import { withoutNorwegian } from '../international';
import { getCountryLevel, withinDifficulty } from '../difficulty';
import type { Difficulty } from '../../shared/types';

/** Below this many, a topic takes in the next level so rounds do not repeat the same few. */
const MIN_PROMPT_POOL = 15;

export interface NamePrompt {
  /** How well known the answer is, where the answer's country does not already say. */
  level?: Difficulty;
  /** Set where the text alone does not show whether International mode should skip it. */
  norwegian?: boolean;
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
  return image ? [{ prompt: { text: '', image }, answerId: l.countryCode, answerLabel: `${COUNTRY_NAME_BY_CODE.get(l.countryCode)} (${l.label})`, level: l.difficulty }] : [];
});

const toCityId = (city: string) => city.toLowerCase();
const LANDMARK_CITIES = [...new Set(LANDMARKS.filter((l) => l.city).map((l) => l.city))];
const LANDMARK_CITY_ENTRIES: AnswerEntry[] = addNorwegianAnswerAliases([
  ...LANDMARK_CITIES.map((city) => ({ id: toCityId(city), names: [city] })),
  ...CAPITAL_ENTRIES.filter((e) => !LANDMARK_CITIES.some((city) => e.names.includes(city))).map((e) => ({ id: toCityId(e.names[0]), names: e.names })),
]);

const LANDMARK_CITY_PROMPTS: NamePrompt[] = LANDMARKS.flatMap((l) => {
  const image = l.city ? findImage('landmarks', l.id) : null;
  return image ? [{ prompt: { text: '', image }, answerId: toCityId(l.city), answerLabel: `${l.city} (${l.label})`, level: l.difficulty }] : [];
});

const toSitePrompt = (site: Site, image: Prompt['image']): NamePrompt => ({ prompt: { text: '', image }, answerId: site.countryCode, answerLabel: `${COUNTRY_NAME_BY_CODE.get(site.countryCode)} (${site.label})` });

function createSiteTopic(kind: SiteKind, title: string, category?: CategoryId): NameTopic {
  const prompts = listSitePhotos(kind).map((site) => toSitePrompt(site, site.image));
  return { id: `site-${kind}`, title, category, question: 'Which country is this in?', universe: COUNTRY_ENTRIES, suggestions: COUNTRY_NAMES, buildPrompts: (rng) => shuffle(prompts, rng) };
}

const DISH_PROMPTS: NamePrompt[] = DISHES.flatMap((dish) => {
  const image = findImage('dishes', dish.id);
  return image ? [toSitePrompt(dish, image)] : [];
});

const DOG_ENTRIES: AnswerEntry[] = addNorwegianAnswerAliases(DOG_BREEDS.map(({ id, names }) => ({ id, names })));
const DOG_PROMPTS: NamePrompt[] = DOG_BREEDS.flatMap((breed) => {
  const image = findImage('dogs', breed.id);
  return image ? [{ prompt: { text: '', image }, answerId: breed.id, answerLabel: breed.names[0] }] : [];
});

/** Countries that share a melody, so either answer counts. */
const SHARED_ANTHEMS = [['gr', 'cy'], ['ee', 'fi']];
const ANTHEM_PROMPTS: NamePrompt[] = COUNTRIES.filter(isWellKnownCountry).flatMap((c) => {
  const anthem = findAnthem(c.code);
  if (!anthem) return [];
  return [{ prompt: { text: '', audioUrl: anthem.url }, answerId: c.code, acceptedIds: SHARED_ANTHEMS.find((codes) => codes.includes(c.code)), answerLabel: c.name }];
});

const COUNTY_ENTRIES = NORWEGIAN_COUNTIES.map((names) => ({ id: names[0], names }));

const MIN_PEOPLE_PER_TOPIC = 10;
const PERSON_ENTRIES = addUniqueSurnames(addNorwegianAnswerAliases(PEOPLE.map((p) => ({ id: p.id, names: [p.name, ...p.altNames] }))));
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
    return image ? [{ prompt: { text: '', image }, answerId: p.id, answerLabel: p.name, norwegian: p.countryCode === 'no', level: p.difficulty }] : [];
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
  createSiteTopic('heritage', 'World Heritage', 'history'),
  createSiteTopic('castles', 'Castles', 'history'),
  createSiteTopic('parks', 'National parks'),
  {
    id: 'dishes',
    title: 'National dishes',
    category: 'food',
    question: 'Which country does this dish come from?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) => shuffle(DISH_PROMPTS, rng),
  },
  {
    id: 'dogBreeds',
    title: 'Dog breeds',
    category: 'nature',
    question: 'Which dog breed is this?',
    universe: DOG_ENTRIES,
    suggestions: null,
    buildPrompts: (rng) => shuffle(DOG_PROMPTS, rng),
  },
  {
    id: 'carBrands',
    title: 'Car brands',
    category: 'culture',
    question: 'Which country does this car brand come from?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) => shuffle(CAR_BRANDS, rng).map((c) => ({ prompt: { text: c.brand }, answerId: c.countryCode, answerLabel: COUNTRY_NAME_BY_CODE.get(c.countryCode)! })),
  },
  {
    id: 'anthems',
    title: 'Whose anthem?',
    category: 'culture',
    question: 'Which country has this national anthem?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    buildPrompts: (rng) => shuffle(ANTHEM_PROMPTS, rng),
  },
  ...SONG_NAME_TOPICS,
  ...PEOPLE_TOPICS,
];

const TOPIC_BY_ID = new Map(NAME_TOPICS.map((t) => [t.id, t]));

const QUESTIONS_PER_ROUND = 5;

type NameItRound = SimultaneousRound<NamePrompt, { text: string; correct: boolean }> & { topic: NameTopic };

function scoreNameQuestion(round: SimultaneousRound<NamePrompt, { text: string; correct: boolean }>): void {
  for (const [playerId, answer] of Object.entries(round.answers)) {
    if (answer.correct) round.scores[playerId]++;
  }
}

export const nameItMode: Mode<NameItRound> = {
  id: 'nameIt',
  name: 'Name it',
  description: 'Everyone answers five shared questions. Each correct answer earns one point.',
  metricLabel: 'correct answers',
  topics: NAME_TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  persistent: Object.fromEntries(TOPIC_BY_ID),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const all = withoutNorwegian(topic.buildPrompts(ctx.rng), () => '', ctx.international, QUESTIONS_PER_ROUND);
    const questions = withinDifficulty(all, (p) => p.level ?? getCountryLevel(p.answerId), ctx.difficulty, MIN_PROMPT_POOL).slice(0, QUESTIONS_PER_ROUND);
    if (!questions.length) throw new RuleError('No questions available');
    return { ...createSimultaneousRound<NamePrompt, { text: string; correct: boolean }>(questions, ctx), topic };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type an answer');
    const question = round.questions[round.index];
    const text = action.text.slice(0, 100).trim();
    if (!text) throw new RuleError('Type an answer');
    const id = matchAnswer(text, round.topic.universe);
    const correct = id !== null && (id === question.answerId || !!question.acceptedIds?.includes(id));
    recordSimultaneousAnswer(round, playerId, { text, correct }, now, scoreNameQuestion);
  },
  timeout: (round, now) => advanceSimultaneousRound(round, now, scoreNameQuestion),
  advance: advanceAfterReveal,
  deadline: (round) => round.deadline,
  isFinished: (round) => round.stage === 'done',
  finish(round) {
    round.stage = 'done';
    round.deadline = null;
  },
  addPlayer: addScoredPlayer,
  metrics: (round) => round.scores,
  appealable: (round) =>
    round.stage === 'reveal' ? Object.entries(round.answers).filter(([, a]) => !a.correct).map(([playerId, a]) => ({ playerId, text: a.text })) : [],
  accept(round, playerId) {
    const answer = round.answers[playerId];
    if (round.stage !== 'reveal' || !answer || answer.correct) throw new RuleError('There is no answer to accept');
    answer.correct = true;
    round.scores[playerId]++;
  },
  view(round) {
    const question = round.questions[round.index];
    return {
      kind: 'nameIt',
      question: round.topic.question,
      prompt: question.prompt,
      suggestions: round.topic.suggestions,
      index: round.index,
      total: round.questions.length,
      deadline: round.deadline,
      answered: Object.keys(round.answers),
      scores: round.scores,
      reveal: round.stage === 'answer' ? null : { answer: question.answerLabel, answers: round.answers },
    };
  },
};
