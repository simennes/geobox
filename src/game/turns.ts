import type { TurnEvent, TurnView } from '../shared/types';
import { RuleError } from './util';

/** Shared state for rounds where players answer one at a time and a wrong answer eliminates them. */
export interface Turns {
  order: string[];
  index: number;
  eliminated: string[];
  correct: Record<string, number>;
  deadline: number | null;
  turnMs: number;
  over: boolean;
  lastEvent: TurnEvent | null;
  /** True while the answer to a wrong guess is shown, until the host presses Next. */
  paused: boolean;
  /** True when the pause is the last thing before the round ends. */
  closing: boolean;
  /** The current turn's last rejected answer, which the host may still accept. */
  rejected?: { playerId: string; text: string };
}

export function createTurns(playerIds: string[], now: number, turnSeconds: number): Turns {
  const turnMs = turnSeconds * 1000;
  return {
    order: [...playerIds],
    index: 0,
    eliminated: [],
    correct: Object.fromEntries(playerIds.map((id) => [id, 0])),
    deadline: now + turnMs,
    turnMs,
    over: playerIds.length === 0,
    lastEvent: null,
    paused: false,
    closing: false,
  };
}

/** Lets a late player in at the end of the order, unless someone is already out. */
export function addTurnPlayer(turns: Turns, playerId: string): void {
  if (turns.over || turns.eliminated.length > 0 || turns.order.includes(playerId)) return;
  turns.order.push(playerId);
  turns.correct[playerId] = 0;
}

export function getActivePlayer(turns: Turns): string | null {
  return turns.over || turns.paused ? null : turns.order[turns.index];
}

export function assertActivePlayer(turns: Turns, playerId: string): void {
  if (turns.paused) throw new RuleError('Wait for the next turn');
  if (getActivePlayer(turns) !== playerId) throw new RuleError("It's not your turn");
}

export function endTurns(turns: Turns): void {
  turns.over = true;
  turns.deadline = null;
  turns.paused = false;
}

export function isTurnPaused(turns: Turns): boolean {
  return turns.paused;
}

/**
 * Scores the active player's answer and passes the turn to the next player still in.
 * A wrong answer pauses so everyone can see `answer`; the mode's timeout must call endTurnPause when the host moves on.
 */
export function recordTurnResult(turns: Turns, correct: boolean, text: string, now: number, answer?: string): void {
  const playerId = getActivePlayer(turns);
  if (!playerId) return;
  if (correct || turns.rejected?.playerId !== playerId) turns.rejected = undefined;
  if (correct) turns.correct[playerId] = (turns.correct[playerId] ?? 0) + 1;
  else turns.eliminated.push(playerId);
  turns.lastEvent = { seq: (turns.lastEvent?.seq ?? 0) + 1, playerId, correct, text, answer };
  const nextIndex = findNextIndex(turns);
  if (nextIndex !== null) turns.index = nextIndex;
  const decided = nextIndex === null || isWinnerDecided(turns);
  if (!correct) {
    turns.paused = true;
    turns.deadline = null;
    turns.closing = decided;
  } else if (decided) endTurns(turns);
  else turns.deadline = now + turns.turnMs;
}

/** True when one player is left and already has more correct answers than anyone who is out. */
function isWinnerDecided(turns: Turns): boolean {
  const stillIn = turns.order.filter((id) => !turns.eliminated.includes(id));
  if (turns.order.length < 2 || stillIn.length !== 1) return false;
  const best = turns.correct[stillIn[0]] ?? 0;
  return turns.eliminated.every((id) => (turns.correct[id] ?? 0) < best);
}

function findNextIndex(turns: Turns): number | null {
  for (let step = 1; step <= turns.order.length; step++) {
    const index = (turns.index + step) % turns.order.length;
    if (!turns.eliminated.includes(turns.order[index])) return index;
  }
  return null;
}

/** A wrong answer that keeps the player in: shows it and passes the turn without pausing. */
export function recordTurnMiss(turns: Turns, text: string, now: number): void {
  const playerId = getActivePlayer(turns);
  if (!playerId) return;
  turns.lastEvent = { seq: (turns.lastEvent?.seq ?? 0) + 1, playerId, correct: false, text, miss: true };
  turns.index = findNextIndex(turns) ?? turns.index;
  turns.deadline = now + turns.turnMs;
}

/** Ends the reveal pause. Returns true if a pause ended. */
export function endTurnPause(turns: Turns, now: number): boolean {
  if (!turns.paused) return false;
  turns.paused = false;
  if (turns.closing) endTurns(turns);
  else turns.deadline = now + turns.turnMs;
  return true;
}

/** Shows an event on screen without passing the turn. */
export function noteTurnEvent(turns: Turns, playerId: string, correct: boolean, text: string): void {
  turns.lastEvent = { seq: (turns.lastEvent?.seq ?? 0) + 1, playerId, correct, text };
}

/** Tells everyone why an answer can't be right; the player keeps the turn and the clock keeps running. */
export function noteRejectedAnswer(turns: Turns, playerId: string, text: string): void {
  noteTurnEvent(turns, playerId, false, text);
  turns.lastEvent!.retry = true;
}

/** The rejected answer is open to appeal during that turn, and while the pause after it times out is shown. */
export function listTurnAppeals(turns: Turns): { playerId: string; text: string }[] {
  const { rejected } = turns;
  if (!rejected || turns.over) return [];
  const current = turns.paused ? turns.lastEvent?.playerId : turns.order[turns.index];
  return current === rejected.playerId ? [rejected] : [];
}

/** Counts the rejected answer as right, putting the player back in if their time had run out. */
export function acceptTurnAnswer(turns: Turns, playerId: string, label: string, now: number): void {
  if (!listTurnAppeals(turns).some((a) => a.playerId === playerId)) throw new RuleError('There is no answer to accept');
  if (!turns.paused) {
    recordTurnResult(turns, true, label, now);
    return;
  }
  turns.rejected = undefined;
  turns.eliminated = turns.eliminated.filter((id) => id !== playerId);
  turns.correct[playerId] = (turns.correct[playerId] ?? 0) + 1;
  turns.lastEvent = { seq: (turns.lastEvent?.seq ?? 0) + 1, playerId, correct: true, text: label };
  turns.paused = false;
  turns.closing = false;
  turns.deadline = now + turns.turnMs;
}

export function toTurnView(turns: Turns): TurnView {
  return {
    activePlayerId: getActivePlayer(turns),
    nextPlayerId: turns.over ? null : turns.closing ? null : turns.order[turns.index],
    paused: turns.paused,
    closing: turns.closing && turns.paused,
    order: turns.order,
    eliminated: turns.eliminated,
    correct: turns.correct,
    deadline: turns.deadline,
    lastEvent: turns.lastEvent,
  };
}
