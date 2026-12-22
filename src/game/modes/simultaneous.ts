import type { PlayerAction } from '../../shared/events';
import type { ModeId, QuizQuestionView } from '../../shared/types';
import type { Highlight, Mode, ModeTopic, StartContext } from '../mode';
import { RuleError } from '../util';

/** Shared flow for rounds where everyone answers the same question at once. */
export interface SimultaneousRound<Q, A> {
  questions: Q[];
  index: number;
  stage: 'answer' | 'reveal' | 'done';
  deadline: number | null;
  answerMs: number;
  playerIds: string[];
  answers: Record<string, A>;
  /** Placements not yet locked in; they count if the time runs out. */
  drafts?: Record<string, A>;
  scores: Record<string, number>;
  highlights: Highlight[];
}

export function createSimultaneousRound<Q, A>(questions: Q[], ctx: StartContext): SimultaneousRound<Q, A> {
  return {
    questions,
    index: 0,
    stage: 'answer',
    deadline: ctx.now + ctx.turnSeconds * 1000,
    answerMs: ctx.turnSeconds * 1000,
    playerIds: ctx.playerIds,
    answers: {},
    scores: Object.fromEntries(ctx.playerIds.map((id) => [id, 0])),
    highlights: [],
  };
}

export function addScoredPlayer(round: { playerIds: string[]; scores: Record<string, number> }, playerId: string): void {
  if (round.playerIds.includes(playerId)) return;
  round.playerIds.push(playerId);
  round.scores[playerId] = 0;
}

function assertCanAnswer<Q, A>(round: SimultaneousRound<Q, A>, playerId: string): void {
  if (round.stage !== 'answer') throw new RuleError('Wait for the next question');
  if (!round.playerIds.includes(playerId)) throw new RuleError('You joined after this round started');
  if (playerId in round.answers) throw new RuleError('You already answered');
}

export function recordSimultaneousAnswer<Q, A>(
  round: SimultaneousRound<Q, A>,
  playerId: string,
  answer: A,
  now: number,
  scoreQuestion: (round: SimultaneousRound<Q, A>) => void,
): void {
  assertCanAnswer(round, playerId);
  round.answers[playerId] = answer;
  if (round.playerIds.every((id) => id in round.answers)) revealQuestion(round, now, scoreQuestion);
}

export function recordSimultaneousDraft<Q, A>(round: SimultaneousRound<Q, A>, playerId: string, answer: A, now: number): void {
  assertCanAnswer(round, playerId);
  if (round.deadline !== null && now >= round.deadline) throw new RuleError("Time's up");
  (round.drafts ??= {})[playerId] = answer;
}

export function lockSimultaneousDrafts<Q, A>(round: SimultaneousRound<Q, A>): void {
  if (round.stage === 'answer') round.answers = { ...round.drafts, ...round.answers };
}

function revealQuestion<Q, A>(round: SimultaneousRound<Q, A>, now: number, scoreQuestion: (round: SimultaneousRound<Q, A>) => void): void {
  scoreQuestion(round);
  round.stage = 'reveal';
  // The host moves on with Next.
  round.deadline = null;
}

export function advanceAfterReveal<Q, A>(round: SimultaneousRound<Q, A>, now: number): void {
  if (round.stage === 'reveal') advanceSimultaneousRound(round, now, () => {});
}

export function advanceSimultaneousRound<Q, A>(round: SimultaneousRound<Q, A>, now: number, scoreQuestion: (round: SimultaneousRound<Q, A>) => void): void {
  if (round.stage === 'answer') return revealQuestion(round, now, scoreQuestion);
  if (round.stage !== 'reveal') return;
  if (round.index + 1 >= round.questions.length) {
    round.stage = 'done';
    round.deadline = null;
    return;
  }
  round.index++;
  round.answers = {};
  round.drafts = {};
  round.stage = 'answer';
  round.deadline = now + round.answerMs;
}

export interface QuizQuestion {
  prompt: string;
  options: { label: string; flagCode?: string }[];
  correctIndex: number;
  explanation: string;
}

export interface QuizTopic extends ModeTopic {
  question: string;
  buildQuestions(ctx: StartContext): QuizQuestion[];
}

type QuizRound = SimultaneousRound<QuizQuestion, number> & { question: string };

function scoreQuizQuestion(round: SimultaneousRound<QuizQuestion, number>): void {
  const correctIndex = round.questions[round.index].correctIndex;
  for (const [playerId, pick] of Object.entries(round.answers)) {
    if (pick === correctIndex) round.scores[playerId]++;
  }
}

export function createQuizMode(id: ModeId, name: string, description: string, topics: QuizTopic[]): Mode<QuizRound> {
  const topicById = new Map(topics.map((t) => [t.id, t]));
  return {
    id,
    name,
    description,
    metricLabel: 'correct answers',
    topics: topics.map((t) => ({ id: t.id, title: t.title, category: t.category })),
    start(topicId, ctx) {
      const topic = topicById.get(topicId);
      if (!topic) throw new RuleError('Unknown topic');
      return { ...createSimultaneousRound<QuizQuestion, number>(topic.buildQuestions(ctx), ctx), question: topic.question };
    },
    act(round, playerId, action: PlayerAction, now) {
      if (action.type !== 'choose') throw new RuleError('Choose an option');
      const options = round.questions[round.index].options;
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= options.length) throw new RuleError('Invalid option');
      recordSimultaneousAnswer(round, playerId, action.index, now, scoreQuizQuestion);
    },
    timeout: (round, now) => advanceSimultaneousRound(round, now, scoreQuizQuestion),
    advance: advanceAfterReveal,
    deadline: (round) => round.deadline,
    isFinished: (round) => round.stage === 'done',
    addPlayer: addScoredPlayer,
    finish(round) {
      round.stage = 'done';
      round.deadline = null;
    },
    metrics: (round) => round.scores,
    view(round) {
      const q = round.questions[round.index];
      const current: QuizQuestionView = { prompt: q.prompt, options: q.options };
      return {
        kind: 'quiz',
        question: round.question,
        index: round.index,
        total: round.questions.length,
        current,
        deadline: round.deadline,
        answered: Object.keys(round.answers),
        scores: round.scores,
        reveal: round.stage === 'answer' ? null : { correctIndex: q.correctIndex, explanation: q.explanation, picks: round.answers },
      };
    },
  };
}
