import { matchAnswer } from '../../shared/answers';
import type { PointlessView } from '../../shared/types';
import rawViews from '../../content/pointless.json';
import { POINTLESS_TOPICS, type PointlessAnswer, type PointlessQuestion } from '../content/pointless';
import type { Mode } from '../mode';
import { RuleError, sample } from '../util';
import { addScoredPlayer, advanceAfterReveal, advanceSimultaneousRound, createSimultaneousRound, recordSimultaneousAnswer, type SimultaneousRound } from './simultaneous';

const QUESTIONS_PER_ROUND = 4;
const MIN_ANSWERS = 8;
const SHOWN_OBSCURE = 5;
const SHOWN_POPULAR = 3;

/** An answer with its Pointless score: 0 is the least known, 100 the best known. */
export interface ScoredAnswer extends PointlessAnswer {
  score: number;
}

export interface ScoredQuestion {
  id: string;
  prompt: string;
  answers: ScoredAnswer[];
}

const VIEWS = rawViews as Record<string, Record<string, number>>;

/** Ranks answers by yearly page views; ties share the lower score, and answers without data count as 0 views. */
export function scoreAnswersByViews(question: PointlessQuestion, views: Record<string, number>): ScoredQuestion {
  const known = question.answers;
  const countFor = (a: PointlessAnswer) => views[a.id] ?? 0;
  const counts = known.map(countFor);
  const answers = known.map((a) => {
    const fewer = counts.filter((c) => c < countFor(a)).length;
    return { ...a, score: Math.round((100 * fewer) / Math.max(1, known.length - 1)) };
  });
  return { id: question.id, prompt: question.prompt, answers: answers.sort((a, b) => a.score - b.score) };
}

export const pointsForPointlessScore = (score: number) => Math.max(1, Math.ceil((100 - score) / 20));

const TOPICS = POINTLESS_TOPICS.map((t) => ({
  ...t,
  questions: t.questions.filter((q) => q.id in VIEWS).map((q) => scoreAnswersByViews(q, VIEWS[q.id])).filter((q) => q.answers.length >= MIN_ANSWERS),
})).filter((t) => t.questions.length >= QUESTIONS_PER_ROUND);

const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

type PointlessRound = SimultaneousRound<ScoredQuestion, string> & { topicId: string };

function findAnswer(question: ScoredQuestion, text: string): ScoredAnswer | null {
  const id = matchAnswer(text, question.answers);
  return question.answers.find((a) => a.id === id) ?? null;
}

function scoreQuestion(round: SimultaneousRound<ScoredQuestion, string>): void {
  const question = round.questions[round.index];
  for (const [id, text] of Object.entries(round.answers)) {
    const answer = findAnswer(question, text);
    if (!answer) continue;
    round.scores[id] += pointsForPointlessScore(answer.score);
    if (answer.score === 0) round.highlights.push({ title: 'Pointless!', playerId: id, detail: `${answer.names[0]} for "${question.prompt}"`, score: 1 });
  }
}

export const pointlessMode: Mode<PointlessRound> = {
  id: 'pointless',
  name: 'Pointless',
  description: 'Give a correct answer that few people know. Obscure answers score up to 5, a pointless one is the best.',
  metricLabel: 'points',
  topics: TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    return { ...createSimultaneousRound<ScoredQuestion, string>(sample(topic.questions, QUESTIONS_PER_ROUND, ctx.rng), ctx), topicId };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type an answer');
    recordSimultaneousAnswer(round, playerId, action.text.slice(0, 100), now, scoreQuestion);
  },
  timeout: (round, now) => advanceSimultaneousRound(round, now, scoreQuestion),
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
  view(round): PointlessView {
    const question = round.questions[round.index];
    const toShown = (a: ScoredAnswer) => ({ label: a.names[0], flagCode: a.flagCode, score: a.score });
    return {
      kind: 'pointless',
      prompt: question.prompt,
      index: round.index,
      total: round.questions.length,
      deadline: round.deadline,
      answered: Object.keys(round.answers),
      scores: round.scores,
      reveal:
        round.stage === 'answer'
          ? null
          : {
              answers: Object.fromEntries(
                Object.entries(round.answers).map(([id, text]) => {
                  const answer = findAnswer(question, text);
                  return [id, { text, label: answer?.names[0] ?? null, flagCode: answer?.flagCode, score: answer?.score ?? null, points: answer ? pointsForPointlessScore(answer.score) : 0 }];
                }),
              ),
              obscure: question.answers.slice(0, SHOWN_OBSCURE).map(toShown),
              popular: question.answers.slice(-SHOWN_POPULAR).reverse().map(toShown),
            },
    };
  },
};
