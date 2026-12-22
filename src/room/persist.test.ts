import { describe, expect, it, vi } from 'vitest';
import { chooseRandomAction, listActingPlayerIds } from '../game/bots';
import { MODES } from '../game/modes';
import * as rules from '../game/rules';
import { createSeededRng } from '../game/util';
import { decodeState, encodeState, rng } from './persist';

const PLAYERS = ['a', 'b', 'c', 'd', 'e', 'f'];
const roundtrip = (state: rules.GameState) => decodeState(JSON.parse(JSON.stringify(encodeState(state))));

/** Plays one round with random moves, returning the public state after every step. */
function playRound(modeId: string, topicId: string, partyMode: boolean, restoreEveryStep: boolean): string[] {
  const random = createSeededRng(7);
  const spy = vi.spyOn(Math, 'random').mockImplementation(createSeededRng(11));
  try {
    let state = rules.createGame();
    state.settings.debug = true;
    for (const id of PLAYERS) rules.addPlayer(state, { id, name: id, avatar: '' });
    state.settings.partyMode = partyMode;
    rules.startGame(state, rng);
    let now = 1_000_000;
    const snapshots: string[] = [];
    const step = (action: () => void) => {
      try {
        action();
      } catch (error) {
        if (!(error instanceof rules.RuleError)) throw error;
        snapshots.push(error.message);
      }
      if (restoreEveryStep) state = roundtrip(state);
      snapshots.push(JSON.stringify(rules.toPublicState(state, now)));
    };
    step(() => rules.playTopic(state, modeId, topicId, rng, now));
    step(() => rules.skipIntro(state, now));
    for (let i = 0; i < 60 && state.phase === 'round'; i++) {
      now += 1500;
      const view = state.round!.mode.view(state.round!.data);
      const actors = listActingPlayerIds(view, PLAYERS);
      const action = actors.length ? chooseRandomAction(view, random) : null;
      if (action && i % 9 !== 8) step(() => rules.act(state, actors[Math.floor(random() * actors.length)], action, now));
      else if (rules.findRoundDeadline(state) !== null) step(() => rules.handleDeadline(state, (now = rules.findRoundDeadline(state)!)));
      else step(() => rules.advanceRound(state, now));
    }
    step(() => rules.endRound(state));
    step(() => rules.continueGame(state, rng));
    return snapshots;
  } finally {
    spy.mockRestore();
  }
}

describe('saved games', () => {
  it.each(MODES.map((mode) => [mode.id, mode] as const))('restores %s rounds exactly, for every topic', (_id, mode) => {
    for (const [index, topic] of mode.topics.entries()) {
      // Every seventh topic is also played in Party Mode.
      for (const partyMode of index % 7 === 0 ? [false, true] : [false]) {
        expect(playRound(mode.id, topic.id, partyMode, true), `${mode.id}/${topic.id} party=${partyMode}`)
          .toEqual(playRound(mode.id, topic.id, partyMode, false));
      }
    }
  }, 120_000);
});
