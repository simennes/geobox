import { matchAnswer, normalizeAnswer } from '../../shared/answers';
import { translateGameText, type GameLanguage } from '../../shared/i18n';
import type { PointlessView } from '../../shared/types';
import { SURVEY_TOPICS, type SurveyAnswer, type SurveyQuestion } from '../content/pointlessSurvey';
import type { Mode } from '../mode';
import { RuleError, sample } from '../util';
import { addScoredPlayer, advanceAfterReveal, advanceSimultaneousRound, createSimultaneousRound, recordSimultaneousAnswer, type SimultaneousRound } from './simultaneous';

const QUESTIONS_PER_ROUND = 4;
const SHOWN_OBSCURE = 5;
const SHOWN_POPULAR = 3;

/** Percentage of the study participants who named the answer. */
export interface ScoredAnswer extends SurveyAnswer {
  score: number;
}

export interface ScoredQuestion {
  id: string;
  prompt: string;
  sampleSize: number;
  answers: ScoredAnswer[];
}

function scoreSurveyQuestion(question: SurveyQuestion): ScoredQuestion {
  const answers = question.answers.map((answer) => ({ ...answer, score: Math.round((100 * answer.named) / question.sampleSize) }));
  return { ...question, answers: answers.sort((a, b) => a.score - b.score) };
}

export const pointsForPointlessScore = (score: number) => 101 - score;

const TOPICS = SURVEY_TOPICS.map((t) => ({
  ...t,
  questions: t.questions.map(scoreSurveyQuestion),
}));

const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

type PointlessRound = SimultaneousRound<ScoredQuestion, string> & { language: GameLanguage };

function findAnswer(question: ScoredQuestion, text: string): ScoredAnswer | null {
  const input = normalizeAnswer(text);
  if (question.id === 'prime number' && /^\d+$/.test(input)) return question.answers.find((answer) => answer.id === input) ?? null;
  const id = matchAnswer(text, question.answers);
  return question.answers.find((a) => a.id === id) ?? null;
}

function answerLabel(answer: ScoredAnswer, language: GameLanguage): string {
  return language === 'nb' ? answer.labelNb : answer.names[0];
}

function scoreQuestion(round: SimultaneousRound<ScoredQuestion, string>, language: GameLanguage): void {
  const question = round.questions[round.index];
  for (const [id, text] of Object.entries(round.answers)) {
    const answer = findAnswer(question, text);
    if (!answer) continue;
    round.scores[id] += pointsForPointlessScore(answer.score);
    if (answer.score === 0) {
      round.highlights.push({ title: 'Pointless!', playerId: id, detail: `${answerLabel(answer, language)} – ${translateGameText(question.prompt, language)}`, score: 1 });
    }
  }
}

export const pointlessMode: Mode<PointlessRound> = {
  id: 'pointless',
  name: 'Pointless',
  description: 'Name an answer few UK study participants gave. Lower percentages earn more points.',
  metricLabel: 'points',
  topics: TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    return { ...createSimultaneousRound<ScoredQuestion, string>(sample(topic.questions, QUESTIONS_PER_ROUND, ctx.rng), ctx), language: ctx.language ?? 'en' };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'answer' || typeof action.text !== 'string' || !action.text.trim()) throw new RuleError('Type an answer');
    if (round.deadline !== null && now >= round.deadline) throw new RuleError("Time's up");
    recordSimultaneousAnswer(round, playerId, action.text.slice(0, 100), now, (pending) => scoreQuestion(pending, round.language));
  },
  timeout: (round, now) => advanceSimultaneousRound(round, now, (pending) => scoreQuestion(pending, round.language)),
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
    const toShown = (answer: ScoredAnswer) => ({ label: answerLabel(answer, round.language), score: answer.score });
    return {
      kind: 'pointless',
      prompt: question.prompt,
      sampleSize: question.sampleSize,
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
                  return [id, { text, label: answer ? answerLabel(answer, round.language) : null, score: answer?.score ?? null, points: answer ? pointsForPointlessScore(answer.score) : 0 }];
                }),
              ),
              obscure: question.answers.slice(0, SHOWN_OBSCURE).map(toShown),
              popular: question.answers.slice(-SHOWN_POPULAR).reverse().map(toShown),
            },
    };
  },
};
