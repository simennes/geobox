import { describe, expect, it } from 'vitest';
import { act, addPlayer, addPlayerToRound, advanceRound, backToLobby, continueGame, createGame, drawBoard, endRound, findPicker, findRoundDeadline, handleDeadline, listAwards, pickTile, playAgain, playTopic, rankPlayers, removePlayer, setHostPlayer, skipIntro, startGame, updateCharacter, toPublicState, type GameState } from './rules';
import { CLOSEST_TOPICS } from './content/quizzes';
import { MODE_BY_ID } from './modes';
import { createSeededRng } from './util';
import { CAPITAL_NAMES, COUNTRIES, COUNTRY_NAMES } from './content/countries';
import { CLUE_TOPICS } from './content/clues';
import { letterChallengeMode } from './modes/listRace';
import { mapPinMode } from './modes/map';
import { newBoardByPicker, updateSettings, useDouble } from './rules';
import type { ModeId } from '../shared/types';
import { isTopicWithinDifficulty } from './difficulty';
import { NORWEGIAN_TOPIC_KEYS, withoutNorwegian } from './international';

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

  it('allows shared animals but gives each player a distinct color', () => {
    const state = createGame();
    const first = addPlayer(state, { id: 'a', name: 'A', avatar: 'fox', color: '#5b8cff', look: { hat: 'crown', eyes: 'monocle', extra: 'scarf', background: 'waves' } });
    const second = addPlayer(state, { id: 'b', name: 'B', avatar: 'fox', color: '#5b8cff', look: { hat: 'bucket', eyes: 42 } });
    expect(first).toMatchObject({ avatar: 'fox', color: '#5b8cff', look: { hat: 'crown', eyes: 'monocle', extra: 'scarf', background: 'waves' } });
    expect(second.avatar).toBe('fox');
    expect(second.color).not.toBe(first.color);
    expect(second.look).toEqual({ hat: 'none', eyes: 'none', extra: 'none', background: 'none' });
  });

  it('lets a player change character in the lobby, but not take a used colour', () => {
    const state = createGame();
    addPlayer(state, { id: 'a', name: 'A', avatar: 'fox', color: '#5b8cff' });
    const player = addPlayer(state, { id: 'b', name: 'B', avatar: 'cat', color: '#e8434f' });
    updateCharacter(state, 'b', { avatar: 'moose', color: '#5b8cff', look: { hat: 'santa' } });
    expect(player).toMatchObject({ avatar: 'moose', color: '#e8434f', look: { hat: 'santa', eyes: 'none' } });
    updateCharacter(state, 'b', { avatar: 'moose', color: '#4fcf7f', look: {} });
    expect(player.color).toBe('#4fcf7f');
    startGame(state, Math.random);
    expect(() => updateCharacter(state, 'b', { avatar: 'dog', look: {} })).toThrow('in the lobby');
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

  it("does not favour a mode's only topic in a category", () => {
    const tilesByTopic = new Map<string, number>();
    for (let seed = 1; seed <= 1500; seed++) {
      const state = createGame();
      for (let i = 1; i <= 2; i++) addPlayer(state, { id: `p${i}`, name: `P${i}`, avatar: '' });
      startGame(state, createSeededRng(seed));
      for (const tile of state.board.filter((t) => t.modeId === 'minefield')) tilesByTopic.set(tile.topicId, (tilesByTopic.get(tile.topicId) ?? 0) + 1);
    }
    const total = [...tilesByTopic.values()].reduce((sum, n) => sum + n, 0);
    const fairShare = total / MODE_BY_ID.get('minefield')!.topics.length;
    expect(tilesByTopic.get('worldCup-world')! / fairShare).toBeLessThan(3);
  });

  it('only lets the picker pick, but the host may pick for them', () => {
    const state = createStartedGame();
    const picker = findPicker(state)!;
    const other = state.players.find((p) => p.id !== picker.id)!;
    expect(() => pickTile(state, other.id, state.board[0].id, Math.random, 0)).toThrow('not your pick');
    pickTile(state, null, state.board[0].id, Math.random, 0);
    expect(state.phase).toBe('intro');
    expect(state.board[0].used).toBe(true);
  });

  it('starts the round with the picker and skips disconnected players', () => {
    const state = createStartedGame(4);
    state.players[3].connected = false;
    const picker = findPicker(state)!;
    const tile = state.board.find((t) => t.modeId !== 'closestGuess' && t.modeId !== 'mapPin')!;
    pickTile(state, picker.id, tile.id, Math.random, 0);
    skipIntro(state, 0);
    const view = toPublicState(state, 0).round!.view;
    if ('turn' in view) {
      expect(view.turn.order[0]).toBe(picker.id);
      expect(view.turn.order).not.toContain('p4');
    }
  });
});

describe('round introduction', () => {
  it('waits indefinitely for the host without consuming the round timer or 2x window', () => {
    const state = createStartedGame();
    Object.assign(state.board[0], { modeId: 'ranking', topicId: MODE_BY_ID.get('ranking')!.topics[0].id });
    pickTile(state, null, state.board[0].id, createSeededRng(1), 1_000);
    const intro = toPublicState(state, 1_000);
    expect(intro.phase).toBe('intro');
    expect(intro.intro).toMatchObject({ number: 1, modeId: 'ranking' });
    expect(intro.round).toBeNull();
    expect(findRoundDeadline(state)).toBeNull();
    expect(() => act(state, 'p1', { type: 'place', slot: 0 }, 2_000)).toThrow('No round is running');
    expect(() => useDouble(state, 'p1', 2_000)).toThrow('No round is running');
    for (const now of [13_000, 61_000, 3_601_000]) {
      expect(handleDeadline(state, now)).toBe(false);
      expect(toPublicState(state, now).phase).toBe('intro');
      expect(findRoundDeadline(state)).toBeNull();
    }

    const startedAt = 3_602_000;
    skipIntro(state, startedAt);
    const started = toPublicState(state, startedAt);
    expect(started.phase).toBe('round');
    expect(started.intro).toBeNull();
    expect(started.round?.doubleOpenUntil).toBe(startedAt + 10_000);
    expect(findRoundDeadline(state)).toBe(startedAt + started.round!.turnSeconds * 1_000);
  });

  it.each(['tile', 'debug'])('starts a %s selection immediately when tutorials are disabled', (selection) => {
    const state = createStartedGame();
    updateSettings(state, { showTutorials: false, debug: true });
    const topicId = MODE_BY_ID.get('ranking')!.topics[0].id;
    Object.assign(state.board[0], { modeId: 'ranking', topicId });
    if (selection === 'tile') pickTile(state, null, state.board[0].id, createSeededRng(1), 1_000);
    else playTopic(state, 'ranking', topicId, createSeededRng(1), 1_000);
    const started = toPublicState(state, 1_000);
    expect(started.phase).toBe('round');
    expect(started.intro).toBeNull();
    expect(started.round?.doubleOpenUntil).toBe(11_000);
    expect(findRoundDeadline(state)).toBe(1_000 + started.round!.turnSeconds * 1_000);
    expect(state.roundCount).toBe(1);
    expect(state.usedTopicKeys).toContain(`ranking/${topicId}`);

    endRound(state);
    continueGame(state, createSeededRng(2));
    pickTile(state, null, state.board.find((tile) => !tile.used)!.id, createSeededRng(3), 2_000);
    expect(state.phase).toBe('round');
    expect(state.intro).toBeNull();

    backToLobby(state);
    updateSettings(state, { showTutorials: true });
    startGame(state, createSeededRng(4));
    pickTile(state, null, state.board[0].id, createSeededRng(5), 3_000);
    expect(state.phase).toBe('intro');
  });

  it.each([
    ['listRace', 'usStates'],
    ['grid', 'general'],
    ['nameIt', 'flags'],
  ] as [ModeId, string][])('starts the %s clock and 2x window when the host skips', (modeId, topicId) => {
    const state = createStartedGame();
    Object.assign(state.board[0], { modeId, topicId });
    pickTile(state, null, state.board[0].id, createSeededRng(1), 1_000);
    skipIntro(state, 3_000);
    const round = toPublicState(state, 3_000).round!;
    expect(findRoundDeadline(state)).toBe(3_000 + round.turnSeconds * 1_000);
    expect(round.doubleOpenUntil).toBe(13_000);
    useDouble(state, 'p1', 13_000);
    expect(toPublicState(state, 13_000).round?.doubledPlayerIds).toEqual(['p1']);
    expect(() => skipIntro(state, 3_001)).toThrow('No round introduction');
  });

  it('includes a player who reconnects during the intro and cancels the intro when returning to the lobby', () => {
    const state = createStartedGame();
    state.players[2].connected = false;
    Object.assign(state.board[0], { modeId: 'ranking', topicId: MODE_BY_ID.get('ranking')!.topics[0].id });
    pickTile(state, null, state.board[0].id, createSeededRng(1), 0);
    state.players[2].connected = true;
    addPlayerToRound(state, 'p3');
    addPlayerToRound(state, 'p3');
    skipIntro(state, 1_000);
    const view = toPublicState(state, 1_000).round!.view;
    if (view.kind !== 'partyRanking') throw new Error('Expected ranking round');
    expect(view.order).toHaveLength(3);
    expect(view.order).toContain('p3');

    endRound(state);
    continueGame(state, createSeededRng(2));
    pickTile(state, null, state.board.find((tile) => !tile.used)!.id, createSeededRng(3), 2_000);
    backToLobby(state);
    expect(state.intro).toBeNull();
    expect(findRoundDeadline(state)).toBeNull();
    expect(handleDeadline(state, 62_000)).toBe(false);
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
    skipIntro(state, 0);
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
  it('publishes Norwegian map-pin questions and reveal labels', () => {
    const state = createStartedGame(2);
    updateSettings(state, { language: 'nb' });
    state.board[0] = { ...state.board[0], modeId: 'mapPin', topicId: 'landmarks' };
    pickTile(state, null, state.board[0].id, createSeededRng(1), 0);
    skipIntro(state, 0);
    const data = mapPinMode.start('landmarks', { playerIds: state.players.map((p) => p.id), rng: createSeededRng(1), now: 0, turnSeconds: 30 });
    data.questions = [data.topic.places().find((place) => place.label === 'Stonehenge')!];
    state.round!.data = data;
    const view = toPublicState(state, 0).round!.view;
    if (view.kind !== 'mapPin') throw new Error('Expected map pin round');
    expect(view.question).toBe('Hvor ligger Stonehenge?');
    act(state, 'p1', { type: 'pin', lat: 51.179, lng: -1.826 }, 1);
    act(state, 'p2', { type: 'pin', lat: 51.179, lng: -1.826 }, 2);
    const revealed = toPublicState(state, 2).round!.view;
    if (revealed.kind !== 'mapPin' || !revealed.reveal) throw new Error('Expected map pin reveal');
    expect(revealed.reveal.label).toBe('Stonehenge');
  });

  it('explains impossible list answers in Norwegian and lets the player try again until time runs out', () => {
    const state = createStartedGame(2);
    updateSettings(state, { language: 'nb' });
    state.board[0] = { ...state.board[0], modeId: 'letterChallenge', topicId: 'fourLetters' };
    pickTile(state, null, state.board[0].id, createSeededRng(1), 0);
    skipIntro(state, 0);
    const view = toPublicState(state, 0).round!.view;
    if (view.kind !== 'typed') throw new Error('Expected list round');
    const playerId = view.turn.activePlayerId!;
    const answer = (text: string) => {
      act(state, playerId, { type: 'answer', text }, 1);
      const next = toPublicState(state, 1).round!.view;
      if (next.kind !== 'typed') throw new Error('Expected list round');
      return next.turn;
    };
    expect(answer('Next').lastEvent).toMatchObject({ retry: true, text: '"Next" ble ikke gjenkjent. Sjekk stavemåten' });
    expect(answer('Tyskland').lastEvent).toMatchObject({ retry: true, text: 'Tyskland har 8 bokstaver, ikke 4' });
    expect(answer('Norge')).toMatchObject({ activePlayerId: playerId, eliminated: [], deadline: view.turn.deadline });
    expect(answer('Cuba').lastEvent).toMatchObject({ correct: true });
  });

  it('applies the selected language when starting and scoring a letter round', () => {
    const state = createGame();
    updateSettings(state, { language: 'nb' });
    addPlayer(state, { id: 'p1', name: 'Next', avatar: 'fox' });
    addPlayer(state, { id: 'p2', name: 'Player 2', avatar: 'cat' });
    startGame(state, createSeededRng(42));
    state.board[0] = { ...state.board[0], modeId: 'letterChallenge', topicId: 'fourLetters' };
    pickTile(state, null, state.board[0].id, createSeededRng(1), 0);
    skipIntro(state, 0);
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
    skipIntro(state, 0);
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
    const tile = state.board.find((t) => ['nameIt', 'ranking', 'timeline', 'grid', 'listRace', 'letterChallenge', 'pickUntilWrong'].includes(t.modeId));
    if (!tile) return;
    pickTile(state, null, tile.id, Math.random, 0);
    skipIntro(state, 0);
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
    skipIntro(state, 0);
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
    skipIntro(state, 0);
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
      skipIntro(state, 0);
      endRound(state);
      continueGame(state, Math.random);
    }
    expect(state.board.every((t) => !t.used)).toBe(true);
    expect(state.board.map((t) => t.id)).not.toEqual(firstIds);
  });
});

describe('host', () => {
  it('has no host player unless one is chosen, and none again when they leave', () => {
    const state = createGame();
    addPlayer(state, { id: 'a', name: 'A', avatar: '' });
    addPlayer(state, { id: 'b', name: 'B', avatar: '' });
    expect(state.hostPlayerId).toBeNull();
    setHostPlayer(state, 'a');
    removePlayer(state, 'a');
    expect(state.hostPlayerId).toBeNull();
    expect(() => setHostPlayer(state, 'a')).toThrow('not found');
  });

  it('keeps a wrong answer on screen until the host presses Next', () => {
    const state = createStartedGame();
    Object.assign(state.board[0], { modeId: 'nameIt', topicId: MODE_BY_ID.get('nameIt')!.topics[0].id });
    pickTile(state, null, state.board[0].id, Math.random, 0);
    skipIntro(state, 0);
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
  Object.assign(state.board[0], { modeId: 'closestGuess', topicId: topic.id });
  pickTile(state, null, state.board[0].id, createSeededRng(1), 0);
  skipIntro(state, 0);
  if (double) useDouble(state, 'p1', 0);
  const view = toPublicState(state, 0).round!.view as { prompt: string };
  const answer = topic.questions.find((q) => q.prompt === view.prompt)!.answer;
  act(state, 'p1', { type: 'guess', value: answer }, 0);
  act(state, 'p2', { type: 'guess', value: answer * 2 + 10 }, 0);
  act(state, 'p3', { type: 'guess', value: answer * 10 + 100 }, 0);
  endRound(state);
}

describe('2x token, mode toggles, awards and replay', () => {
  it('doubles only the points of the player who used their token, once per game, early in the round', () => {
    const normal = createStartedGame();
    playClosestRound(normal, false);
    const doubled = createStartedGame();
    playClosestRound(doubled, true);
    const points = (state: GameState) => Object.fromEntries(state.lastResult!.entries.map((e) => [e.playerId, e.points]));
    expect(points(doubled)).toEqual({ ...points(normal), p1: points(normal).p1 * 2 });
    expect(doubled.lastResult!.entries.find((e) => e.playerId === 'p1')?.doubled).toBe(true);
    expect(doubled.lastResult!.entries.find((e) => e.playerId === 'p2')?.doubled).toBeFalsy();

    continueGame(doubled, createSeededRng(2));
    const tile = doubled.board.find((t) => !t.used)!;
    pickTile(doubled, null, tile.id, createSeededRng(3), 100);
    skipIntro(doubled, 100);
    expect(() => useDouble(doubled, 'p1', 100)).toThrow('already used');
    expect(() => useDouble(doubled, 'p2', 100 + 10_001)).toThrow('Too late');
    useDouble(doubled, 'p2', 100 + 10_000);
    expect(toPublicState(doubled, 100).doubleUsedBy).toEqual(['p1', 'p2']);
  });

  it('allows no doubling when 2x tokens are switched off', () => {
    const state = createStartedGame();
    updateSettings(state, { doubleTokens: false });
    pickTile(state, null, state.board[0].id, createSeededRng(3), 100);
    skipIntro(state, 100);
    expect(() => useDouble(state, 'p1', 100)).toThrow('switched off');
    expect(toPublicState(state, 100).round?.doubleOpenUntil).toBe(0);
  });

  it('lets only the picker swap the board, once three tiles or fewer are left', () => {
    const state = createStartedGame();
    const picker = findPicker(state)!.id;
    const other = state.players.find((p) => p.id !== picker)!.id;
    state.board.slice(4).forEach((t) => (t.used = true));
    expect(() => newBoardByPicker(state, picker, createSeededRng(2))).toThrow('still tiles');
    state.board[3].used = true;
    expect(() => newBoardByPicker(state, other, createSeededRng(2))).toThrow('not your turn');
    newBoardByPicker(state, picker, createSeededRng(2));
    expect(state.board.every((t) => !t.used)).toBe(true);
    expect(findPicker(state)!.id).toBe(picker);
  });

  it('lets the lobby turn modes off but keeps at least one on', () => {
    const state = createGame();
    for (let i = 1; i <= 2; i++) addPlayer(state, { id: `p${i}`, name: `P${i}`, avatar: '' });
    const all = [...MODE_BY_ID.keys()];
    expect(() => updateSettings(state, { disabledModes: all })).toThrow();
    updateSettings(state, { disabledModes: all.filter((id) => id !== 'closestGuess' && id !== 'mapPin') });
    startGame(state, createSeededRng(1));
    expect(new Set(state.board.map((t) => t.modeId))).toEqual(new Set(['closestGuess', 'mapPin']));
    expect(() => updateSettings(state, { disabledModes: [] })).toThrow('lobby');
  });

  it('keeps Norwegian topics off the board in International mode', () => {
    for (const key of NORWEGIAN_TOPIC_KEYS) {
      const [modeId, topicId] = key.split('/');
      expect(MODE_BY_ID.get(modeId as ModeId)?.topics.some((t) => t.id === topicId), key).toBe(true);
    }
    const state = createGame();
    for (let i = 1; i <= 2; i++) addPlayer(state, { id: `p${i}`, name: `P${i}`, avatar: '' });
    updateSettings(state, { international: true });
    const rng = createSeededRng(7);
    startGame(state, rng);
    for (let board = 0; board < 100; board++) {
      for (const tile of state.board) expect(NORWEGIAN_TOPIC_KEYS).not.toContain(`${tile.modeId}/${tile.topicId}`);
      drawBoard(state, rng);
    }
    expect(() => updateSettings(state, { international: false })).toThrow('lobby');
  });

  it('skips single Norwegian entries in mixed topics, unless too few are left', () => {
    const items = [{ text: 'How tall is Galdhøpiggen?' }, { text: 'How tall is Everest?' }, { text: 'A song', norwegian: true }, { text: 'An Oslo cover', norwegian: false }];
    const getTexts = (international: boolean, needed: number) => withoutNorwegian(items, (i) => i.text, international, needed).map((i) => i.text);
    expect(getTexts(true, 2)).toEqual(['How tall is Everest?', 'An Oslo cover']);
    expect(getTexts(true, 3)).toHaveLength(4);
    expect(getTexts(false, 1)).toHaveLength(4);
  });

  it('draws a full Easy board with no Hard-only topics', () => {
    const state = createGame();
    for (let i = 1; i <= 2; i++) addPlayer(state, { id: `p${i}`, name: `P${i}`, avatar: '' });
    updateSettings(state, { difficulty: 'easy' });
    const rng = createSeededRng(11);
    startGame(state, rng);
    for (let board = 0; board < 100; board++) {
      for (const tile of state.board) expect(isTopicWithinDifficulty(tile.modeId, tile.topicId, 'easy'), `${tile.modeId}/${tile.topicId}`).toBe(true);
      drawBoard(state, rng);
    }
    expect(() => updateSettings(state, { difficulty: 'hard' })).toThrow('lobby');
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
