import type { Appeal, LineItemView, PartyAnswerResult, PartyStatusView } from '../../shared/types';
import type { StartContext } from '../mode';
import { RuleError } from '../util';

export interface PartyRound<A> {
  index: number;
  stage: 'answer' | 'reveal' | 'done';
  order: string[];
  eliminated: string[];
  answers: Record<string, A>;
  /** Placements not yet locked in; they count if the time runs out. */
  drafts?: Record<string, A>;
  scores: Record<string, number>;
  deadline: number | null;
  answerMs: number;
  reveal: PartyStatusView['reveal'];
  /** True when the current reveal is the last one, so every remaining answer is shown before the host moves on. */
  closing: boolean;
  /** True when there is nothing left to ask after the current reveal. */
  exhausted?: boolean;
}

export function createPartyRound<A>(ctx: StartContext): PartyRound<A> {
  return {
    index: 0,
    stage: 'answer',
    order: [...ctx.playerIds],
    eliminated: [],
    answers: {},
    scores: Object.fromEntries(ctx.playerIds.map((id) => [id, 0])),
    deadline: ctx.now + ctx.turnSeconds * 1000,
    answerMs: ctx.turnSeconds * 1000,
    reveal: null,
    closing: false,
  };
}

export function addPartyPlayer<A>(round: PartyRound<A>, playerId: string): void {
  if (round.stage === 'done' || round.eliminated.length > 0 || round.order.includes(playerId)) return;
  round.order.push(playerId);
  round.scores[playerId] = 0;
}

function assertCanAnswer<A>(round: PartyRound<A>, playerId: string, now: number): void {
  if (round.stage !== 'answer') throw new RuleError('Wait for the next question');
  if (!round.order.includes(playerId)) throw new RuleError('You joined after this round started');
  if (round.eliminated.includes(playerId)) throw new RuleError("You're out");
  if (playerId in round.answers) throw new RuleError('You already answered');
  if (round.deadline !== null && now >= round.deadline) throw new RuleError("Time's up");
}

export function recordPartyAnswer<A>(round: PartyRound<A>, playerId: string, answer: A, now: number, reveal: () => void): void {
  assertCanAnswer(round, playerId, now);
  round.answers[playerId] = answer;
  if (round.order.every((id) => round.eliminated.includes(id) || id in round.answers)) reveal();
}

export function recordPartyDraft<A>(round: PartyRound<A>, playerId: string, answer: A, now: number): void {
  assertCanAnswer(round, playerId, now);
  (round.drafts ??= {})[playerId] = answer;
}

export function lockPartyDrafts<A>(round: PartyRound<A>): void {
  if (round.stage === 'answer') round.answers = { ...round.drafts, ...round.answers };
}

export function revealPartyAnswers<A>(
  round: PartyRound<A>,
  judge: (answer: A) => Omit<PartyAnswerResult, 'answered'>,
  answer?: LineItemView,
): void {
  if (round.stage !== 'answer') return;
  const answers: Record<string, PartyAnswerResult> = {};
  for (const id of round.order) {
    if (round.eliminated.includes(id)) continue;
    const result = id in round.answers
      ? { ...judge(round.answers[id]), answered: true }
      : { correct: false, answered: false };
    answers[id] = result;
    if (result.correct) round.scores[id]++;
    else round.eliminated.push(id);
  }
  round.reveal = { answers, answer };
  round.stage = 'reveal';
  round.deadline = null;
}

/** Everyone is out, or a single player is left after starting with several. */
export function isPartyDecided<A>(round: PartyRound<A>): boolean {
  const left = round.order.filter((id) => !round.eliminated.includes(id)).length;
  return left === 0 || (round.order.length >= 2 && left <= 1);
}

/** Call once a reveal is fully applied; marks it as the final reveal when the round cannot continue. */
export function settlePartyReveal<A>(round: PartyRound<A>, exhausted: boolean): void {
  round.exhausted = exhausted;
  if (round.stage === 'reveal') round.closing = exhausted || isPartyDecided(round);
}

function listPartyAppeals<A>(round: PartyRound<A>): Appeal[] {
  if (round.stage !== 'reveal') return [];
  return Object.entries(round.reveal?.answers ?? {})
    .filter(([, result]) => result.answered && !result.correct)
    .map(([playerId, result]) => ({ playerId, text: result.text ?? null }));
}

/** Puts a player back in with a point, and returns the answer that was accepted. */
export function acceptPartyAnswer<A>(round: PartyRound<A>, playerId: string): A {
  if (!listPartyAppeals(round).some((a) => a.playerId === playerId)) throw new RuleError('There is no answer to accept');
  round.reveal!.answers[playerId].correct = true;
  round.eliminated = round.eliminated.filter((id) => id !== playerId);
  round.scores[playerId]++;
  settlePartyReveal(round, !!round.exhausted);
  return round.answers[playerId];
}

/** The host override for modes without anything extra to fill in. */
export const partyAppeals = {
  appealable: (round: { party: PartyRound<any> }) => listPartyAppeals(round.party),
  accept: (round: { party: PartyRound<any> }, playerId: string) => {
    acceptPartyAnswer(round.party, playerId);
  },
};

export function advancePartyRound<A>(round: PartyRound<A>, now: number): void {
  if (round.stage !== 'reveal') throw new RuleError('Nothing to advance');
  if (round.closing) {
    finishPartyRound(round);
    return;
  }
  round.index++;
  round.stage = 'answer';
  round.answers = {};
  round.drafts = {};
  round.reveal = null;
  round.deadline = now + round.answerMs;
}

export function finishPartyRound<A>(round: PartyRound<A>): void {
  round.stage = 'done';
  round.deadline = null;
}

export function toPartyView<A>(round: PartyRound<A>): PartyStatusView {
  return {
    index: round.index,
    order: round.order,
    eliminated: round.eliminated,
    deadline: round.deadline,
    answered: Object.keys(round.answers),
    scores: round.scores,
    reveal: round.reveal,
    closing: round.closing,
  };
}
