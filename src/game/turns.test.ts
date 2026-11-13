import { describe, expect, it } from 'vitest';
import { assertActivePlayer, createTurns, endTurnPause, getActivePlayer, recordTurnResult } from './turns';
import { RuleError } from './util';

describe('turn reveal pause', () => {
  it('pauses after a wrong answer until the host moves on, then hands the turn on', () => {
    const turns = createTurns(['a', 'b'], 0, 30);
    recordTurnResult(turns, false, 'wrong', 100, 'Paris');
    expect(turns.lastEvent?.answer).toBe('Paris');
    expect(getActivePlayer(turns)).toBeNull();
    expect(() => assertActivePlayer(turns, 'b')).toThrow(RuleError);
    expect(turns.deadline).toBeNull();
    expect(endTurnPause(turns, 5000)).toBe(true);
    expect(endTurnPause(turns, 5000)).toBe(false);
    expect(getActivePlayer(turns)).toBe('b');
    expect(turns.deadline).toBe(5000 + 30_000);
  });

  it('does not pause after a correct answer', () => {
    const turns = createTurns(['a', 'b'], 0, 30);
    recordTurnResult(turns, true, 'right', 100);
    expect(getActivePlayer(turns)).toBe('b');
  });

  it('ends the round after the closing pause when the last player is out', () => {
    const turns = createTurns(['a'], 0, 30);
    recordTurnResult(turns, false, 'wrong', 100, 'Oslo');
    expect(turns.over).toBe(false);
    expect(turns.closing).toBe(true);
    endTurnPause(turns, 200);
    expect(turns.over).toBe(true);
  });

  it('ends once the last player in is ahead of everyone who is out', () => {
    const turns = createTurns(['a', 'b'], 0, 30);
    recordTurnResult(turns, false, 'wrong', 100);
    expect(turns.closing).toBe(false);
    endTurnPause(turns, 200);
    expect(getActivePlayer(turns)).toBe('b');
    recordTurnResult(turns, true, 'right', 300);
    expect(turns.over).toBe(true);
  });

  it('closes straight away when the player knocked out was behind', () => {
    const turns = createTurns(['a', 'b'], 0, 30);
    recordTurnResult(turns, true, 'right', 100);
    recordTurnResult(turns, false, 'wrong', 200);
    expect(turns.closing).toBe(true);
    endTurnPause(turns, 300);
    expect(turns.over).toBe(true);
  });
});
