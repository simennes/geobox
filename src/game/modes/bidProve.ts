import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, getActivePlayer, listTurnAppeals, noteRejectedAnswer, noteTurnEvent, toTurnView, type Turns } from '../turns';
import { RuleError } from '../util';
import { checkListAnswer, LETTER_TOPICS, LIST_TOPICS, resolveAcceptedAnswer, type AnswerList } from './listRace';

const TOPICS = [...LIST_TOPICS, ...LETTER_TOPICS];
const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));
const MAX_PROVE_SECONDS = 60;

/** Bigger lists take longer to think through, so they get more time. */
const measureProveSeconds = (answerCount: number) => Math.min(MAX_PROVE_SECONDS, 20 + answerCount);

interface BidRound extends AnswerList {
  question: string;
  suggestions: string[] | null;
  flagCodes: boolean;
  stage: 'bidding' | 'proving';
  /** Time the bidder gets for all answers together. */
  proveSeconds: number;
  /** Bidding turns while bidding; a one-player turn for the bidder while proving. */
  turns: Turns;
  playerIds: string[];
  bids: Record<string, number | 'pass'>;
  highBid: { playerId: string; amount: number } | null;
  found: { id: string; label: string }[];
  lastMiss: string | null;
  outcome: 'made' | 'failed' | null;
}

function moveToNextBidder(round: BidRound, now: number): void {
  const { turns } = round;
  const stillIn = turns.order.filter((id) => !turns.eliminated.includes(id));
  if (round.highBid && (stillIn.length <= 1 || round.highBid.amount >= round.answers.length)) {
    startProving(round, now);
    return;
  }
  for (let step = 1; step <= turns.order.length; step++) {
    const index = (turns.index + step) % turns.order.length;
    if (!turns.eliminated.includes(turns.order[index])) {
      turns.index = index;
      break;
    }
  }
  turns.deadline = now + turns.turnMs;
}

function startProving(round: BidRound, now: number): void {
  const bidder = round.highBid!.playerId;
  const proving = createTurns([bidder], now, round.proveSeconds);
  proving.lastEvent = round.turns.lastEvent;
  round.turns = proving;
  round.stage = 'proving';
}

function placeBid(round: BidRound, playerId: string, amount: number, now: number): void {
  const min = (round.highBid?.amount ?? 0) + 1;
  if (amount < min) throw new RuleError(`Bid at least ${min}`);
  if (amount > round.answers.length) throw new RuleError(`There are only ${round.answers.length} answers`);
  round.bids[playerId] = amount;
  round.highBid = { playerId, amount };
  noteTurnEvent(round.turns, playerId, true, `Bids ${amount}`);
  moveToNextBidder(round, now);
}

function passBid(round: BidRound, playerId: string, now: number): void {
  if (!round.highBid) throw new RuleError('The first player must bid');
  round.bids[playerId] = 'pass';
  round.turns.eliminated.push(playerId);
  noteTurnEvent(round.turns, playerId, false, 'Passes');
  moveToNextBidder(round, now);
}

function endProving(round: BidRound, made: boolean): void {
  round.outcome = made ? 'made' : 'failed';
  const { turns } = round;
  turns.paused = true;
  turns.closing = true;
  turns.deadline = null;
}

function submitProof(round: BidRound, playerId: string, text: string): void {
  const result = checkListAnswer(round, text);
  if ('rejection' in result) {
    noteRejectedAnswer(round.turns, playerId, result.rejection);
    if (!result.repeated) round.turns.rejected = { playerId, text };
    return;
  }
  const { id, names } = result.answer;
  countProof(round, playerId, id, names[0]);
}

function countProof(round: BidRound, playerId: string, id: string, label: string): void {
  round.turns.rejected = undefined;
  round.found.push({ id, label });
  noteTurnEvent(round.turns, playerId, true, label);
  round.turns.correct[playerId] = round.found.length;
  if (round.found.length >= round.highBid!.amount) endProving(round, true);
}

/** Time the bidder gets back when an accepted answer arrives after the clock ran out. */
const APPEAL_SECONDS = 15;

function acceptProof(round: BidRound, playerId: string, now: number): void {
  const rejected = listTurnAppeals(round.turns).find((a) => a.playerId === playerId);
  if (!rejected) throw new RuleError('There is no answer to accept');
  const { id, label } = resolveAcceptedAnswer(round, rejected.text);
  if (round.turns.paused) {
    round.outcome = null;
    round.lastMiss = null;
    round.turns.paused = false;
    round.turns.closing = false;
    round.turns.deadline = now + APPEAL_SECONDS * 1000;
  }
  countProof(round, playerId, id, label);
}

function runOutOfTime(round: BidRound, playerId: string): void {
  round.lastMiss = "Time's up";
  noteTurnEvent(round.turns, playerId, false, round.lastMiss);
  endProving(round, false);
}

export const bidProveMode: Mode<BidRound> = {
  id: 'bidProve',
  name: 'Bid and prove',
  description: 'Bid how many you can name within the time limit. The highest bidder must deliver, or everyone else scores.',
  metricLabel: 'points',
  topics: TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  // Only the highest bidder gets to answer, so it leaves too many players waiting in Party Mode.
  partyEligible: () => false,
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const language = ctx.language ?? 'en';
    const built = topic.build(ctx.rng, language);
    return {
      question: built.question,
      answers: built.answers,
      universe: built.universe,
      missReason: built.missReason,
      language,
      suggestions: built.suggestions,
      flagCodes: built.flagCodes ?? false,
      stage: 'bidding',
      proveSeconds: measureProveSeconds(built.answers.length),
      turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds),
      playerIds: ctx.playerIds,
      bids: {},
      highBid: null,
      found: [],
      lastMiss: null,
      outcome: null,
    };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (round.stage === 'bidding') {
      if (action.type === 'bid') placeBid(round, playerId, action.amount, now);
      else if (action.type === 'pass') passBid(round, playerId, now);
      else throw new RuleError('Bid or pass');
      return;
    }
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type an answer');
    const text = action.text.trim().slice(0, 100);
    if (!text) throw new RuleError('Type an answer');
    submitProof(round, playerId, text);
  },
  timeout(round, now) {
    if (endTurnPause(round.turns, now)) return;
    const playerId = getActivePlayer(round.turns);
    if (!playerId) return;
    if (round.stage === 'proving') runOutOfTime(round, playerId);
    else if (round.highBid) passBid(round, playerId, now);
    else placeBid(round, playerId, 1, now);
  },
  appealable: (round) => listTurnAppeals(round.turns),
  accept: acceptProof,
  deadline: (round) => round.turns.deadline,
  isFinished: (round) => round.turns.over,
  finish: (round) => endTurns(round.turns),
  addPlayer(round, playerId) {
    if (round.stage !== 'bidding' || round.playerIds.includes(playerId)) return;
    addTurnPlayer(round.turns, playerId);
    if (round.turns.order.includes(playerId)) round.playerIds = [...round.playerIds, playerId];
  },
  metrics(round) {
    const bidder = round.highBid?.playerId;
    return Object.fromEntries(
      round.playerIds.map((id) => {
        if (round.outcome === 'made') return [id, id === bidder ? round.highBid!.amount : 0];
        if (round.outcome === 'failed') return [id, id === bidder ? 0 : 1];
        return [id, 0];
      }),
    );
  },
  view(round) {
    return {
      kind: 'bid',
      stage: round.stage,
      turn: toTurnView(round.turns),
      question: round.question,
      total: round.answers.length,
      proveSeconds: round.proveSeconds,
      bids: round.bids,
      highBid: round.highBid,
      given: round.found.map((f) => ({ label: f.label, flagCode: round.flagCodes ? f.id : undefined })),
      lastMiss: round.lastMiss,
      outcome: round.outcome,
      suggestions: round.suggestions,
    };
  },
  missed: (round) => (round.stage === 'proving' ? round.answers.filter((a) => !round.found.some((f) => f.id === a.id)).map((a) => a.names[0]) : []),
};
