import { describe, expect, it } from 'vitest';
import { listActingPlayerIds } from './bots';
import { MODE_BY_ID } from './modes';
import { gridMode } from './modes/grid';
import { top10Mode } from './modes/top10';
import { rankingMode, timelineMode } from './modes/line';
import { letterChallengeMode, listRaceMode } from './modes/listRace';
import { findOnMapMode, mapPinMode, minefieldMode } from './modes/map';
import { pickUntilWrongMode } from './modes/pickUntilWrong';
import { act, addPlayer, useDouble, advanceRound, createGame, handleDeadline, listTopicCatalog, pickTile, playTopic, rankPlayers, removePlayer, skipIntro, startGame, toPublicState, updateSettings } from './rules';
import { createSeededRng } from './util';
import { SONG_TIMELINE_LISTS } from './content/songs';
import { SURVEY_TOPICS } from './content/pointlessSurvey';
import { matchAnswer } from '../shared/answers';
import type { PartyMapView, PartyPickView, PartyTop10View } from '../shared/types';
import { translateGameText, translatePublicGame } from '../shared/i18n';

const players = (count: number) => Array.from({ length: count }, (_, i) => `p${i + 1}`);
const context = (count = 11, seed = 1) => ({ playerIds: players(count), rng: createSeededRng(seed), now: 0, turnSeconds: 30 });

function partyGame(count = 11) {
  const state = createGame();
  for (const id of players(count)) addPlayer(state, { id, name: id, avatar: '' });
  updateSettings(state, { partyMode: true });
  return state;
}

/** The right spot for the first item on a fresh ranking line. */
function correctSlot(state: ReturnType<typeof createGame>): number {
  const data = state.round!.data as { line: { value: number }[]; current: { value: number } };
  return data.line[0].value <= data.current.value ? 1 : 0;
}

function partyGrid(count = 11) {
  const round = gridMode.start('general', context(count));
  round.grid.scope = undefined;
  round.grid.rows = round.grid.rows.map((condition) => ({ ...condition, test: (country) => country.name !== 'Brazil' }));
  round.grid.columns = round.grid.columns.map((condition) => ({ ...condition, test: () => true }));
  return round;
}

describe('Party Mode eligibility', () => {
  it('is optional, requires six joined players, and cannot be changed during a game', () => {
    const state = createGame();
    for (const id of players(5)) addPlayer(state, { id, name: id, avatar: '' });
    expect(state.settings.partyMode).toBe(false);
    expect(() => updateSettings(state, { partyMode: true })).toThrow('at least 6 players');
    addPlayer(state, { id: 'p6', name: 'p6', avatar: '' });
    expect(state.settings.partyMode).toBe(false);
    updateSettings(state, { partyMode: true });
    removePlayer(state, 'p6');
    expect(state.settings.partyMode).toBe(false);
    addPlayer(state, { id: 'p6', name: 'p6', avatar: '' });
    updateSettings(state, { partyMode: true });
    startGame(state, createSeededRng(1));
    expect(() => updateSettings(state, { partyMode: false })).toThrow('only be changed in the lobby');
  });

  it('plays ranking simultaneously even when Party Mode is off', () => {
    const state = createGame();
    for (const id of players(11)) addPlayer(state, { id, name: id, avatar: '' });
    startGame(state, createSeededRng(1));
    Object.assign(state.board[0], { modeId: 'ranking', topicId: rankingMode.topics[0].id });
    pickTile(state, null, state.board[0].id, createSeededRng(2), 0);
    skipIntro(state, 0);
    expect(toPublicState(state, 0).round?.view.kind).toBe('partyRanking');
  });

  it('filters boards and debug topics without bypassing the minimum answer count', () => {
    const listModes = new Set(['listRace', 'letterChallenge']);
    for (const language of ['en', 'nb'] as const) {
      for (const count of [6, 10, 11, 12]) {
        for (const seed of [1, 2, 3, 10]) {
          const state = partyGame(count);
          updateSettings(state, { language, debug: true });
          startGame(state, createSeededRng(seed));
          expect(state.board.length).toBeGreaterThan(0);
          for (const tile of state.board) {
            const mode = MODE_BY_ID.get(tile.modeId)!;
            if (listModes.has(mode.id)) expect(mode.partyEligible?.(tile.topicId, count * 2, language), `${mode.id}/${tile.topicId}`).toBe(true);
          }
          expect(listTopicCatalog(state).map((mode) => mode.id)).toContain('pickUntilWrong');
          if (count >= 10) expect(() => playTopic(state, 'listRace', 'norwegianCounties', createSeededRng(1), 0)).toThrow('not available in Party Mode');
        }
      }
    }
  });

  // Skipped while Pointless is switched off (see modes/index.ts).
  it.skip('runs a full 11-player Norwegian Pointless round with timeouts and host advancement', () => {
    const state = partyGame();
    updateSettings(state, { language: 'nb', debug: true });
    startGame(state, createSeededRng(1));
    expect(listTopicCatalog(state).find((mode) => mode.id === 'pointless')?.topics.some((topic) => topic.id === 'survey-nature')).toBe(true);
    playTopic(state, 'pointless', 'survey-nature', createSeededRng(2), 0);
    skipIntro(state, 0);

    for (let index = 0; index < 4; index++) {
      const current = toPublicState(state, 0).round?.view;
      if (!current || current.kind !== 'pointless' || current.deadline === null) throw new Error('Expected survey question');
      const question = SURVEY_TOPICS.flatMap((topic) => topic.questions).find((entry) => translateGameText(entry.prompt, 'nb') === current.prompt)!;
      const rare = question.answers.find((answer) => answer.named === 0)!;
      const common = question.answers.find((answer) => answer.named > 0)!;
      act(state, 'p1', { type: 'answer', text: rare.labelNb }, current.deadline - 1);
      for (const id of players(10).slice(1)) act(state, id, { type: 'answer', text: common.labelNb }, current.deadline - 1);
      const pending = toPublicState(state, current.deadline - 1).round!.view;
      if (pending.kind !== 'pointless') throw new Error('Expected survey question');
      expect(pending.reveal).toBeNull();
      expect(listActingPlayerIds(pending, players(11))).toEqual(['p11']);
      expect(() => act(state, 'p11', { type: 'answer', text: rare.labelNb }, current.deadline!)).toThrow("Time's up");
      expect(handleDeadline(state, current.deadline)).toBe(true);
      const revealed = toPublicState(state, current.deadline).round!.view;
      if (revealed.kind !== 'pointless' || !revealed.reveal) throw new Error('Expected survey reveal');
      expect(revealed.reveal.answers.p1.score).toBe(0);
      expect(revealed.reveal.answers.p11).toBeUndefined();
      advanceRound(state, current.deadline + 1);
    }

    expect(state.phase).toBe('results');
    expect(state.lastResult?.entries.find((entry) => entry.playerId === 'p1')).toMatchObject({ metric: 404, place: 1, points: 5 });
    expect(state.lastResult?.entries.find((entry) => entry.playerId === 'p11')).toMatchObject({ metric: 0, points: 0 });
  });

  it('uses the actual answer pool for every eligible randomized list and map topic', () => {
    for (const language of ['en', 'nb'] as const) {
      for (const count of [6, 10, 11, 12]) {
        const minimumAnswers = count * 2;
        for (const mode of [listRaceMode, letterChallengeMode]) {
          for (const topic of mode.topics) {
            if (!mode.partyEligible!(topic.id, minimumAnswers, language)) continue;
            for (const seed of [1, 2, 3, 7, 31, 99]) {
              const round = mode.start(topic.id, { ...context(count, seed), language, minimumAnswers });
              expect(round.answers.length, `${language}/${count}/${mode.id}/${topic.id}/${seed}`).toBeGreaterThanOrEqual(minimumAnswers);
              if (seed === 1) {
                const reachable = round.answers.filter((answer) => answer.names.some((name) => matchAnswer(name, round.universe) === answer.id));
                expect(reachable.length, `${language}/${count}/${mode.id}/${topic.id}`).toBeGreaterThanOrEqual(minimumAnswers);
              }
            }
          }
        }
      }
    }
    expect(listRaceMode.partyEligible!('norwegianCounties', 22, 'nb')).toBe(false);
    expect(listRaceMode.partyEligible!('usStates', 22, 'nb')).toBe(true);
  });
});

describe('simultaneous party grid', () => {
  it('scores all correct players, fills majority answers, lets one question share a country, and eliminates misses', () => {
    const round = partyGrid();
    const submissions = [
      ['p1', 'Norway', 0], ['p2', 'Norge', 0], ['p3', 'France', 0],
      ['p4', 'Germany', 1], ['p5', 'France', 1], ['p6', 'Germany', 1],
      ['p7', 'Norway', 2], ['p8', 'Norway', 2], ['p9', 'Brazil', 3],
      ['p10', 'Germany', 3],
    ] as const;
    expect(() => gridMode.act(round, 'p9', { type: 'answer', text: 'not-a-country-xyz', cell: 3 }, 1)).toThrow('is not a country');
    for (const [id, text, cell] of submissions) gridMode.act(round, id, { type: 'answer', text, cell }, 1);
    const pending = gridMode.view(round);
    if (pending.kind !== 'partyGrid') throw new Error('Expected party grid');
    expect(pending.reveal).toBeNull();
    expect(pending.cells.every((cell) => cell === null)).toBe(true);
    expect(JSON.stringify(pending)).not.toContain('"text":"Brazil"');
    expect(listActingPlayerIds(pending, players(11))).toEqual(['p11']);
    expect(() => gridMode.act(round, 'p1', { type: 'answer', text: 'France', cell: 0 }, 2)).toThrow('already answered');
    expect(() => gridMode.act(round, 'p11', { type: 'answer', text: 'Norway', cell: 4 }, 30_000)).toThrow("Time's up");

    gridMode.timeout(round, 30_000);
    const revealed = gridMode.view(round);
    if (revealed.kind !== 'partyGrid' || !revealed.reveal) throw new Error('Expected grid reveal');
    expect(revealed.cells.slice(0, 4).map((cell) => cell?.flagCode)).toEqual(['no', 'de', 'no', 'de']);
    expect(revealed.reveal.answers.p3.correct).toBe(true);
    expect(revealed.reveal.answers.p5.correct).toBe(true);
    expect(revealed.reveal.answers.p9.correct).toBe(false);
    expect(revealed.reveal.answers.p11.answered).toBe(false);
    expect(gridMode.metrics(round).p3).toBe(1);
    expect(round.party.eliminated).toEqual(['p9', 'p11']);
    expect(listActingPlayerIds(revealed, players(11))).toEqual([]);

    gridMode.advance!(round, 31_000);
    expect(() => gridMode.act(round, 'p9', { type: 'answer', text: 'Sweden', cell: 4 }, 31_001)).toThrow("You're out");
    expect(() => gridMode.act(round, 'p1', { type: 'answer', text: 'Norge', cell: 4 }, 31_001)).toThrow('Norway is already on the grid');
    for (const id of players(11).filter((player) => !['p9', 'p11'].includes(player))) {
      gridMode.act(round, id, { type: 'answer', text: 'Sweden', cell: 4 }, 31_001);
    }
    expect(round.grid.cells[4]?.code).toBe('se');
    expect(gridMode.metrics(round).p1).toBe(2);
  });

  it('ends the round once no empty square can be filled', () => {
    const round = partyGrid(6);
    const only = (...names: string[]) => (country: { name: string }) => names.includes(country.name);
    round.grid.size = 2;
    round.grid.cells = Array(4).fill(null);
    round.grid.rows = [{ ...round.grid.rows[0], test: () => true }, { ...round.grid.rows[1], test: only('Norway') }];
    round.grid.columns = round.grid.columns.slice(0, 2).map((column) => ({ ...column, test: () => true }));
    const answer = (text: string, cell: number, now: number) => {
      for (const id of players(6)) gridMode.act(round, id, { type: 'answer', text, cell }, now);
    };

    answer('Norway', 0, 1);
    expect(gridMode.view(round)).toMatchObject({ blocked: [2, 3], stuck: false });
    gridMode.advance!(round, 2);
    expect(() => gridMode.act(round, 'p1', { type: 'answer', text: 'Sweden', cell: 2 }, 3)).toThrow('No country fits');
    answer('Sweden', 1, 3);
    expect(gridMode.view(round)).toMatchObject({ blocked: [2, 3], stuck: true, closing: true });
    gridMode.advance!(round, 4);
    expect(gridMode.isFinished(round)).toBe(true);
  });

  it.each([[0, 'no'], [0.999, 'fr']])('draws randomly between tied answers (%s)', (random, expected) => {
    const round = partyGrid(6);
    round.rng = () => random;
    for (const [index, id] of players(6).entries()) {
      gridMode.act(round, id, { type: 'answer', text: index < 3 ? 'Norway' : 'France', cell: 0 }, 1);
    }
    expect(round.grid.cells[0]?.code).toBe(expected);
    expect(Object.values(gridMode.metrics(round))).toEqual([1, 1, 1, 1, 1, 1]);
  });
});

describe('simultaneous party Top 10', () => {
  it('fills every correct entry, eliminates misses, rejects found entries, and finishes when the board is full', () => {
    const round = top10Mode.start('population', context(6));
    const names = round.list.entries.map((entry) => entry.names[0]);
    const slots = () => (top10Mode.view(round) as PartyTop10View).slots;
    const submissions = [['p1', names[0]], ['p2', names[0]], ['p3', names[4]], ['p4', 'Norway'], ['p5', 'not-a-country-xyz']] as const;
    for (const [id, text] of submissions) top10Mode.act(round, id, { type: 'answer', text }, 1);
    expect(slots().every((slot) => slot.label === null)).toBe(true);

    top10Mode.timeout(round, 30_000);
    expect(slots().filter((slot) => slot.found).map((slot) => slot.rank)).toEqual([1, 5]);
    expect(top10Mode.metrics(round)).toMatchObject({ p1: 1, p2: 1, p3: 1 });
    expect(round.party.eliminated).toEqual(['p4', 'p5', 'p6']);

    top10Mode.advance!(round, 31_000);
    expect(() => top10Mode.act(round, 'p1', { type: 'answer', text: names[0] }, 31_001)).toThrow('already on the board');
    for (const [index, id] of ['p1', 'p2', 'p3'].entries()) {
      top10Mode.act(round, id, { type: 'answer', text: names[[1, 2, 3][index]] }, 31_001);
    }
    top10Mode.advance!(round, 32_000);
    for (const [index, id] of ['p1', 'p2', 'p3'].entries()) {
      top10Mode.act(round, id, { type: 'answer', text: names[[5, 6, 7][index]] }, 32_001);
    }
    top10Mode.advance!(round, 33_000);
    top10Mode.act(round, 'p1', { type: 'answer', text: names[8] }, 33_001);
    top10Mode.act(round, 'p2', { type: 'answer', text: names[9] }, 33_001);
    top10Mode.act(round, 'p3', { type: 'answer', text: names[9] }, 33_001);
    top10Mode.advance!(round, 34_000);
    expect(top10Mode.isFinished(round)).toBe(true);
    expect(top10Mode.missed!(round)).toEqual([]);
    expect(top10Mode.metrics(round)).toMatchObject({ p1: 4, p2: 4, p3: 4 });
  });
});

describe('simultaneous party lines and comparisons', () => {
  it.each([rankingMode, timelineMode])('builds one shared $name line and advances only correct players', (mode) => {
    const round = mode.start(mode.topics[0].id, context());
    const item = round.current!;
    const correctSlot = round.line[0].value <= item.value ? 1 : 0;
    for (const id of players(9)) mode.act(round, id, { type: 'place', slot: correctSlot }, 1);
    mode.act(round, 'p10', { type: 'place', slot: 1 - correctSlot }, 1);
    const pending = mode.view(round);
    if (pending.kind !== 'partyRanking') throw new Error('Expected party line');
    expect(pending.reveal).toBeNull();
    expect(pending.line).toHaveLength(1);
    mode.timeout(round, 30_000);
    const revealed = mode.view(round);
    if (revealed.kind !== 'partyRanking' || !revealed.reveal) throw new Error('Expected line reveal');
    expect(revealed.line).toHaveLength(2);
    expect(revealed.reveal.answer?.label).toBe(item.label);
    expect(revealed.reveal.answers.p10.correct).toBe(false);
    expect(revealed.reveal.answers.p11.answered).toBe(false);
    expect(mode.metrics(round).p1).toBe(1);
    mode.advance!(round, 31_000);
    expect(round.party.deadline).toBe(61_000);
    expect(round.current).not.toBe(item);
    expect(() => mode.act(round, 'p10', { type: 'place', slot: 0 }, 31_001)).toThrow("You're out");
  });

  it('counts an unconfirmed placement only when the time runs out, without revealing it', () => {
    const round = rankingMode.start(rankingMode.topics[0].id, context(4));
    const correct = round.line[0].value <= round.current!.value ? 1 : 0;
    rankingMode.act(round, 'p1', { type: 'place', slot: 1 - correct, draft: true }, 1);
    rankingMode.act(round, 'p1', { type: 'place', slot: correct, draft: true }, 2);
    rankingMode.act(round, 'p2', { type: 'place', slot: correct, draft: true }, 3);
    rankingMode.act(round, 'p2', { type: 'place', slot: 1 - correct }, 4);
    rankingMode.act(round, 'p4', { type: 'place', slot: correct }, 5);
    const pending = rankingMode.view(round);
    if (pending.kind !== 'partyRanking') throw new Error('Expected party line');
    expect(pending.answered).toEqual(['p2', 'p4']);
    expect(pending.reveal).toBeNull();
    rankingMode.timeout(round, 30_000);
    expect(round.party.reveal?.answers).toEqual({
      p1: { correct: true, answered: true },
      p2: { correct: false, answered: true },
      p3: { correct: false, answered: false },
      p4: { correct: true, answered: true },
    });
    rankingMode.advance!(round, 31_000);
    rankingMode.timeout(round, 61_000);
    expect(round.party.reveal?.answers.p1.answered).toBe(false);
  });

  it('keeps an unconfirmed map pin when the time runs out', () => {
    const round = mapPinMode.start(mapPinMode.topics[0].id, context(2));
    mapPinMode.act(round, 'p1', { type: 'pin', lat: 10, lng: 20, draft: true }, 1);
    expect(mapPinMode.view(round)).toMatchObject({ answered: [], reveal: null });
    mapPinMode.timeout(round, 30_000);
    const revealed = mapPinMode.view(round);
    if (revealed.kind !== 'mapPin' || !revealed.reveal) throw new Error('Expected pin reveal');
    expect(Object.keys(revealed.reveal.pins)).toEqual(['p1']);
    expect(revealed.reveal.pins.p1.latlng).toEqual([10, 20]);
    mapPinMode.advance!(round, 31_000);
    mapPinMode.timeout(round, 61_000);
    expect(mapPinMode.view(round)).toMatchObject({ reveal: { pins: {} } });
  });

  it('scores an eleven-player round through the public host flow', () => {
    const state = partyGame(11);
    startGame(state, createSeededRng(1));
    Object.assign(state.board[0], { modeId: 'ranking', topicId: rankingMode.topics[0].id });
    pickTile(state, null, state.board[0].id, createSeededRng(2), 0);
    skipIntro(state, 0);
    const correct = correctSlot(state);
    for (const [index, id] of players(11).entries()) act(state, id, { type: 'place', slot: index < 10 ? correct : 1 - correct }, 1);
    const revealed = toPublicState(state, 1).round!.view;
    if (revealed.kind !== 'partyRanking' || !revealed.reveal) throw new Error('Expected party line reveal');
    const expected = rankPlayers(revealed.scores, state.settings.pointsByPlace);
    expect(revealed.answered).toHaveLength(11);
    advanceRound(state, 100);
    const next = toPublicState(state, 100).round!.view;
    if (next.kind !== 'partyRanking') throw new Error('Expected next item');
    expect(handleDeadline(state, next.deadline!)).toBe(true);
    advanceRound(state, next.deadline! + 1);
    expect(state.phase).toBe('results');
    expect(state.lastResult?.entries).toEqual(expected);
  });

  it('localizes a mystery-song prompt without changing song titles', () => {
    const topicId = SONG_TIMELINE_LISTS[0].id;
    const round = timelineMode.start(topicId, { ...context(6), language: 'nb' });
    const current = round.current!;
    const slot = round.line[0].value <= current.value ? 1 : 0;
    const pending = translatePublicGame(timelineMode.view(round), 'nb');
    if (pending.kind !== 'partyRanking') throw new Error('Expected party timeline');
    expect(pending.current?.label).toBe('Mystisk sang');
    expect(pending.line[0].label).toBe(round.line[0].label);
    for (const id of players(6)) timelineMode.act(round, id, { type: 'place', slot }, 1);
    const revealed = translatePublicGame(timelineMode.view(round), 'nb');
    if (revealed.kind !== 'partyRanking' || !revealed.reveal) throw new Error('Expected party timeline reveal');
    expect(revealed.reveal.answer?.label).toBe(current.label);
  });
});

describe('simultaneous pick and map rounds', () => {
  it('lets several players take the same right option, knocks out wrong picks, and ends with one survivor', () => {
    const round = pickUntilWrongMode.start(pickUntilWrongMode.topics[0].id, context(4));
    const right = round.options.findIndex((o) => o.correct);
    const wrong = round.options.findIndex((o) => !o.correct);
    for (const id of ['p1', 'p2', 'p3']) pickUntilWrongMode.act(round, id, { type: 'pick', index: right }, 1);
    pickUntilWrongMode.act(round, 'p4', { type: 'pick', index: wrong }, 1);
    const revealed = pickUntilWrongMode.view(round) as PartyPickView;
    expect(revealed.reveal?.answers.p4.correct).toBe(false);
    expect(revealed.options[right]).toMatchObject({ state: 'correct', pickers: ['p1', 'p2', 'p3'] });
    expect(revealed.closing).toBe(false);
    pickUntilWrongMode.advance!(round, 2);
    expect(() => pickUntilWrongMode.act(round, 'p1', { type: 'pick', index: right }, 3)).toThrow('taken');

    const nextRight = round.options.findIndex((o) => o.correct && o.state === 'open');
    pickUntilWrongMode.act(round, 'p1', { type: 'pick', index: nextRight }, 3);
    pickUntilWrongMode.timeout(round, 30_000);
    const closing = pickUntilWrongMode.view(round) as PartyPickView;
    expect(round.party.eliminated).toEqual(['p4', 'p2', 'p3']);
    expect(closing.closing).toBe(true);
    if (round.options.some((o) => o.correct && o.state === 'open')) expect(closing.options.some((o) => o.state === 'missed')).toBe(true);
    pickUntilWrongMode.advance!(round, 30_001);
    expect(pickUntilWrongMode.isFinished(round)).toBe(true);
    expect(pickUntilWrongMode.metrics(round)).toEqual({ p1: 2, p2: 1, p3: 1, p4: 0 });
  });

  it('asks everyone to find the same place and moves to the next target after the reveal', () => {
    const round = findOnMapMode.start(findOnMapMode.topics[0].id, context(3));
    const target = round.current;
    const wrong = round.selectable.find((id) => id !== target.id)!;
    findOnMapMode.act(round, 'p1', { type: 'tapRegion', id: target.id }, 1);
    findOnMapMode.act(round, 'p2', { type: 'tapRegion', id: target.id }, 1);
    findOnMapMode.act(round, 'p3', { type: 'tapRegion', id: wrong }, 1);
    const revealed = findOnMapMode.view(round) as PartyMapView;
    expect(revealed.kind).toBe('partyMap');
    expect(revealed.reveal?.answers.p3.correct).toBe(false);
    expect(revealed.marks).toEqual(expect.arrayContaining([expect.objectContaining({ id: target.id, state: 'correct' }), expect.objectContaining({ id: wrong, state: 'wrong' })]));
    findOnMapMode.advance!(round, 2);
    expect(round.current).not.toBe(target);
    expect(findOnMapMode.metrics(round)).toEqual({ p1: 1, p2: 1, p3: 0 });
  });
});

describe('2x token in Party Mode', () => {
  it('doubles only the round points of a player who used it', () => {
    const state = partyGame(6);
    startGame(state, createSeededRng(1));
    Object.assign(state.board[0], { modeId: 'ranking', topicId: rankingMode.topics[0].id });
    pickTile(state, null, state.board[0].id, createSeededRng(2), 0);
    skipIntro(state, 0);
    useDouble(state, 'p1', 5_000);
    expect(toPublicState(state, 5_000).round?.doubledPlayerIds).toEqual(['p1']);
    const slot = correctSlot(state);
    for (const id of players(6)) act(state, id, { type: 'place', slot }, 6_000);
    advanceRound(state, 7_000);
    while (state.phase === 'round') {
      const view = toPublicState(state, 7_000).round!.view;
      if (view.kind === 'partyRanking' && !view.reveal) handleDeadline(state, view.deadline!);
      else advanceRound(state, 7_000);
    }
    const p1 = state.lastResult!.entries.find((e) => e.playerId === 'p1')!;
    const p2 = state.lastResult!.entries.find((e) => e.playerId === 'p2')!;
    expect(p1.doubled).toBe(true);
    expect(p2.points).toBeGreaterThan(0);
    expect(p1.points).toBe(p2.points * 2);
  });
});

describe('Norwegian choice reveals', () => {
  it('translates tapped country names but keeps typed answers as written', () => {
    const round = findOnMapMode.start('europe', context(2));
    findOnMapMode.act(round, 'p1', { type: 'tapRegion', id: round.selectable.find((id) => id !== round.current.id && id === 'no') ?? 'no' }, 1);
    findOnMapMode.timeout(round, 30_000);
    const view = translatePublicGame(findOnMapMode.view(round), 'nb') as PartyMapView;
    expect(view.reveal?.answers.p1.text).toBe('Norge');

    const grid = partyGrid(2);
    gridMode.act(grid, 'p1', { type: 'answer', text: 'Norway', cell: 0 }, 1);
    gridMode.timeout(grid, 30_000);
    const gridView = translatePublicGame(gridMode.view(grid), 'nb');
    if (gridView.kind !== 'partyGrid') throw new Error('Expected grid');
    expect(gridView.reveal?.answers.p1.text).toBe('Norway');
  });
});
