import { matchAnswer } from '../../shared/answers';
import type { Top10View } from '../../shared/types';
import { TOP10_LISTS, type Top10List } from '../content/top10';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, recordTurnMiss, recordTurnResult, toTurnView, type Turns } from '../turns';
import { RuleError } from '../util';

const LIVES = 2;

interface Top10Round {
  list: Top10List;
  turns: Turns;
  lives: Record<string, number>;
  /** Rank index to finder. */
  found: Map<number, string>;
}

export const pointsForRank = (rank: number) => 1 + Math.floor((rank - 1) / 3);

const LIST_BY_ID = new Map(TOP10_LISTS.map((l) => [l.id, l]));

function submitAnswer(round: Top10Round, playerId: string, text: string | null, now: number): void {
  const id = text === null ? null : matchAnswer(text, round.list.universe);
  const index = round.list.entries.findIndex((e) => e.id === id);
  if (index >= 0 && !round.found.has(index)) {
    const points = pointsForRank(index + 1);
    round.found.set(index, playerId);
    // recordTurnResult adds one more.
    round.turns.correct[playerId] = (round.turns.correct[playerId] ?? 0) + points - 1;
    recordTurnResult(round.turns, true, `#${index + 1} ${round.list.entries[index].names[0]} (+${points})`, now);
    if (round.found.size === round.list.entries.length) endTurns(round.turns);
    return;
  }
  const named = index >= 0 ? round.list.entries[index].names[0] : round.list.universe.find((e) => e.id === id)?.names[0];
  let shown = text === null ? "Time's up" : index >= 0 ? `${named} was already named` : `${named ?? `"${text}"`} is not on the list`;
  round.lives[playerId] = Math.max(0, (round.lives[playerId] ?? 1) - 1);
  if (round.lives[playerId] > 0) {
    recordTurnMiss(round.turns, `${shown}, ${round.lives[playerId]} ${round.lives[playerId] === 1 ? 'life' : 'lives'} left`, now);
    return;
  }
  shown += ', out of lives';
  recordTurnResult(round.turns, false, shown, now);
}

export const top10Mode: Mode<Top10Round> = {
  id: 'top10',
  name: 'Top 10',
  description: 'Take turns naming entries on a top 10 list. Lower ranks are worth more. Two misses and you are out.',
  metricLabel: 'points',
  topics: TOP10_LISTS.map((l) => ({ id: l.id, title: l.title, category: l.category })),
  start(topicId, ctx) {
    const list = LIST_BY_ID.get(topicId);
    if (!list) throw new RuleError('Unknown topic');
    return {
      list,
      turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds),
      lives: Object.fromEntries(ctx.playerIds.map((id) => [id, LIVES])),
      found: new Map(),
    };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type an answer');
    submitAnswer(round, playerId, action.text.slice(0, 100), now);
  },
  timeout(round, now) {
    if (endTurnPause(round.turns, now)) return;
    if (!round.turns.over) submitAnswer(round, round.turns.order[round.turns.index], null, now);
  },
  deadline: (round) => round.turns.deadline,
  isFinished: (round) => round.turns.over,
  finish: (round) => endTurns(round.turns),
  addPlayer(round, playerId) {
    addTurnPlayer(round.turns, playerId);
    if (round.turns.order.includes(playerId)) round.lives[playerId] ??= LIVES;
  },
  metrics: (round) => round.turns.correct,
  view(round): Top10View {
    const showAll = round.turns.over || round.turns.closing;
    return {
      kind: 'top10',
      turn: toTurnView(round.turns),
      question: round.list.question,
      slots: round.list.entries.map((entry, i) => {
        const playerId = round.found.get(i) ?? null;
        const shown = playerId !== null || showAll;
        return {
          rank: i + 1,
          label: shown ? entry.names[0] : null,
          display: shown ? entry.display : null,
          flagCode: shown ? entry.flagCode : undefined,
          playerId,
          points: pointsForRank(i + 1),
        };
      }),
      lives: round.lives,
      maxLives: LIVES,
      suggestions: round.list.suggestions,
    };
  },
  missed: (round) => round.list.entries.filter((_, i) => !round.found.has(i)).map((e) => e.names[0]),
};
