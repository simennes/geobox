import type { ModeId, RankingView } from '../../shared/types';
import { translateGameText, type GameLanguage } from '../../shared/i18n';
import { MEASURE_LISTS, TIMELINE_LISTS, type ValueItem, type ValueList } from '../content/lists';
import { NORWAY_MEASURE_LISTS } from '../content/norwayStats';
import { SONG_TIMELINE_LISTS } from '../content/songs';
import { WIKIDATA_MEASURE_LISTS, WIKIDATA_TIMELINE_LISTS } from '../content/wikidata';
import { STAT_LISTS } from '../content/statLists';
import type { Mode } from '../mode';
import { RuleError, shuffle, type Rng } from '../util';
import { addPartyPlayer, advancePartyRound, createPartyRound, finishPartyRound, lockPartyDrafts, recordPartyAnswer, recordPartyDraft, revealPartyAnswers, settlePartyReveal, toPartyView, type PartyRound } from './party';
import { withoutNorwegian } from '../international';
import { COUNTRY_BY_CODE } from '../content/countries';
import { getCountryLevel, withinDifficulty } from '../difficulty';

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
  language: GameLanguage;
  /** Sorted from low to high. */
  line: ValueItem[];
  deck: ValueItem[];
  current: ValueItem | null;
  /** The item placed by the latest reveal, highlighted on the line. */
  revealed: ValueItem | null;
  party: PartyRound<number>;
}

function lineView(round: LineRound): Omit<RankingView, 'kind' | 'turn'> {
  const revealing = round.party.stage !== 'answer';
  return {
    question: round.list.question,
    lowLabel: round.list.lowLabel,
    highLabel: round.list.highLabel,
    line: round.line.map((item) => ({
      label: item.label,
      display: round.list.format(item.value),
      flagCode: item.flagCode,
      revealed: revealing && item === round.revealed ? true : undefined,
    })),
    current: round.current && !revealing
      ? round.list.hidden
        ? { label: translateGameText('Mystery song', round.language), audioId: round.current.audioId }
        : { label: round.current.label, flagCode: round.current.flagCode, audioId: round.current.audioId }
      : null,
  };
}

function isCorrectSlot(line: ValueItem[], item: ValueItem, slot: number): boolean {
  const lower = line[slot - 1];
  const upper = line[slot];
  return (!lower || lower.value <= item.value) && (!upper || item.value <= upper.value);
}

/** Judges everyone's spot, then always puts the item where it belongs so the answer is visible. */
function revealLineAnswers(round: LineRound): void {
  if (round.party.stage !== 'answer' || !round.current) return;
  const item = round.current;
  revealPartyAnswers(round.party, (slot) => ({ correct: isCorrectSlot(round.line, item, slot) }), {
    label: item.label,
    display: round.list.format(item.value),
    flagCode: item.flagCode,
  });
  const slot = round.line.findIndex((other) => other.value >= item.value);
  round.line.splice(slot < 0 ? round.line.length : slot, 0, item);
  round.revealed = item;
  round.current = null;
  settlePartyReveal(round.party, round.deck.length === 0);
}

const MIN_ITEM_POOL = 20;

/** Items that are countries are as hard as the country; others carry their own level, if any. */
const getItemLevel = (item: ValueItem) =>
  item.level ?? (item.flagCode && COUNTRY_BY_CODE.get(item.flagCode)?.name === item.label ? getCountryLevel(item.flagCode) : undefined);

function createLineMode(id: ModeId, name: string, description: string, lists: ValueList[]): Mode<LineRound> {
  const listById = new Map(lists.map((l) => [l.id, l]));
  return {
    id,
    name,
    description,
    metricLabel: 'correct placements',
    topics: lists.map((l) => ({ id: l.id, title: l.title, theme: l.theme, category: l.category })),
    persistent: Object.fromEntries(listById),
    start(topicId, ctx) {
      const list = listById.get(topicId);
      if (!list) throw new RuleError('Unknown topic');
      const items = withinDifficulty(withoutNorwegian(list.items, (item) => item.label, ctx.international, 12), getItemLevel, ctx.difficulty, MIN_ITEM_POOL);
      const deck = drawSpacedItems({ ...list, items }, ctx.rng);
      const first = deck.pop();
      const current = deck.pop();
      if (!first || !current) throw new RuleError('Not enough items for this round');
      return { list, language: ctx.language ?? 'en', line: [first], deck, current, revealed: null, party: createPartyRound(ctx) };
    },
    act(round, playerId, action, now) {
      if (action.type !== 'place') throw new RuleError('Choose a spot on the line');
      if (!Number.isInteger(action.slot) || action.slot < 0 || action.slot > round.line.length) throw new RuleError('Invalid spot');
      if (action.draft) recordPartyDraft(round.party, playerId, action.slot, now);
      else recordPartyAnswer(round.party, playerId, action.slot, now, () => revealLineAnswers(round));
    },
    timeout(round) {
      lockPartyDrafts(round.party);
      revealLineAnswers(round);
    },
    deadline: (round) => round.party.deadline,
    advance(round, now) {
      advancePartyRound(round.party, now);
      if (round.party.stage === 'answer') round.current = round.deck.pop() ?? null;
    },
    isFinished: (round) => round.party.stage === 'done',
    finish: (round) => finishPartyRound(round.party),
    addPlayer: (round, playerId) => addPartyPlayer(round.party, playerId),
    metrics: (round) => round.party.scores,
    view(round) {
      return { kind: 'partyRanking', ...toPartyView(round.party), ...lineView(round) };
    },
  };
}

export const rankingMode = createLineMode(
  'ranking',
  'Ranking line',
  'Everyone places the same item on a shared line at once. A wrong spot knocks you out.',
  [...STAT_LISTS, ...MEASURE_LISTS, ...NORWAY_MEASURE_LISTS, ...WIKIDATA_MEASURE_LISTS],
);

export const timelineMode = createLineMode(
  'timeline',
  'Timeline',
  'Everyone places the same event on a shared timeline at once. A wrong spot knocks you out.',
  [...TIMELINE_LISTS, ...WIKIDATA_TIMELINE_LISTS, ...SONG_TIMELINE_LISTS],
);
