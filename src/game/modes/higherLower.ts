import { MEASURE_LISTS, type ValueItem, type ValueList } from '../content/lists';
import { STAT_LISTS } from '../content/statLists';
import { WIKIDATA_MEASURE_LISTS } from '../content/wikidata';
import type { Mode } from '../mode';
import { RuleError } from '../util';
import { drawSpacedItems } from './line';
import { addPartyPlayer, advancePartyRound, createPartyRound, finishPartyRound, recordPartyAnswer, revealPartyAnswers, settlePartyReveal, toPartyView, type PartyRound } from './party';

// Higher or lower is unclear for directions, so the north-south and west-east lists stay ranking-only.
const LISTS = [...STAT_LISTS.filter((l) => l.id !== 'capitalLongitude'), ...MEASURE_LISTS.filter((l) => l.id !== 'latitude'), ...WIKIDATA_MEASURE_LISTS];
const LIST_BY_ID = new Map(LISTS.map((l) => [l.id, l]));

interface HigherLowerRound {
  list: ValueList;
  current: ValueItem;
  next: ValueItem | null;
  deck: ValueItem[];
  history: ValueItem[];
  party: PartyRound<boolean>;
}

function revealHigherLowerAnswers(round: HigherLowerRound): void {
  const { current, next, list } = round;
  if (!next || round.party.stage !== 'answer') return;
  revealPartyAnswers(round.party, (higher) => ({
    correct: higher ? next.value >= current.value : next.value <= current.value,
  }), { label: next.label, display: list.format(next.value), flagCode: next.flagCode });
  settlePartyReveal(round.party, round.deck.length === 0);
}

export const higherLowerMode: Mode<HigherLowerRound> = {
  id: 'higherLower',
  name: 'Higher or lower',
  description: 'Everyone guesses higher or lower at once. A wrong guess knocks you out.',
  metricLabel: 'correct guesses',
  topics: LISTS.map((l) => ({ id: l.id, title: l.title, theme: l.theme, category: l.category })),
  persistent: Object.fromEntries(LIST_BY_ID),
  start(topicId, ctx) {
    const list = LIST_BY_ID.get(topicId);
    if (!list) throw new RuleError('Unknown topic');
    const deck = drawSpacedItems(list, ctx.rng);
    const current = deck.pop();
    const next = deck.pop();
    if (!current || !next) throw new RuleError('Not enough items for this round');
    return { list, current, next, deck, history: [], party: createPartyRound(ctx) };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'higher') throw new RuleError('Choose higher or lower');
    recordPartyAnswer(round.party, playerId, action.higher === true, now, () => revealHigherLowerAnswers(round));
  },
  timeout: (round) => revealHigherLowerAnswers(round),
  deadline: (round) => round.party.deadline,
  advance(round, now) {
    advancePartyRound(round.party, now);
    if (round.party.stage !== 'answer') return;
    round.history.push(round.current);
    round.current = round.next!;
    round.next = round.deck.pop() ?? null;
  },
  isFinished: (round) => round.party.stage === 'done',
  finish: (round) => finishPartyRound(round.party),
  addPlayer: (round, playerId) => addPartyPlayer(round.party, playerId),
  metrics: (round) => round.party.scores,
  view(round) {
    const { current, next, history, list } = round;
    const format = (item: ValueItem) => ({ label: item.label, display: list.format(item.value), flagCode: item.flagCode });
    return {
      kind: 'partyHigherLower',
      ...toPartyView(round.party),
      question: list.title,
      current: format(current),
      next: next ? { label: next.label, flagCode: next.flagCode, display: round.party.reveal ? list.format(next.value) : undefined } : null,
      history: history.slice(-4).map(format),
    };
  },
};
