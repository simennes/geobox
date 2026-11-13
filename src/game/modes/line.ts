import type { ModeId } from '../../shared/types';
import { MEASURE_LISTS, TIMELINE_LISTS, type ValueItem, type ValueList } from '../content/lists';
import { SONG_TIMELINE_LISTS } from '../content/songs';
import { WIKIDATA_MEASURE_LISTS, WIKIDATA_TIMELINE_LISTS } from '../content/wikidata';
import { STAT_LISTS } from '../content/statLists';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, isTurnPaused, recordTurnResult, toTurnView, type Turns } from '../turns';
import { RuleError, shuffle, type Rng } from '../util';

const MAX_DECK_SIZE = 40;

/** Picks items in random order, skipping any too close in value to one already picked. */
export function drawSpacedItems(list: ValueList, rng: Rng, limit = MAX_DECK_SIZE): ValueItem[] {
  const picked: ValueItem[] = [];
  for (const item of shuffle(list.items, rng)) {
    if (picked.every((p) => list.minGap(p.value, item.value))) picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
}

interface LineRound {
  list: ValueList;
  turns: Turns;
  /** Sorted from low to high. */
  line: ValueItem[];
  deck: ValueItem[];
  current: ValueItem | null;
}

function describeItem(list: ValueList, item: ValueItem): string {
  return `${item.label}: ${list.format(item.value)}`;
}

function drawNext(round: LineRound): void {
  round.current = round.deck.pop() ?? null;
  if (!round.current) endTurns(round.turns);
}

function placeCurrent(round: LineRound, slot: number | null, now: number): void {
  const item = round.current!;
  const lower = slot === null ? undefined : round.line[slot - 1];
  const upper = slot === null ? undefined : round.line[slot];
  const correct = slot !== null && (!lower || lower.value <= item.value) && (!upper || item.value <= upper.value);
  if (correct) round.line.splice(slot, 0, item);
  const text = correct ? describeItem(round.list, item) : slot === null ? "Time's up" : 'Wrong spot';
  recordTurnResult(round.turns, correct, text, now, correct ? undefined : describeItem(round.list, item));
  if (!round.turns.over && !isTurnPaused(round.turns)) drawNext(round);
}

function createLineMode(id: ModeId, name: string, description: string, lists: ValueList[]): Mode<LineRound> {
  const listById = new Map(lists.map((l) => [l.id, l]));
  return {
    id,
    name,
    description,
    metricLabel: 'correct placements',
    topics: lists.map((l) => ({ id: l.id, title: l.title, theme: l.theme, category: l.category })),
    start(topicId, ctx) {
      const list = listById.get(topicId);
      if (!list) throw new RuleError('Unknown topic');
      const deck = drawSpacedItems(list, ctx.rng);
      const first = deck.pop()!;
      const round: LineRound = { list, turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds), line: [first], deck, current: null };
      drawNext(round);
      return round;
    },
    act(round, playerId, action, now) {
      assertActivePlayer(round.turns, playerId);
      if (action.type !== 'place') throw new RuleError('Choose a spot on the line');
      if (!Number.isInteger(action.slot) || action.slot < 0 || action.slot > round.line.length) throw new RuleError('Invalid spot');
      placeCurrent(round, action.slot, now);
    },
    timeout(round, now) {
      if (endTurnPause(round.turns, now)) {
        if (!round.turns.over) drawNext(round);
      } else if (round.current) placeCurrent(round, null, now);
    },
    deadline: (round) => round.turns.deadline,
    isFinished: (round) => round.turns.over,
    finish: (round) => endTurns(round.turns),
    addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
    metrics: (round) => round.turns.correct,
    view(round) {
      return {
        kind: 'ranking',
        turn: toTurnView(round.turns),
        question: round.list.question,
        lowLabel: round.list.lowLabel,
        highLabel: round.list.highLabel,
        line: round.line.map((item) => ({ label: item.label, display: round.list.format(item.value), flagCode: item.flagCode })),
        current: round.current
          ? round.list.hidden
            ? { label: 'Mystery song', audioId: round.current.audioId }
            : { label: round.current.label, flagCode: round.current.flagCode, audioId: round.current.audioId }
          : null,
      };
    },
  };
}

export const rankingMode = createLineMode(
  'ranking',
  'Ranking line',
  'Take turns placing items on a shared line. A wrong spot knocks you out.',
  [...STAT_LISTS, ...MEASURE_LISTS, ...WIKIDATA_MEASURE_LISTS],
);

export const timelineMode = createLineMode(
  'timeline',
  'Timeline',
  'Take turns placing events on a shared timeline. A wrong spot knocks you out.',
  [...TIMELINE_LISTS, ...WIKIDATA_TIMELINE_LISTS, ...SONG_TIMELINE_LISTS],
);
