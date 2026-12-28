import { formatNumber } from '../../shared/format';
import { CLOSEST_TOPICS, type ClosestQuestion } from '../content/quizzes';
import { COUNTRY_CLOSEST_TOPICS } from '../content/countryQuestions';
import { NORWAY_CLOSEST_TOPICS } from '../content/norwayStats';
import { SONG_YEAR_TOPICS } from '../content/songs';
import { WIKIDATA_CLOSEST_TOPICS } from '../content/wikidata';
import type { Mode } from '../mode';
import { RuleError, sample } from '../util';
import { addScoredPlayer, advanceAfterReveal, advanceSimultaneousRound, createSimultaneousRound, recordSimultaneousAnswer, type SimultaneousRound } from './simultaneous';
import { withoutNorwegian } from '../international';
import { withinDifficulty } from '../difficulty';

const QUESTIONS_PER_ROUND = 3;
const MIN_QUESTION_POOL = 12;
const TOPICS = [...CLOSEST_TOPICS, ...WIKIDATA_CLOSEST_TOPICS, ...COUNTRY_CLOSEST_TOPICS, ...NORWAY_CLOSEST_TOPICS, ...SONG_YEAR_TOPICS];
const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

type ClosestRound = SimultaneousRound<ClosestQuestion, number>;

/** Each player gets a point for every player whose guess was further off. Missing guesses count as furthest. */
function scoreClosestQuestion(round: ClosestRound): void {
  const question = round.questions[round.index];
  const answer = question.answer;
  const errorOf = (id: string) => (id in round.answers ? Math.abs(round.answers[id] - answer) : Infinity);
  for (const id of round.playerIds) {
    if (!(id in round.answers)) continue;
    round.scores[id] += round.playerIds.filter((other) => errorOf(other) > errorOf(id)).length;
  }
  const [bestId] = Object.keys(round.answers).sort((a, b) => errorOf(a) - errorOf(b));
  if (bestId) {
    round.highlights.push({
      title: 'Sharpest guess',
      playerId: bestId,
      detail: `Guessed ${formatNumber(round.answers[bestId])} for "${question.prompt}" (answer: ${formatAnswer(question)})`,
      score: -errorOf(bestId) / Math.max(Math.abs(answer), 1e-9),
    });
  }
}

function formatAnswer(question: ClosestQuestion): string {
  const number = formatNumber(question.answer);
  return question.unit ? `${number} ${question.unit}` : number;
}

export const closestGuessMode: Mode<ClosestRound> = {
  id: 'closestGuess',
  name: 'Closest guess',
  description: 'Everyone guesses a number at once. Closest wins.',
  metricLabel: 'points',
  turnSecondsFactor: 1.5,
  topics: TOPICS.map((t) => ({ id: t.id, title: t.title, theme: t.theme, category: t.category })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const questions = withoutNorwegian(topic.questions, (q) => q.prompt, ctx.international, QUESTIONS_PER_ROUND);
    return createSimultaneousRound(sample(withinDifficulty(questions, (q) => q.level, ctx.difficulty, MIN_QUESTION_POOL), QUESTIONS_PER_ROUND, ctx.rng), ctx);
  },
  act(round, playerId, action, now) {
    if (action.type !== 'guess' || !Number.isFinite(action.value)) throw new RuleError('Enter a number');
    recordSimultaneousAnswer(round, playerId, action.value, now, scoreClosestQuestion);
  },
  timeout: (round, now) => advanceSimultaneousRound(round, now, scoreClosestQuestion),
  advance: advanceAfterReveal,
  deadline: (round) => round.deadline,
  isFinished: (round) => round.stage === 'done',
  addPlayer: addScoredPlayer,
  finish(round) {
    round.stage = 'done';
    round.deadline = null;
  },
  metrics: (round) => round.scores,
  highlights: (round) => round.highlights,
  view(round) {
    const q = round.questions[round.index];
    return {
      kind: 'closest',
      index: round.index,
      total: round.questions.length,
      prompt: q.prompt,
      unit: q.unit,
      audioId: q.audioId,
      deadline: round.deadline,
      answered: Object.keys(round.answers),
      scores: round.scores,
      reveal: round.stage === 'answer' ? null : { answer: q.answer, display: formatAnswer(q), guesses: round.answers },
    };
  },
};
