import { findClosestEntry, matchAnswer } from '../../shared/answers';
import type { PartyTop10View } from '../../shared/types';
import { TOP10_LISTS, type Top10List } from '../content/top10';
import type { Mode } from '../mode';
import { RuleError } from '../util';
import { acceptPartyAnswer, partyAppeals, addPartyPlayer, advancePartyRound, createPartyRound, finishPartyRound, recordPartyAnswer, revealPartyAnswers, settlePartyReveal, toPartyView, type PartyRound } from './party';

const LIST_BY_ID = new Map(TOP10_LISTS.map((l) => [l.id, l]));

interface PartyTop10Answer {
  text: string;
  /** Matched list index, or -1 when the answer is not on the list. */
  index: number;
}

interface PartyTop10Round {
  list: Top10List;
  party: PartyRound<PartyTop10Answer>;
  found: Set<number>;
}

function revealTop10Answers(round: PartyTop10Round): void {
  const named = new Set<number>();
  revealPartyAnswers(round.party, ({ text, index }) => {
    if (index < 0) return { correct: false, text };
    named.add(index);
    return { correct: true, text };
  });
  for (const index of named) round.found.add(index);
  settlePartyReveal(round.party, round.found.size === round.list.entries.length);
}

export const top10Mode: Mode<PartyTop10Round> = {
  id: 'top10',
  name: 'Top 10',
  topics: TOP10_LISTS.map((l) => ({ id: l.id, title: l.title, theme: l.theme, category: l.category })),
  persistent: Object.fromEntries(LIST_BY_ID),
  description: 'Everyone names an entry at once. Every correct answer is filled in; wrong answers are out.',
  metricLabel: 'correct answers',
  start(topicId, ctx) {
    const list = LIST_BY_ID.get(topicId);
    if (!list) throw new RuleError('Unknown topic');
    return { list, party: createPartyRound(ctx), found: new Set() };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type an answer');
    const text = action.text.slice(0, 100);
    const id = matchAnswer(text, round.list.universe);
    const index = round.list.entries.findIndex((e) => e.id === id);
    if (index >= 0 && round.found.has(index)) throw new RuleError(`${round.list.entries[index].names[0]} is already on the board. Try another`);
    recordPartyAnswer(round.party, playerId, { text, index }, now, () => revealTop10Answers(round));
  },
  timeout: (round) => revealTop10Answers(round),
  deadline: (round) => round.party.deadline,
  advance(round, now) {
    advancePartyRound(round.party, now);
  },
  isFinished: (round) => round.party.stage === 'done',
  finish: (round) => finishPartyRound(round.party),
  addPlayer: (round, playerId) => addPartyPlayer(round.party, playerId),
  appealable: partyAppeals.appealable,
  accept(round, playerId) {
    const { text, index } = acceptPartyAnswer(round.party, playerId);
    // A misspelling fills its slot; a recognised name that is simply not listed only scores.
    if (index < 0 && !matchAnswer(text, round.list.universe)) {
      const closest = findClosestEntry(text, round.list.entries.filter((_, i) => !round.found.has(i)));
      if (closest) round.found.add(round.list.entries.indexOf(closest as (typeof round.list.entries)[number]));
    }
    settlePartyReveal(round.party, round.found.size === round.list.entries.length);
  },
  metrics: (round) => round.party.scores,
  view(round): PartyTop10View {
    const showAll = round.party.stage === 'done' || round.party.closing;
    return {
      kind: 'partyTop10',
      ...toPartyView(round.party),
      question: round.list.question,
      slots: round.list.entries.map((entry, i) => {
        const shown = round.found.has(i) || showAll;
        return {
          rank: i + 1,
          label: shown ? entry.names[0] : null,
          display: shown ? entry.display : null,
          flagCode: shown ? entry.flagCode : undefined,
          found: round.found.has(i),
        };
      }),
      suggestions: round.list.suggestions,
    };
  },
  missed: (round) => round.list.entries.filter((_, i) => !round.found.has(i)).map((e) => e.names[0]),
};
