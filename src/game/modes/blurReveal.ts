import { matchAnswer, type AnswerEntry } from '../../shared/answers';
import type { BlurAnswerView, CategoryId, ClueView, ModeId } from '../../shared/types';
import {
  COUNTRIES,
  COUNTRY_BY_CODE,
  COUNTRY_ENTRIES,
  COUNTRY_NAMES,
  CONTINENT_GROUPS,
  DIFFICULTY_TITLES,
  getCountryDifficulty,
  isCountryInContinentGroup,
  type Difficulty,
} from '../content/countries';
import { CLUE_TOPICS } from '../content/clues';
import { findImage, type ImageRef } from '../content/images';
import { LANDMARKS, NORWEGIAN_LANDMARK_PHOTOS, type Landmark } from '../content/landmarks';
import { SONG_INTRO_TOPICS } from '../content/songs';
import type { Mode } from '../mode';
import { RuleError, shuffle, type Rng } from '../util';
import { addScoredPlayer } from './simultaneous';
import { withoutNorwegian } from '../international';
import { getCountryLevel, withinDifficulty } from '../difficulty';

const PICTURES_PER_ROUND = 6;
/** Each clue ladder takes a while, so a round has fewer of them. */
const CLUE_LADDERS_PER_ROUND = 3;
export const BLUR_STEPS = 5;
const MIN_STEP_MS = 6_000;
/** Clues have to be read and thought about, so they get longer than a picture step. Passing skips the wait. */
const MIN_CLUE_STEP_MS = 12_000;
const CLUE_STEP_TURN_SHARE = 2 / 3;
/** Fewer possible answers than this makes guessing too easy, e.g. Oceania landmarks are all Australia or New Zealand. */
const MIN_DISTINCT_ANSWERS = 10;

export interface BlurPicture {
  level?: Difficulty;
  /** Set where the text alone does not show whether International mode should skip it. */
  norwegian?: boolean;
  image: ImageRef | null;
  flagCode: string | null;
  audioId?: string;
  /** Hard to easy, one per step. */
  clues?: ClueView[];
  answerId: string;
  /** Other answers that also count, e.g. any credited artist on a song. */
  acceptedIds?: string[];
  answerLabel: string;
}

export interface BlurTopic {
  id: string;
  title: string;
  category?: CategoryId;
  question: string;
  universe: AnswerEntry[];
  suggestions: string[];
  pictures: BlurPicture[];
  /** Builds pictures with fresh random clues for each round. */
  buildPictures?(rng: Rng): BlurPicture[];
}

const toLandmarkPicture = (l: Landmark): BlurPicture[] => {
  const image = findImage('landmarks', l.id);
  return image ? [{ image, flagCode: null, answerId: l.countryCode, answerLabel: `${COUNTRY_BY_CODE.get(l.countryCode)?.name} (${l.label})` }] : [];
};

const NORWEGIAN_LANDMARK_ENTRIES: AnswerEntry[] = NORWEGIAN_LANDMARK_PHOTOS.map((l) => ({ id: l.id, names: [l.label, ...l.altNames] }));

function landmarkTopic(id: string, title: string, filter: (l: Landmark) => boolean): BlurTopic {
  return {
    id,
    title,
    question: 'Which country is this in?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    pictures: LANDMARKS.filter(filter).flatMap(toLandmarkPicture),
  };
}

function flagTopic(id: string, title: string, filter: (code: string) => boolean): BlurTopic {
  return {
    id,
    title,
    question: 'Which country has this flag?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    pictures: COUNTRIES.filter((c) => filter(c.code)).map((c) => ({ image: null, flagCode: c.code, answerId: c.code, answerLabel: c.name })),
  };
}

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

const BLUR_TOPICS: BlurTopic[] = [
  landmarkTopic('landmarks', 'Blurry landmarks', (l) => l.difficulty !== 'hard'),
  landmarkTopic('landmarks-hard', 'Hard blurry landmarks', (l) => l.difficulty === 'hard'),
  ...CONTINENT_GROUPS.map((g) => landmarkTopic(`landmarks-${g.id}`, `Landmarks of ${g.title}`, (l) => isCountryInContinentGroup(l.countryCode, g.id))),
  {
    id: 'norwegianLandmarks',
    title: 'Norwegian landmarks',
    question: 'What is this?',
    universe: NORWEGIAN_LANDMARK_ENTRIES,
    suggestions: NORWEGIAN_LANDMARK_PHOTOS.map((l) => l.label),
    pictures: NORWEGIAN_LANDMARK_PHOTOS.flatMap((l) => {
      const image = findImage('landmarks', l.id);
      return image ? [{ image, flagCode: null, answerId: l.id, answerLabel: l.label }] : [];
    }),
  },
  ...DIFFICULTIES.map((d) =>
    flagTopic(`flags-${d}`, `Blurry flags: ${DIFFICULTY_TITLES[d].toLowerCase()}`, (code) => getCountryDifficulty(COUNTRY_BY_CODE.get(code)!) === d),
  ),
  ...CONTINENT_GROUPS.map((g) => flagTopic(`flags-${g.id}`, `Blurry flags of ${g.title}`, (code) => isCountryInContinentGroup(code, g.id))),
].filter((t) => new Set(t.pictures.map((p) => p.answerId)).size >= MIN_DISTINCT_ANSWERS);

interface BlurAnswer {
  text: string;
  step: number;
  correct: boolean;
}

interface BlurRound {
  topic: BlurTopic;
  pictures: BlurPicture[];
  index: number;
  step: number;
  turnMs: number;
  deadline: number | null;
  playerIds: string[];
  answers: Record<string, BlurAnswer>;
  passed: string[];
  scores: Record<string, number>;
  revealed: boolean;
  over: boolean;
}

const countSteps = (round: BlurRound) => round.pictures[round.index]?.clues?.length ?? BLUR_STEPS;
const pointsForStep = (round: BlurRound, step: number) => countSteps(round) - step;

function findStepDeadline(round: BlurRound, now: number): number {
  if (round.pictures[round.index]?.clues) return now + Math.max(MIN_CLUE_STEP_MS, round.turnMs * CLUE_STEP_TURN_SHARE);
  return now + Math.max(MIN_STEP_MS, round.turnMs / 2);
}

function revealPicture(round: BlurRound): void {
  round.revealed = true;
  round.deadline = null;
  for (const [playerId, answer] of Object.entries(round.answers)) {
    if (answer.correct) round.scores[playerId] += pointsForStep(round, answer.step);
  }
}

function advanceStep(round: BlurRound, now: number): void {
  if (round.step + 1 >= countSteps(round)) {
    revealPicture(round);
    return;
  }
  round.step++;
  round.passed = [];
  round.deadline = findStepDeadline(round, now);
}

function advanceStepIfEveryoneActed(round: BlurRound, now: number): void {
  const locked = Object.keys(round.answers);
  if (locked.length >= round.playerIds.length) revealPicture(round);
  else if (round.playerIds.every((id) => locked.includes(id) || round.passed.includes(id))) advanceStep(round, now);
}

function showNextPicture(round: BlurRound, now: number): void {
  if (!round.revealed) throw new RuleError('Nothing to advance');
  if (round.index + 1 >= round.pictures.length) {
    round.over = true;
    return;
  }
  round.index++;
  round.step = 0;
  round.answers = {};
  round.passed = [];
  round.revealed = false;
  round.deadline = findStepDeadline(round, now);
}

export function createStepRevealMode(id: ModeId, name: string, description: string, topics: BlurTopic[], picturesPerRound = PICTURES_PER_ROUND): Mode<BlurRound> {
  const topicById = new Map(topics.map((t) => [t.id, t]));
  return {
    id,
    name,
    description,
    metricLabel: 'points',
    topics: topics.map((t) => ({ id: t.id, title: t.title, category: t.category })),
    persistent: Object.fromEntries(topicById),
    start(topicId, ctx) {
      const topic = topicById.get(topicId);
      if (!topic) throw new RuleError('Unknown topic');
      const all = withoutNorwegian(topic.buildPictures?.(ctx.rng) ?? topic.pictures, (p) => p.answerLabel, ctx.international, picturesPerRound);
      const pool = withinDifficulty(all, (p) => p.level ?? getCountryLevel(p.answerId), ctx.difficulty, picturesPerRound * 3);
      const pictures = shuffle(pool, ctx.rng).slice(0, picturesPerRound);
      const round: BlurRound = {
        topic,
        pictures,
        index: 0,
        step: 0,
        turnMs: ctx.turnSeconds * 1000,
        deadline: null,
        playerIds: ctx.playerIds,
        answers: {},
        passed: [],
        scores: Object.fromEntries(ctx.playerIds.map((id) => [id, 0])),
        revealed: false,
        over: pictures.length === 0,
      };
      round.deadline = findStepDeadline(round, ctx.now);
      return round;
    },
    act(round, playerId, action, now) {
      if (!round.playerIds.includes(playerId)) throw new RuleError('You are not in this round');
      if (round.revealed) throw new RuleError('Wait for the next one');
      if (round.answers[playerId]) throw new RuleError('You already answered');
      if (action.type === 'pass') {
        if (!round.passed.includes(playerId)) round.passed.push(playerId);
      } else if (action.type === 'answer' && typeof action.text === 'string') {
        const text = action.text.slice(0, 100);
        const picture = round.pictures[round.index];
        const id = matchAnswer(text, round.topic.universe);
        const correct = id !== null && (id === picture.answerId || !!picture.acceptedIds?.includes(id));
        round.answers[playerId] = { text, step: round.step, correct };
      } else throw new RuleError('Answer or pass');
      advanceStepIfEveryoneActed(round, now);
    },
    timeout(round, now) {
      if (round.revealed) showNextPicture(round, now);
      else advanceStep(round, now);
    },
    deadline: (round) => round.deadline,
    advance: showNextPicture,
    isFinished: (round) => round.over,
    addPlayer: addScoredPlayer,
    finish(round) {
      round.over = true;
    },
    metrics: (round) => round.scores,
    appealable: (round) =>
      round.revealed ? Object.entries(round.answers).filter(([, a]) => !a.correct).map(([playerId, a]) => ({ playerId, text: a.text })) : [],
    accept(round, playerId) {
      const answer = round.answers[playerId];
      if (!round.revealed || !answer || answer.correct) throw new RuleError('There is no answer to accept');
      answer.correct = true;
      round.scores[playerId] += pointsForStep(round, answer.step);
    },
    view(round) {
      const picture = round.pictures[Math.min(round.index, round.pictures.length - 1)];
      const results: Record<string, BlurAnswerView> = Object.fromEntries(
        Object.entries(round.answers).map(([id, a]) => [id, { ...a, points: a.correct ? pointsForStep(round, a.step) : 0 }]),
      );
      const steps = countSteps(round);
      const step = round.revealed ? steps : round.step;
      return {
        kind: 'blur',
        question: round.topic.question,
        image: picture?.image ?? null,
        flagCode: picture?.flagCode ?? null,
        audioId: picture?.audioId ?? null,
        clues: picture?.clues ? picture.clues.slice(0, step + 1) : null,
        index: round.index,
        total: round.pictures.length,
        step,
        steps,
        deadline: round.deadline,
        answered: [...new Set([...Object.keys(round.answers), ...round.passed])],
        locked: Object.keys(round.answers),
        scores: round.scores,
        suggestions: round.topic.suggestions,
        reveal: round.revealed && picture ? { answer: picture.answerLabel, results } : null,
      };
    },
  };
}

export const blurRevealMode = createStepRevealMode(
  'blurReveal',
  'Blur reveal',
  'A picture sharpens step by step. Answer early for more points, or pass and wait. A wrong answer scores nothing.',
  BLUR_TOPICS,
);

export const clueLadderMode = createStepRevealMode(
  'clueLadder',
  'Clue ladder',
  'Clues go from hard to easy. Answer early for more points, or pass for another clue. A wrong answer scores nothing.',
  CLUE_TOPICS,
  CLUE_LADDERS_PER_ROUND,
);

export const introRevealMode = createStepRevealMode(
  'introReveal',
  'Song intro',
  'A song plays a little longer each step. Answer early for more points, or pass to hear more. A wrong answer scores nothing.',
  SONG_INTRO_TOPICS,
);
