import type { PlayerAction } from '../../shared/events';
import { MATCH_TOPICS, type MatchPair, type MatchTopic } from '../content/matching';
import type { Mode } from '../mode';
import { RuleError, shuffle, type Rng } from '../util';
import { addScoredPlayer, advanceAfterReveal, advanceSimultaneousRound, createSimultaneousRound, recordSimultaneousAnswer, type SimultaneousRound } from './simultaneous';

const SETS = 3;
const PAIRS_PER_SET = 6;

interface MatchSet {
  left: MatchPair[];
  right: string[];
  solution: number[];
}

type MatchingRound = SimultaneousRound<MatchSet, number[]> & { question: string };

const TOPIC_BY_ID = new Map(MATCH_TOPICS.map((t) => [t.id, t]));

/** Builds sets where no left or right label repeats, so every set has exactly one solution. */
function buildMatchSets(topic: MatchTopic, rng: Rng): MatchSet[] {
  const pool = shuffle(topic.pairs, rng);
  const sets: MatchSet[] = [];
  for (let s = 0; s < SETS; s++) {
    const chosen: MatchPair[] = [];
    for (let i = 0; i < pool.length && chosen.length < PAIRS_PER_SET; i++) {
      const pair = pool[i];
      const clashes = chosen.some((c) => c.right === pair.right || (c.left === pair.left && c.leftFlag === pair.leftFlag));
      if (clashes) continue;
      chosen.push(pair);
      pool.splice(i--, 1);
    }
    if (chosen.length < PAIRS_PER_SET) break;
    const right = shuffle(
      chosen.map((c) => c.right),
      rng,
    );
    sets.push({ left: chosen, right, solution: chosen.map((c) => right.indexOf(c.right)) });
  }
  return sets;
}

function scoreMatchSet(round: SimultaneousRound<MatchSet, number[]>): void {
  const { solution } = round.questions[round.index];
  for (const [playerId, pairs] of Object.entries(round.answers)) {
    round.scores[playerId] += pairs.filter((r, i) => r === solution[i]).length;
  }
}

export const matchingMode: Mode<MatchingRound> = {
  id: 'matching',
  name: 'Matching',
  description: 'Pair up six items on each side. One point per correct pair.',
  metricLabel: 'correct pairs',
  turnSecondsFactor: 2,
  topics: MATCH_TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const sets = buildMatchSets(topic, ctx.rng);
    return { ...createSimultaneousRound<MatchSet, number[]>(sets, ctx), question: topic.question };
  },
  act(round, playerId, action: PlayerAction, now) {
    if (action.type !== 'match') throw new RuleError('Match the items');
    const size = round.questions[round.index].left.length;
    const valid = action.pairs.length === size && new Set(action.pairs).size === size && action.pairs.every((r) => r >= 0 && r < size);
    if (!valid) throw new RuleError('Pair every item exactly once');
    recordSimultaneousAnswer(round, playerId, action.pairs, now, scoreMatchSet);
  },
  timeout: (round, now) => advanceSimultaneousRound(round, now, scoreMatchSet),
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
    const set = round.questions[round.index];
    return {
      kind: 'matching',
      question: round.question,
      index: round.index,
      total: round.questions.length,
      left: set.left.map((p) => ({ label: p.left, flagCode: p.leftFlag })),
      right: set.right,
      deadline: round.deadline,
      answered: Object.keys(round.answers),
      scores: round.scores,
      reveal: round.stage === 'answer' ? null : { solution: set.solution, picks: round.answers },
    };
  },
};
