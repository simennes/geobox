import { describe, expect, it } from 'vitest';
import { act, addPlayer, advanceRound, backToLobby, continueGame, createGame, endRound, findPicker, handleDeadline, listAwards, pickTile, playAgain, rankPlayers, removePlayer, setHostPlayer, startGame, toPublicState, type GameState } from './rules';
import { CLOSEST_TOPICS } from './content/quizzes';
import { MODE_BY_ID } from './modes';
import { createSeededRng } from './util';
import { CAPITAL_NAMES, COUNTRIES, COUNTRY_NAMES } from './content/countries';
import { CLUE_TOPICS } from './content/clues';
import { letterChallengeMode } from './modes/listRace';
import { updateSettings } from './rules';

function createStartedGame(playerCount = 3): GameState {
  const state = createGame();
  for (let i = 1; i <= playerCount; i++) addPlayer(state, { id: `p${i}`, name: `Player ${i}`, avatar: '' });
  startGame(state, createSeededRng(42));
  return state;
}

describe('lobby', () => {
  it('offers the same board modes and topics in Norwegian and English', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const boards = (['en', 'nb'] as const).map((language) => {
        const state = createGame();
        updateSettings(state, { language });
        addPlayer(state, { id: 'p1', name: 'Player 1', avatar: 'fox' });
        addPlayer(state, { id: 'p2', name: 'Player 2', avatar: 'cat' });
        startGame(state, createSeededRng(seed));
        return toPublicState(state, 0).board.map((tile) => ({ modeId: tile.modeId, topicId: tile.topicId }));
      });
      expect(boards[1]).toEqual(boards[0]);
    }
  });

  it('shares and validates the selected game language', () => {
    const state = createGame();
    expect(state.settings.language).toBe('en');
    updateSettings(state, { language: 'nb' });
    expect(toPublicState(state, 0).settings.language).toBe('nb');
    updateSettings(state, { language: 'invalid' } as unknown as Partial<typeof state.settings>);
    expect(state.settings.language).toBe('nb');
    updateSettings(state, { language: 'en' });
    expect(state.settings.language).toBe('en');
  });

  it('rejects duplicate names and needs two players', () => {
    const state = createGame();
    addPlayer(state, { id: 'a', name: 'Kari', avatar: '' });
    expect(() => addPlayer(state, { id: 'b', name: ' kari ', avatar: '' })).toThrow('taken');
    expect(() => startGame(state, Math.random)).toThrow('At least 2');
  });

  it('gives each player a distinct avatar and color', () => {
    const state = createGame();
    const first = addPlayer(state, { id: 'a', name: 'A', avatar: 'fox' });
    const second = addPlayer(state, { id: 'b', name: 'B', avatar: 'fox' });
    expect(first.avatar).toBe('fox');
    expect(second.avatar).not.toBe(first.avatar);
    expect(second.color).not.toBe(first.color);
  });
});

describe('board', () => {
  it('draws 9 tiles with at most 2 per mode', () => {
    const state = createStartedGame();
    expect(state.board).toHaveLength(9);
    const counts = new Map<string, number>();
    for (const tile of state.board) counts.set(tile.modeId, (counts.get(tile.modeId) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  });

  it('gives every mode a similar share of tiles regardless of topic count', () => {
    const tilesByMode = new Map<string, number>();
    for (let seed = 1; seed <= 300; seed++) {
      const state = createGame();
      for (let i = 1; i <= 2; i++) addPlayer(state, { id: `p${i}`, name: `P${i}`, avatar: '' });
      startGame(state, createSeededRng(seed));
      for (const tile of state.board) tilesByMode.set(tile.modeId, (tilesByMode.get(tile.modeId) ?? 0) + 1);
    }
    const counts = [...tilesByMode.values()];
    expect(Math.max(...counts) / Math.min(...counts)).toBeLessThan(1.5);
  });

  it('only lets the picker pick, but the host may pick for them', () => {
    const state = createStartedGame();
    const picker = findPicker(state)!;
    const other = state.players.find((p) => p.id !== picker.id)!;
    expect(() => pickTile(state, other.id, state.board[0].id, Math.random, 0)).toThrow('not your pick');
    pickTile(state, null, state.board[0].id, Math.random, 0);
    expect(state.phase).toBe('round');
    expect(state.board[0].used).toBe(true);
  });

  it('starts the round with the picker and skips disconnected players', () => {
    const state = createStartedGame(4);
    state.players[3].connected = false;
    const picker = findPicker(state)!;
    const tile = state.board.find((t) => t.modeId !== 'closestGuess' && t.modeId !== 'mapPin')!;
    pickTile(state, picker.id, tile.id, Math.random, 0);
    const view = toPublicState(state, 0).round!.view;
    if ('turn' in view) {
      expect(view.turn.order[0]).toBe(picker.id);
      expect(view.turn.order).not.toContain('p4');
    }
  });
});

describe('scoring', () => {
  it('splits the points of tied places, rounded down, and skips the next place', () => {
    const entries = rankPlayers({ a: 4, b: 4, c: 2, d: 1 }, [5, 3, 2, 1]);
    expect(entries.map((e) => [e.playerId, e.place, e.points])).toEqual([
      ['a', 1, 4],
      ['b', 1, 4],
      ['c', 3, 2],
      ['d', 4, 1],
    ]);
    expect(rankPlayers({ a: 5, b: 3, c: 3, d: 1 }, [5, 3, 2, 1]).map((e) => e.points)).toEqual([5, 2, 2, 1]);
  });

  it('gives 0 points beyond the list', () => {
    expect(rankPlayers({ a: 3, b: 2, c: 1 }, [5]).map((e) => e.points)).toEqual([5, 0, 0]);
    expect(rankPlayers({ a: 3, b: 3, c: 1 }, [5]).map((e) => e.points)).toEqual([2, 2, 0]);
  });

  it('gives no points for a zero result, even in first place', () => {
    expect(rankPlayers({ a: 0, b: 0 }, [5, 3]).map((e) => e.points)).toEqual([0, 0]);
  });
});

describe('public answer suggestions', () => {
  function createCountrySuggestionRound(): GameState {
    const state = createStartedGame();
    state.board[0] = { ...state.board[0], modeId: 'letterChallenge', topicId: 'countryLetter' };
    pickTile(state, null, state.board[0].id, createSeededRng(1), 0);
    return state;
  }

  it.each([
    ['capitals', CAPITAL_NAMES],
    ['people', ['Albert Einstein', 'Marie Curie']],
    ['food', CLUE_TOPICS.find((topic) => topic.id === 'food')!.suggestions],
    ['species', ['Lion', 'Tiger', 'Snow leopard']],
    ['mixed', [...COUNTRY_NAMES, 'Athens']],
    ['disabled', null],
  ])('does not publish %s suggestions', (_name, suggestions) => {
    const state = createCountrySuggestionRound();
    const originalMode = state.round!.mode;
    state.round!.mode = { ...originalMode, view: (data) => {
      const rawView = originalMode.view(data);
      if (rawView.kind !== 'typed') throw new Error('Expected a typed round');
      return { ...rawView, suggestions };
    } };
    const view = toPublicState(state, 0).round!.view;
    expect('suggestions' in view && view.suggestions).toEqual([]);
    const internalView = state.round!.mode.view(state.round!.data);
    expect('suggestions' in internalView && internalView.suggestions).toBe(suggestions);
  });

  it('publishes the full English and Norwegian country dictionary without changing the internal view', () => {
    const state = createCountrySuggestionRound();
    const originalMode = state.round!.mode;
    state.round!.mode = { ...originalMode, view: (data) => ({ ...originalMode.view(data), suggestions: COUNTRY_NAMES }) };
    const view = toPublicState(state, 0).round!.view;
    expect('suggestions' in view && view.suggestions).toEqual([...new Set(COUNTRIES.flatMap((country) => [country.name, country.nameNb]).filter(Boolean))]);
    const internalView = state.round!.mode.view(state.round!.data);
    expect('suggestions' in internalView && internalView.suggestions).toBe(COUNTRY_NAMES);
  });

  it('offers every country, not just valid answers, in country-by-letter rounds', () => {
    const state = createStartedGame();
    const data = letterChallengeMode.start('countryLetter', { playerIds: state.players.map((player) => player.id), turnSeconds: 30, rng: createSeededRng(1), now: 0 });
    const view = letterChallengeMode.view(data);
    expect('suggestions' in view && view.suggestions).toBe(COUNTRY_NAMES);
    expect(view.kind === 'typed' && view.total).toBeLessThan(COUNTRY_NAMES.length);
  });
});

describe('round flow', () => {
  it('applies the selected language when starting and scoring a letter round', () => {
    const state = createGame();
    updateSettings(state, { language: 'nb' });
    addPlayer(state, { id: 'p1', name: 'Next', avatar: 'fox' });
    addPlayer(state, { id: 'p2', name: 'Player 2', avatar: 'cat' });
    startGame(state, createSeededRng(42));
    state.board[0] = { ...state.board[0], modeId: 'letterChallenge', topicId: 'fourLetters' };
    pickTile(state, null, state.board[0].id, createSeededRng(1), 0);
    const view = toPublicState(state, 0).round!.view;
    if (view.kind !== 'typed') throw new Error('Expected a typed round');
    expect(view.question).not.toContain('four letters');
    act(state, view.turn.activePlayerId!, { type: 'answer', text: 'Kina' }, 1);
    const answeredView = toPublicState(state, 1).round!.view;
    if (answeredView.kind !== 'typed') throw new Error('Expected a typed round');
    expect(answeredView.given).toEqual([expect.objectContaining({ label: 'Kina', flagCode: 'cn' })]);
    expect(toPublicState(state, 1).players[0].name).toBe('Next');
  });

  it('ends a round from the host, scores it, and rotates the picker', () => {
    const state = createStartedGame();
    const firstPicker = findPicker(state)!.id;
    pickTile(state, null, state.board[0].id, Math.random, 0);
    endRound(state);
    expect(state.phase).toBe('results');
    expect(state.lastResult!.entries).toHaveLength(3);
    expect(state.players.every((p) => p.score === 0)).toBe(true);
    continueGame(state, Math.random);
    expect(state.phase).toBe('board');
    expect(findPicker(state)!.id).not.toBe(firstPicker);
  });

  it('eliminates the active player on timeout', () => {
    const state = createStartedGame();
    const tile = state.board.find((t) => ['nameIt', 'ranking', 'timeline', 'higherLower', 'grid', 'neighbourChain', 'listRace', 'letterChallenge', 'pickUntilWrong'].includes(t.modeId));
    if (!tile) return;
    pickTile(state, null, tile.id, Math.random, 0);
    const before = toPublicState(state, 0).round!.view;
    if (!('turn' in before)) return;
    const active = before.turn.activePlayerId!;
    expect(handleDeadline(state, 1)).toBe(false);
    expect(handleDeadline(state, before.turn.deadline!)).toBe(true);
    const after = toPublicState(state, 0).round!.view;
    if ('turn' in after) expect(after.turn.eliminated).toContain(active);
  });

  it('rejects actions from a player whose turn it is not', () => {
    const state = createStartedGame();
    const tile = state.board.find((t) => t.modeId === 'nameIt' || t.modeId === 'ranking' || t.modeId === 'timeline');
    if (!tile) return;
    pickTile(state, null, tile.id, Math.random, 0);
    const view = toPublicState(state, 0).round!.view;
    if (!('turn' in view)) return;
    const notActive = state.players.find((p) => p.id !== view.turn.activePlayerId)!;
    expect(() => act(state, notActive.id, { type: 'answer', text: 'Norway' }, 0)).toThrow('not your turn');
  });

  it('declares a winner at the target score and resets in the lobby', () => {
    const state = createStartedGame();
    state.settings.targetScore = 1;
    state.players[0].score = 1;
    pickTile(state, null, state.board[0].id, Math.random, 0);
    endRound(state);
    expect(state.winnerIds).toEqual([state.players[0].id]);
    continueGame(state, Math.random);
    expect(state.phase).toBe('gameOver');
    backToLobby(state);
    expect(state.players.every((p) => p.score === 0)).toBe(true);
  });

  it('draws a new board when every tile is used', () => {
    const state = createStartedGame();
    state.settings.targetScore = 10_000;
    const firstIds = state.board.map((t) => t.id);
    for (let i = 0; i < 9; i++) {
      const tile = state.board.find((t) => !t.used)!;
      pickTile(state, null, tile.id, Math.random, 0);
      endRound(state);
      continueGame(state, Math.random);
    }
    expect(state.board.every((t) => !t.used)).toBe(true);
    expect(state.board.map((t) => t.id)).not.toEqual(firstIds);
  });
});

describe('host', () => {
  it('makes the first player the host player and passes it on when they leave', () => {
    const state = createGame();
    addPlayer(state, { id: 'a', name: 'A', avatar: '' });
    addPlayer(state, { id: 'b', name: 'B', avatar: '' });
    expect(state.hostPlayerId).toBe('a');
    removePlayer(state, 'a');
    expect(state.hostPlayerId).toBe('b');
    expect(() => setHostPlayer(state, 'a')).toThrow('not found');
  });

  it('keeps a wrong answer on screen until the host presses Next', () => {
    const state = createStartedGame();
    Object.assign(state.board[0], { modeId: 'nameIt', topicId: MODE_BY_ID.get('nameIt')!.topics[0].id });
    pickTile(state, null, state.board[0].id, Math.random, 0);
    for (const player of state.players) act(state, player.id, { type: 'answer', text: 'zzzz not an answer' }, 0);
    const paused = toPublicState(state, 0).round!.view;
    if (paused.kind !== 'nameIt') throw new Error('Expected shared identification');
    expect(paused.reveal?.answer).toBeTruthy();
    expect(paused.reveal?.answers.p1.correct).toBe(false);
    expect(paused.deadline).toBeNull();
    expect(handleDeadline(state, 1e12)).toBe(false);
    advanceRound(state, 10);
    const resumed = toPublicState(state, 10).round!.view;
    if (resumed.kind !== 'nameIt') throw new Error('Expected shared identification');
    expect(resumed.reveal).toBeNull();
    expect(resumed.index).toBe(1);
    expect(resumed.answered).toEqual([]);
    expect(resumed.deadline).toBe(30_010);
  });
});

function playClosestRound(state: GameState, double: boolean): void {
  const topic = CLOSEST_TOPICS[0];
  Object.assign(state.board[0], { modeId: 'closestGuess', topicId: topic.id, double });
  pickTile(state, null, state.board[0].id, createSeededRng(1), 0);
  const view = toPublicState(state, 0).round!.view as { prompt: string };
  const answer = topic.questions.find((q) => q.prompt === view.prompt)!.answer;
  act(state, 'p1', { type: 'guess', value: answer }, 0);
  act(state, 'p2', { type: 'guess', value: answer * 2 + 10 }, 0);
  act(state, 'p3', { type: 'guess', value: answer * 10 + 100 }, 0);
  endRound(state);
}

describe('double tile, awards and replay', () => {
  it('marks exactly one tile per board as double', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const state = createGame();
      for (let i = 1; i <= 2; i++) addPlayer(state, { id: `p${i}`, name: `P${i}`, avatar: '' });
      startGame(state, createSeededRng(seed));
      expect(state.board.filter((t) => t.double)).toHaveLength(1);
    }
  });

  it('doubles the points of a double tile', () => {
    const normal = createStartedGame();
    playClosestRound(normal, false);
    const doubled = createStartedGame();
    playClosestRound(doubled, true);
    expect(doubled.lastResult!.double).toBe(true);
    expect(doubled.lastResult!.entries.map((e) => e.points)).toEqual(normal.lastResult!.entries.map((e) => e.points * 2));
  });

  it('hands out awards at game over and replays with the same players', () => {
    const state = createStartedGame();
    state.settings.targetScore = 1;
    playClosestRound(state, false);
    continueGame(state, Math.random);
    expect(state.phase).toBe('gameOver');
    const awards = listAwards(state);
    expect(awards.find((a) => a.title === 'Most round wins')?.playerId).toBe('p1');
    expect(awards.find((a) => a.title === 'Sharpest guess')?.playerId).toBe('p1');
    expect(toPublicState(state, 0).awards).toEqual(awards);
    playAgain(state, Math.random);
    expect(state.phase).toBe('board');
    expect(state.players.map((p) => [p.id, p.score])).toEqual([['p1', 0], ['p2', 0], ['p3', 0]]);
    expect(listAwards(state)).toEqual([]);
  });
});
