import { matchAnswer } from '../../shared/answers';
import type { Mode } from '../mode';
import { RuleError } from '../util';
import { NAME_TOPICS, type NamePrompt, type NameTopic } from './nameIt';
import { addScoredPlayer } from './simultaneous';

const QUESTIONS_PER_ROUND = 5;
const ANSWER_MS = 10_000;
/** Time left to buzz after a wrong answer, if the question timer is nearly out. */
const MIN_REOPEN_MS = 5_000;
const WRONG_ANSWER_POINTS = -1;

const TOPIC_BY_ID = new Map(NAME_TOPICS.map((t) => [t.id, t]));

interface BuzzerRound {
  topic: NameTopic;
  prompts: NamePrompt[];
  index: number;
  stage: 'open' | 'answering' | 'reveal' | 'done';
  questionMs: number;
  /** Buzz window deadline, kept while someone answers. */
  openDeadline: number;
  answerDeadline: number | null;
  buzzedBy: string | null;
  lockedOut: string[];
  playerIds: string[];
  scores: Record<string, number>;
  lastMiss: { playerId: string; text: string } | null;
  winnerId: string | null;
}

function openQuestion(round: BuzzerRound, now: number): void {
  round.stage = 'open';
  round.openDeadline = now + round.questionMs;
  round.answerDeadline = null;
  round.buzzedBy = null;
  round.lockedOut = [];
  round.lastMiss = null;
  round.winnerId = null;
}

function reveal(round: BuzzerRound, winnerId: string | null): void {
  round.stage = 'reveal';
  round.winnerId = winnerId;
  round.buzzedBy = null;
  round.answerDeadline = null;
  if (winnerId) round.scores[winnerId]++;
}

function rejectAnswer(round: BuzzerRound, playerId: string, text: string, now: number): void {
  round.lockedOut.push(playerId);
  round.scores[playerId] += WRONG_ANSWER_POINTS;
  round.lastMiss = { playerId, text };
  round.buzzedBy = null;
  round.answerDeadline = null;
  if (round.lockedOut.length >= round.playerIds.length) reveal(round, null);
  else {
    round.stage = 'open';
    round.openDeadline = Math.max(round.openDeadline, now + MIN_REOPEN_MS);
  }
}

function moveToNextQuestion(round: BuzzerRound, now: number): void {
  if (round.stage !== 'reveal') throw new RuleError('Nothing to advance');
  if (round.index + 1 >= round.prompts.length) {
    round.stage = 'done';
    return;
  }
  round.index++;
  openQuestion(round, now);
}

function getBuzzerDeadline(round: BuzzerRound): number | null {
  if (round.stage === 'answering') return round.answerDeadline;
  if (round.stage === 'open') return round.openDeadline;
  return null;
}

export const buzzerMode: Mode<BuzzerRound> = {
  id: 'buzzer',
  name: 'Buzzer',
  description: 'Buzz in first and answer. A wrong answer costs a point and locks you out of that question.',
  metricLabel: 'points',
  topics: NAME_TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const prompts = topic.buildPrompts(ctx.rng).slice(0, QUESTIONS_PER_ROUND);
    const round: BuzzerRound = {
      topic,
      prompts,
      index: 0,
      stage: prompts.length ? 'open' : 'done',
      questionMs: ctx.turnSeconds * 1000,
      openDeadline: 0,
      answerDeadline: null,
      buzzedBy: null,
      lockedOut: [],
      playerIds: ctx.playerIds,
      scores: Object.fromEntries(ctx.playerIds.map((id) => [id, 0])),
      lastMiss: null,
      winnerId: null,
    };
    if (prompts.length) openQuestion(round, ctx.now);
    return round;
  },
  act(round, playerId, action, now) {
    if (!round.playerIds.includes(playerId)) throw new RuleError('You are not in this round');
    if (action.type === 'buzz') {
      if (round.stage !== 'open') throw new RuleError(round.buzzedBy ? 'Someone else buzzed first' : 'Wait for the next question');
      if (round.lockedOut.includes(playerId)) throw new RuleError('You are locked out of this question');
      round.stage = 'answering';
      round.buzzedBy = playerId;
      round.answerDeadline = now + ANSWER_MS;
      return;
    }
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Buzz first');
    if (round.stage !== 'answering' || round.buzzedBy !== playerId) throw new RuleError('Buzz first');
    const text = action.text.slice(0, 100);
    const current = round.prompts[round.index];
    if (matchAnswer(text, round.topic.universe) === current.answerId) reveal(round, playerId);
    else rejectAnswer(round, playerId, `"${text}"`, now);
  },
  timeout(round, now) {
    if (round.stage === 'answering') rejectAnswer(round, round.buzzedBy!, "Time's up", now);
    else if (round.stage === 'open') reveal(round, null);
    else if (round.stage === 'reveal') moveToNextQuestion(round, now);
  },
  deadline: getBuzzerDeadline,
  advance: moveToNextQuestion,
  isFinished: (round) => round.stage === 'done',
  addPlayer: addScoredPlayer,
  finish(round) {
    round.stage = 'done';
  },
  metrics: (round) => round.scores,
  view(round) {
    const current = round.prompts[Math.min(round.index, round.prompts.length - 1)];
    return {
      kind: 'buzzer',
      question: round.topic.question,
      prompt: current?.prompt ?? { text: '' },
      index: round.index,
      total: round.prompts.length,
      stage: round.stage === 'done' ? 'reveal' : round.stage,
      buzzedBy: round.buzzedBy,
      lockedOut: round.lockedOut,
      deadline: getBuzzerDeadline(round),
      scores: round.scores,
      suggestions: round.topic.suggestions,
      lastMiss: round.lastMiss,
      reveal: round.stage === 'reveal' || round.stage === 'done' ? { answer: current?.answerLabel ?? '', winnerId: round.winnerId } : null,
    };
  },
};
