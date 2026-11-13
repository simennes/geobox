import { MEASURE_LISTS, type ValueItem, type ValueList } from '../content/lists';
import { STAT_LISTS } from '../content/statLists';
import { WIKIDATA_MEASURE_LISTS } from '../content/wikidata';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, isTurnPaused, recordTurnResult, toTurnView, type Turns } from '../turns';
import { RuleError } from '../util';
import { drawSpacedItems } from './line';

// Higher or lower is unclear for directions, so the north-south and west-east lists stay ranking-only.
const LISTS = [...STAT_LISTS.filter((l) => l.id !== 'capitalLongitude'), ...MEASURE_LISTS.filter((l) => l.id !== 'latitude'), ...WIKIDATA_MEASURE_LISTS];
const LIST_BY_ID = new Map(LISTS.map((l) => [l.id, l]));

interface HigherLowerRound {
  list: ValueList;
  turns: Turns;
  current: ValueItem;
  next: ValueItem | null;
  deck: ValueItem[];
  history: ValueItem[];
}

function shiftToNext(round: HigherLowerRound): void {
  round.history.push(round.current);
  round.current = round.next!;
  round.next = round.deck.pop() ?? null;
  if (!round.next) endTurns(round.turns);
}

function judgeGuess(round: HigherLowerRound, higher: boolean | null, now: number): void {
  const next = round.next!;
  const correct = higher !== null && (higher ? next.value >= round.current.value : next.value <= round.current.value);
  const reveal = `${next.label}: ${round.list.format(next.value)}`;
  const text = correct ? reveal : higher === null ? "Time's up" : `Wrong, it was ${higher ? 'lower' : 'higher'}`;
  recordTurnResult(round.turns, correct, text, now, correct ? undefined : reveal);
  if (!isTurnPaused(round.turns)) shiftToNext(round);
}

export const higherLowerMode: Mode<HigherLowerRound> = {
  id: 'higherLower',
  name: 'Higher or lower',
  description: 'Is the next one higher or lower? A wrong guess knocks you out.',
  metricLabel: 'correct guesses',
  topics: LISTS.map((l) => ({ id: l.id, title: l.title, category: l.category })),
  start(topicId, ctx) {
    const list = LIST_BY_ID.get(topicId);
    if (!list) throw new RuleError('Unknown topic');
    const deck = drawSpacedItems(list, ctx.rng);
    const current = deck.pop()!;
    return { list, turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds), current, next: deck.pop() ?? null, deck, history: [] };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (action.type !== 'higher') throw new RuleError('Choose higher or lower');
    judgeGuess(round, action.higher === true, now);
  },
  timeout(round, now) {
    if (endTurnPause(round.turns, now)) {
      if (!round.turns.over) shiftToNext(round);
    } else if (round.next) judgeGuess(round, null, now);
  },
  deadline: (round) => round.turns.deadline,
  isFinished: (round) => round.turns.over,
  finish: (round) => endTurns(round.turns),
  addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
  metrics: (round) => round.turns.correct,
  view(round) {
    const format = (item: ValueItem) => ({ label: item.label, display: round.list.format(item.value), flagCode: item.flagCode });
    return {
      kind: 'higherLower',
      turn: toTurnView(round.turns),
      question: round.list.title,
      current: format(round.current),
      next: round.next
        ? { label: round.next.label, flagCode: round.next.flagCode, display: isTurnPaused(round.turns) ? round.list.format(round.next.value) : undefined }
        : null,
      history: round.history.slice(-4).map(format),
    };
  },
};
