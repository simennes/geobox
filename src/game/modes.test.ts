import { type Turns } from './turns';
import { describe, expect, it } from 'vitest';
import { chooseRandomAction, listActingPlayerIds } from './bots';
import type { Mode } from './mode';
import { MODES } from './modes';
import { bidProveMode } from './modes/bidProve';
import { clueLadderMode } from './modes/blurReveal';
import { gridMode } from './modes/grid';
import { checkListAnswer, LETTER_TOPICS, LIST_TOPICS, listRaceMode } from './modes/listRace';
import { mapPinMode, measureDistanceKm, measurePinErrorKm } from './modes/map';
import { COUNTRIES, COUNTRY_BY_CODE } from './content/countries';
import { CLUE_TOPICS } from './content/clues';
import { TOP10_LISTS } from './content/top10';
import { WHERE_WHEN_TOPICS } from './content/whereWhen';
import { scorePinYear, whereWhenMode } from './modes/whereWhen';
import { pointlessMode } from './modes/pointless';
import { POINTLESS_TOPICS } from './content/pointless';
import { SURVEY_TOPICS } from './content/pointlessSurvey';
import pointlessViews from '../content/pointless.json';
import { cleanSongTitle, findLeadArtist, listArtists, SONG_NAME_TOPICS, SONG_TIMELINE_LISTS } from './content/songs';
import { WIKIDATA_CLOSEST_TOPICS, WIKIDATA_MEASURE_LISTS, WIKIDATA_TIMELINE_LISTS } from './content/wikidata';
import { matchAnswer } from '../shared/answers';
import { createSeededRng, RuleError } from './util';
import { nameItMode } from './modes/nameIt';
import { translateGameText, translatePublicGame, type GameLanguage } from '../shared/i18n';
import { getCountryLevel, isTopicWithinDifficulty, LEVELLED_TOPIC_KEYS, withinDifficulty } from './difficulty';
import norwegian from '../shared/nb.json';

const PLAYERS = ['p1', 'p2', 'p3'];

describe('Norwegian letter rules', () => {
  it('uses Norwegian country spellings for grid name conditions', () => {
    const checkedRules = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const round = gridMode.start('letters', { playerIds: PLAYERS, rng: createSeededRng(seed), now: 0, turnSeconds: 30, language: 'nb' });
      for (const condition of [...round.grid.rows, ...round.grid.columns]) {
        if (!['firstLetter', 'nameShape'].includes(condition.group)) continue;
        checkedRules.add(condition.group === 'firstLetter' ? 'firstLetter' : condition.label);
        for (const country of COUNTRIES) {
          const name = translateGameText(country.name, 'nb');
          const expected = condition.group === 'firstLetter' ? name.startsWith(condition.label.at(-1)!)
            : condition.label === 'Name ends in "-ia"' ? name.endsWith('ia')
            : condition.label === 'Name has 6 letters or fewer' ? name.replace(/[^\p{L}]/gu, '').length <= 6
            : name.trim().includes(' ');
          expect(condition.test(country, round.grid.language), `${condition.label}: ${name}`).toBe(expected);
        }
      }
    }
    expect(checkedRules.size).toBe(4);
  });

  it('uses Norwegian initials without changing accepted answer IDs', () => {
    const topic = LETTER_TOPICS.find((entry) => entry.id === 'countryLetter')!;
    for (let seed = 1; seed <= 50; seed++) {
      const built = topic.build(createSeededRng(seed), 'nb');
      const letter = built.question.at(-1)!.toLocaleLowerCase('nb');
      expect(built.answers.length).toBeGreaterThanOrEqual(10);
      expect(built.answers.every((entry) => translateGameText(entry.names[0], 'nb')[0].toLocaleLowerCase('nb') === letter)).toBe(true);
      expect(built.answers.some((entry) => entry.id === 'de')).toBe(letter === 't');
    }
  });

  it('uses Norwegian spelling and Unicode letters for word-length rules', () => {
    const topic = LETTER_TOPICS.find((entry) => entry.id === 'fourLetters')!;
    expect(topic.build(createSeededRng(1), 'nb').answers.map((entry) => entry.id)).toContain('cn');
    expect(topic.build(createSeededRng(1), 'en').answers.map((entry) => entry.id)).not.toContain('cn');
  });
});

describe('shared identification questions', () => {
  it('lets everyone answer the same flag and keeps answers private until reveal', () => {
    const round = nameItMode.start('flags', { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 });
    expect(round.questions).toHaveLength(5);
    const question = round.questions[0];
    const country = COUNTRY_BY_CODE.get(question.answerId)!;
    nameItMode.act(round, 'p2', { type: 'answer', text: country.nameNb }, 1);
    const pending = nameItMode.view(round);
    expect(pending.kind === 'nameIt' && pending.reveal).toBeNull();
    expect(pending.kind === 'nameIt' && pending.answered).toEqual(['p2']);
    expect(nameItMode.metrics(round)).toEqual({ p1: 0, p2: 0, p3: 0 });
    expect(() => nameItMode.act(round, 'p2', { type: 'answer', text: country.name }, 2)).toThrow('already answered');
    nameItMode.act(round, 'p1', { type: 'answer', text: 'not a country' }, 3);
    nameItMode.act(round, 'p3', { type: 'answer', text: country.name }, 4);
    expect(nameItMode.metrics(round)).toEqual({ p1: 0, p2: 1, p3: 1 });
    const revealed = nameItMode.view(round);
    expect(revealed.kind === 'nameIt' && revealed.reveal?.answer).toBe(country.name);
    expect(listActingPlayerIds(revealed, PLAYERS)).toEqual([]);
    nameItMode.advance!(round, 5);
    expect(round.index).toBe(1);
    expect(round.answers).toEqual({});
    expect(listActingPlayerIds(nameItMode.view(round), PLAYERS)).toEqual(PLAYERS);
  });

  it('plays five shared questions with timeouts and no elimination', () => {
    const round = nameItMode.start('flags', { playerIds: PLAYERS, rng: createSeededRng(2), now: 0, turnSeconds: 30 });
    for (let index = 0; index < 5; index++) {
      const country = COUNTRY_BY_CODE.get(round.questions[index].answerId)!;
      nameItMode.act(round, 'p1', { type: 'answer', text: country.name }, index * 40_000 + 1);
      nameItMode.timeout(round, index * 40_000 + 30_000);
      expect(round.stage).toBe('reveal');
      expect(round.scores.p1).toBe(index + 1);
      expect(round.scores.p2).toBe(0);
      nameItMode.advance!(round, (index + 1) * 40_000);
    }
    expect(nameItMode.isFinished(round)).toBe(true);
    expect(round.scores).toEqual({ p1: 5, p2: 0, p3: 0 });
  });

  it('uses the shared-question flow for song identification too', () => {
    const topic = SONG_NAME_TOPICS[0];
    const round = nameItMode.start(topic.id, { playerIds: PLAYERS, rng: createSeededRng(3), now: 0, turnSeconds: 30 });
    expect(round.questions).toHaveLength(5);
    expect(round.questions[0].prompt.audioId).toBeTruthy();
    const answer = topic.universe.find((entry) => entry.id === round.questions[0].answerId)!.names[0];
    for (const playerId of PLAYERS) nameItMode.act(round, playerId, { type: 'answer', text: answer }, 1);
    expect(round.scores).toEqual({ p1: 1, p2: 1, p3: 1 });
  });
});

function playRandomRound(mode: Mode, topicId: string, seed: number, language: GameLanguage = 'en'): Record<string, number> {
  const rng = createSeededRng(seed);
  let now = 1_000_000;
  const round = mode.start(topicId, { playerIds: PLAYERS, rng, now, turnSeconds: 30, language });
  for (let step = 0; step < 2000 && !mode.isFinished(round); step++) {
    const view = mode.view(round);
    expect(() => JSON.stringify(view)).not.toThrow();
    const actors = listActingPlayerIds(view, PLAYERS);
    const action = actors.length ? chooseRandomAction(view, rng) : null;
    if (action && step % 7 !== 6) {
      try {
        mode.act(round, actors[0], action, now);
      } catch (error) {
        if (!(error instanceof RuleError)) throw error;
      }
    } else if (mode.deadline(round) === null && mode.advance && !(round as { turns?: Turns }).turns?.paused) {
      // Simultaneous reveals wait for the host.
      mode.advance(round, now);
    } else {
      now = (mode.deadline(round) ?? now) + 1;
      mode.timeout(round, now);
    }
    now += 500;
  }
  expect(mode.isFinished(round)).toBe(true);
  return mode.metrics(round);
}

describe('Norwegian mode support', () => {
  it('localizes every map-pin question, including custom historical questions', () => {
    for (const topic of mapPinMode.topics) {
      const round = mapPinMode.start(topic.id, { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 });
      for (const place of round.topic.places()) {
        round.questions = [place];
        const view = mapPinMode.view(round);
        if (view.kind !== 'mapPin') throw new Error('Expected map pin view');
        const localized = translatePublicGame(view, 'nb');
        if (place.question) {
          expect(Object.hasOwn(norwegian, place.question), place.question).toBe(true);
          expect(localized.question, place.question).not.toBe(place.question);
        } else {
          expect([`Hvor er ${localized.prompt}?`, `Hvor ligger ${localized.prompt}?`], place.label).toContain(localized.question);
        }
        expect(translatePublicGame(view, 'en')).toBe(view);
      }
    }
  });

  for (const mode of MODES) {
    it(`plays every ${mode.id} topic in Norwegian`, () => {
      expect(Object.hasOwn(norwegian, mode.name), mode.name).toBe(true);
      expect(Object.hasOwn(norwegian, mode.description), mode.description).toBe(true);
      expect(Object.hasOwn(norwegian, mode.metricLabel), mode.metricLabel).toBe(true);
      for (const topic of mode.topics) {
        expect(Object.hasOwn(norwegian, topic.title), `${mode.id}/${topic.id}: ${topic.title}`).toBe(true);
        playRandomRound(mode, topic.id, 7919, 'nb');
      }
    });
  }
});

describe('every mode and topic', () => {
  for (const mode of MODES) {
    for (const topic of mode.topics) {
      it(`${mode.id}/${topic.id} plays to the end`, () => {
        for (const seed of [1, 2, 3]) {
          const metrics = playRandomRound(mode, topic.id, seed * 7919);
          expect(Object.keys(metrics).sort()).toEqual([...PLAYERS].sort());
          for (const value of Object.values(metrics)) expect(Number.isFinite(value)).toBe(true);
        }
      });
    }
  }

  it('every grid topic builds a grid for any seed', () => {
    const grid = MODES.find((m) => m.id === 'grid')!;
    const sixPlayers = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
    for (const topic of grid.topics) {
      for (let seed = 1; seed <= 200; seed++) {
        expect(() => grid.start(topic.id, { playerIds: PLAYERS, rng: createSeededRng(seed), now: 0, turnSeconds: 30 }), `${topic.id}/${seed}`).not.toThrow();
        const view = grid.view(grid.start(topic.id, { playerIds: sixPlayers, rng: createSeededRng(seed), now: 0, turnSeconds: 30 }));
        if (view.kind !== 'partyGrid') throw new Error('expected a grid view');
        expect(view.columns.length, `${topic.id}/${seed}`).toBe(4);
        // Eliminating everyone at once reveals one example per square, which proves the grid is completable.
        const round = grid.start(topic.id, { playerIds: sixPlayers, rng: createSeededRng(seed), now: 0, turnSeconds: 30 });
        grid.timeout!(round, 30_000);
        const revealed = grid.view(round);
        if (revealed.kind !== 'partyGrid') throw new Error('expected a grid view');
        expect(new Set(revealed.cells.map((cell) => cell?.flagCode).filter(Boolean)).size, `${topic.id}/${seed}`).toBe(16);
      }
    }
  });

  it('every grid topic below Hard builds a grid without the harder clues', () => {
    for (const difficulty of ['easy', 'medium'] as const) {
      for (const topic of gridMode.topics.filter((t) => isTopicWithinDifficulty('grid', t.id, difficulty))) {
        for (let seed = 1; seed <= 200; seed++) {
          const round = gridMode.start(topic.id, { playerIds: PLAYERS, rng: createSeededRng(seed), now: 0, turnSeconds: 30, difficulty });
          const groups = [...round.grid.rows, ...round.grid.columns].map((c) => c.group);
          for (const hard of ['nameShape', 'living', 'height']) expect(groups, `${difficulty}/${topic.id}/${seed}`).not.toContain(hard);
        }
      }
    }
  });

  it('only levels topics that exist, and starts every topic open on Easy and Medium', () => {
    for (const key of LEVELLED_TOPIC_KEYS) {
      const [modeId, topicId] = key.split('/');
      expect(MODES.find((m) => m.id === modeId)?.topics.some((t) => t.id === topicId), key).toBe(true);
    }
    for (const difficulty of ['easy', 'medium'] as const) {
      for (const mode of MODES) {
        for (const topic of mode.topics.filter((t) => isTopicWithinDifficulty(mode.id, t.id, difficulty))) {
          expect(() => mode.start(topic.id, { playerIds: PLAYERS, rng: createSeededRng(3), now: 0, turnSeconds: 30, difficulty }), `${difficulty}/${mode.id}/${topic.id}`).not.toThrow();
        }
      }
    }
  });

  it('keeps obscure items out of a topic below Hard, unless too few would be left', () => {
    const items = ['fr', 'uy', 'ki', 'something else'];
    const list = (difficulty: 'easy' | 'medium' | 'hard', needed: number) => withinDifficulty(items, getCountryLevel, difficulty, needed);
    expect(list('easy', 2)).toEqual(['fr', 'something else']);
    expect(list('medium', 3)).toEqual(['fr', 'uy', 'something else']);
    expect(list('easy', 3)).toEqual(['fr', 'uy', 'something else']);
    expect(list('hard', 2)).toEqual(items);
  });

  it('finish ends every mode immediately', () => {
    for (const mode of MODES) {
      const round = mode.start(mode.topics[0].id, { playerIds: PLAYERS, rng: createSeededRng(5), now: 0, turnSeconds: 30 });
      mode.finish(round);
      expect(mode.isFinished(round), mode.id).toBe(true);
    }
  });

  it('every list and letter topic has at least 10 answers', () => {
    for (const topic of [...LIST_TOPICS, ...LETTER_TOPICS]) {
      for (let seed = 1; seed <= 50; seed++) {
        expect(topic.build(createSeededRng(seed)).answers.length, `${topic.id}/${seed}`).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it('hot or cold scores each new closest guess and more for finding it', () => {
    const hotCold = MODES.find((m) => m.id === 'hotCold')!;
    const round = hotCold.start('europe', { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 }) as { mysteries: { code: string }[] };
    round.mysteries[0] = COUNTRY_BY_CODE.get('fr')!;
    hotCold.act(round, 'p1', { type: 'answer', text: 'Norway' }, 1);
    hotCold.act(round, 'p2', { type: 'answer', text: 'Finland' }, 2);
    hotCold.act(round, 'p3', { type: 'answer', text: 'Germany' }, 3);
    hotCold.act(round, 'p1', { type: 'answer', text: 'France' }, 4);
    expect(hotCold.metrics(round)).toEqual({ p1: 4, p2: 0, p3: 1 });
  });
});

describe('impossible answers', () => {
  const context = { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 };

  it('a repeat keeps the player in, and only the clock knocks them out', () => {
    const round = listRaceMode.start('europe', context);
    const [first, second] = round.turns.order;
    listRaceMode.act(round, first, { type: 'answer', text: 'Norway' }, 1);
    for (const [text, reason] of [['Norway', 'Norway was already named'], ['Brazil', 'Brazil is not in Europe']]) {
      listRaceMode.act(round, second, { type: 'answer', text }, 2);
      expect(round.turns.lastEvent).toMatchObject({ retry: true, playerId: second, text: reason });
    }
    expect(round.turns.eliminated).toEqual([]);
    expect(round.turns.order[round.turns.index]).toBe(second);
    listRaceMode.timeout(round, 40_000);
    expect(round.turns.eliminated).toEqual([second]);
  });

  it('gives every known answer that does not fit a complete reason', () => {
    for (const topic of [...LIST_TOPICS, ...LETTER_TOPICS]) {
      const built = topic.build(createSeededRng(3), 'en');
      const right = new Set(built.answers.map((answer) => answer.id));
      const wrong = built.universe.find((entry) => !right.has(entry.id));
      if (!wrong) continue;
      const result = checkListAnswer({ ...built, language: 'en', found: [] }, wrong.names[0]);
      if (!('rejection' in result)) throw new Error(`${topic.id}: ${wrong.names[0]} was accepted`);
      expect(result.rejection, topic.id).toContain(wrong.names[0]);
      expect(result.rejection, topic.id).not.toMatch(/[{}]|not on the list/);
      const norwegianReason = translateGameText(result.rejection, 'nb');
      expect(norwegianReason, topic.id).toMatch(/ ikke | ingen | verken | bare | har kyst/);
    }
  });

  it('a bidder can correct mistakes until the time runs out', () => {
    const round = bidProveMode.start('europe', context);
    const bidder = round.turns.order[round.turns.index];
    bidProveMode.act(round, bidder, { type: 'bid', amount: 2 }, 1);
    for (const id of round.turns.order.filter((id) => id !== bidder)) bidProveMode.act(round, id, { type: 'pass' }, 1);
    for (const text of ['Norway', 'Norway', 'Brazil', 'qqq']) bidProveMode.act(round, bidder, { type: 'answer', text }, 2);
    expect(round).toMatchObject({ outcome: null, found: [{ label: 'Norway' }] });
    bidProveMode.act(round, bidder, { type: 'answer', text: 'Sweden' }, 3);
    expect(round.outcome).toBeTruthy();
  });
});

describe('clue ladder', () => {
  const start = (topicId: string) => clueLadderMode.start(topicId, { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 });

  it('gives a point for every clue left and nothing for a wrong answer', () => {
    const round = start('people');
    const { clues, answerLabel } = round.pictures[0];
    clueLadderMode.act(round, 'p1', { type: 'answer', text: answerLabel }, 1);
    for (const id of ['p2', 'p3']) clueLadderMode.act(round, id, { type: 'pass' }, 2);
    clueLadderMode.act(round, 'p2', { type: 'answer', text: answerLabel }, 3);
    clueLadderMode.act(round, 'p3', { type: 'answer', text: 'nobody' }, 4);
    expect(clueLadderMode.metrics(round)).toEqual({ p1: clues!.length, p2: clues!.length - 1, p3: 0 });
  });

  it('has three ladders per round in every topic', () => {
    for (const topic of clueLadderMode.topics) expect(start(topic.id).pictures, topic.id).toHaveLength(3);
  });

  it('gives long ladders as much time per clue as short ones', () => {
    for (const topicId of ['people', 'films']) {
      const round = start(topicId);
      expect(clueLadderMode.deadline(round), topicId).toBe(20_000);
      clueLadderMode.timeout!(round, 20_000);
      expect(clueLadderMode.deadline(round), topicId).toBe(40_000);
    }
  });

  it('only sends the clues that have been reached', () => {
    const round = start('countries');
    const view = clueLadderMode.view(round);
    if (view.kind !== 'blur') throw new Error('Expected a clue round');
    expect(view.clues).toHaveLength(1);
    expect(JSON.stringify(view.clues)).not.toContain(round.pictures[0].answerId + '.mp3');
  });

  it.each(['en', 'nb'] as const)('never names the country in its own text clues (%s)', (language) => {
    const topics = CLUE_TOPICS.filter((topic) => topic.id === 'countries' || topic.id === 'countries-hard');
    const leaks = topics.flatMap((topic) =>
      Array.from({ length: 20 }, (_, seed) => topic.buildPictures!(createSeededRng(seed + 1))).flat().flatMap((picture) => {
        const name = translateGameText(picture.answerLabel, language).toLowerCase();
        return picture.clues!.map((clue) => translateGameText(clue.text, language)).filter((text) => text.toLowerCase().includes(name));
      }),
    );
    expect(leaks).toEqual([]);
  });
});

describe('top 10', () => {
  it('every list has 10 distinct entries', () => {
    for (const list of TOP10_LISTS) {
      expect(list.entries.length, list.id).toBe(10);
      expect(new Set(list.entries.map((e) => e.id)).size, list.id).toBe(10);
    }
  });

});

describe('matching', () => {
  it('every topic builds three sets of six with one solution', () => {
    const matching = MODES.find((m) => m.id === 'matching')!;
    for (const topic of matching.topics) {
      for (let seed = 1; seed <= 30; seed++) {
        const round = matching.start(topic.id, { playerIds: PLAYERS, rng: createSeededRng(seed), now: 0, turnSeconds: 30 });
        const view = matching.view(round);
        if (view.kind !== 'matching') throw new Error('expected a matching view');
        expect(view.total, topic.id).toBe(3);
        expect(new Set(view.right).size, topic.id).toBe(6);
      }
    }
  });

  it('scores one point per correct pair', () => {
    const matching = MODES.find((m) => m.id === 'matching')!;
    const round = matching.start('elements', { playerIds: ['p1', 'p2'], rng: createSeededRng(1), now: 0, turnSeconds: 30 });
    const solution = (round as unknown as { questions: { solution: number[] }[] }).questions[0].solution;
    const swapped = [solution[1], solution[0], ...solution.slice(2)];
    matching.act(round, 'p1', { type: 'match', pairs: solution }, 1);
    expect(() => matching.act(round, 'p2', { type: 'match', pairs: [0, 0, 1, 2, 3, 4] }, 2)).toThrow(RuleError);
    matching.act(round, 'p2', { type: 'match', pairs: swapped }, 2);
    expect(matching.metrics(round)).toEqual({ p1: 6, p2: 4 });
  });
});

describe('country data', () => {
  it('has a highest point for every UN member', () => {
    expect(COUNTRIES.filter((c) => c.unMember && c.stats.highestPoint === undefined).map((c) => c.name)).toEqual([]);
  });
});

describe('where and when', () => {
  it('gives up to 5 points each for place and year', () => {
    const wall = { label: 'Berlin Wall falls', latlng: [52.516, 13.377] as [number, number], radiusKm: 5, year: 1989 };
    expect(scorePinYear(wall, { latlng: [52.52, 13.38], year: 1989 }, 'world')).toBe(10);
    expect(scorePinYear(wall, { latlng: [48.14, 11.58], year: 1991 }, 'world')).toBe(7);
    expect(scorePinYear(wall, { latlng: [40.4, -3.7], year: 1960 }, 'world')).toBe(1);
    const rome = { label: 'Rome founded', latlng: [41.893, 12.483] as [number, number], radiusKm: 10, year: -753 };
    expect(scorePinYear(rome, { latlng: [41.9, 12.5], year: -700 }, 'world')).toBe(9);
  });

  it('keeps an unlocked pin when time runs out, with or without a year', () => {
    const round = whereWhenMode.start(WHERE_WHEN_TOPICS[0].id, { playerIds: ['p1', 'p2', 'p3'], rng: createSeededRng(1), now: 0, turnSeconds: 30, language: 'en' });
    const event = round.questions[0];
    const [lat, lng] = event.latlng;
    whereWhenMode.act(round, 'p1', { type: 'pinYear', lat, lng, year: null, draft: true }, 1);
    whereWhenMode.act(round, 'p2', { type: 'pinYear', lat, lng, year: event.year, draft: true }, 1);
    expect(() => whereWhenMode.act(round, 'p3', { type: 'pinYear', lat, lng, year: null }, 1)).toThrow(RuleError);
    whereWhenMode.timeout(round, 30_000);
    expect(round.scores).toEqual({ p1: 5, p2: 10, p3: 0 });
  });

  it('every topic has enough events', () => {
    for (const topic of WHERE_WHEN_TOPICS) expect(topic.events.length, topic.id).toBeGreaterThanOrEqual(15);
  });
});

describe('pointless', () => {
  it('scores published participant frequencies, including real zeroes, and keeps answers private until reveal', () => {
    const round = pointlessMode.start('survey-nature', { playerIds: ['p1', 'p2', 'p3', 'p4'], rng: createSeededRng(1), now: 0, turnSeconds: 30, language: 'nb' });
    const animal = round.questions.find((question) => question.id === 'animal')!;
    round.questions[0] = animal;
    pointlessMode.act(round, 'p1', { type: 'answer', text: 'oter' }, 1);
    pointlessMode.act(round, 'p2', { type: 'answer', text: 'katt' }, 1);
    pointlessMode.act(round, 'p3', { type: 'answer', text: 'bjørn' }, 1);
    const pending = pointlessMode.view(round);
    expect(pending.kind === 'pointless' && pending.reveal).toBeNull();
    expect(JSON.stringify(pending)).not.toContain('oter');
    expect(() => pointlessMode.act(round, 'p1', { type: 'answer', text: 'hund' }, 2)).toThrow('already answered');
    pointlessMode.act(round, 'p4', { type: 'answer', text: 'not-an-animal-xyz' }, 2);
    const revealed = pointlessMode.view(round);
    if (revealed.kind !== 'pointless' || !revealed.reveal) throw new Error('Expected survey reveal');
    expect(revealed.sampleSize).toBe(20);
    expect(revealed.reveal.answers.p1).toMatchObject({ label: 'Oter', score: 0, points: 101 });
    expect(revealed.reveal.answers.p2).toMatchObject({ label: 'Katt', score: 100, points: 1 });
    expect(revealed.reveal.answers.p3).toMatchObject({ label: 'Bjørn', score: 15, points: 86 });
    expect(revealed.reveal.answers.p4).toMatchObject({ text: 'not-an-animal-xyz', label: null, score: null, points: 0 });
    expect(pointlessMode.metrics(round)).toEqual({ p1: 101, p2: 1, p3: 86, p4: 0 });
    expect(pointlessMode.highlights!(round)).toEqual([expect.objectContaining({ playerId: 'p1', title: 'Pointless!' })]);
  });

  it('retains the study counts when spelling variants and complete valid lists are adapted', () => {
    const questions = SURVEY_TOPICS.flatMap((topic) => topic.questions);
    const elements = questions.find((question) => question.id === 'chemical element')!;
    const primes = questions.find((question) => question.id === 'prime number')!;
    expect(elements.answers.find((answer) => answer.id === 'Oxygen')?.named).toBe(15);
    expect(elements.answers.find((answer) => answer.id === 'Germanium')?.named).toBe(0);
    expect(elements.answers.find((answer) => answer.id === 'Livermorium')?.named).toBe(1);
    expect(matchAnswer('Ununhexium', elements.answers)).toBe('Livermorium');
    expect(primes.answers.find((answer) => answer.id === '23')?.named).toBe(13);
    expect(primes.answers.find((answer) => answer.id === '43')?.named).toBe(6);
  });

  it('does not turn a non-prime numeric answer into a different prime through fuzzy matching', () => {
    const round = pointlessMode.start('survey-science', { playerIds: ['p1', 'p2', 'p3', 'p4'], rng: createSeededRng(1), now: 0, turnSeconds: 30 });
    round.questions[0] = round.questions.find((question) => question.id === 'prime number')!;
    pointlessMode.act(round, 'p1', { type: 'answer', text: '1' }, 1);
    pointlessMode.act(round, 'p2', { type: 'answer', text: '11' }, 1);
    pointlessMode.act(round, 'p3', { type: 'answer', text: '111' }, 1);
    pointlessMode.act(round, 'p4', { type: 'answer', text: '97' }, 1);
    const view = pointlessMode.view(round);
    if (view.kind !== 'pointless' || !view.reveal) throw new Error('Expected prime number reveal');
    expect(view.reveal.answers.p1).toMatchObject({ label: null, points: 0 });
    expect(view.reveal.answers.p2).toMatchObject({ label: '11', score: 80, points: 21 });
    expect(view.reveal.answers.p3).toMatchObject({ label: null, points: 0 });
    expect(view.reveal.answers.p4).toMatchObject({ label: '97', score: 0, points: 101 });
  });

  it('lets bots pick a listed answer without exposing the answer list in the view', () => {
    const round = pointlessMode.start('survey-food', { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 });
    const view = pointlessMode.view(round);
    if (view.kind !== 'pointless') throw new Error('Expected survey question');
    const action = chooseRandomAction(view, createSeededRng(2));
    if (!action || action.type !== 'answer') throw new Error('Expected a bot answer');
    expect(matchAnswer(action.text, round.questions[0].answers)).not.toBeNull();
    expect(JSON.stringify(view)).not.toContain(action.text);
  });

  it('accepts each displayed Norwegian answer without assigning it to another entry', () => {
    for (const question of SURVEY_TOPICS.flatMap((topic) => topic.questions)) {
      for (const answer of question.answers) {
        expect(matchAnswer(translateGameText(answer.labelNb, 'nb'), question.answers), `${question.id}/${answer.id}`).toBe(answer.id);
        for (const alias of answer.names) expect(matchAnswer(alias, question.answers), `${question.id}/${alias}`).toBe(answer.id);
      }
    }
  });

  it('has unique ids and page views for nearly every answer', () => {
    const views = pointlessViews as Record<string, Record<string, number>>;
    const questions = POINTLESS_TOPICS.flatMap((t) => t.questions);
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
    for (const q of questions) {
      expect(new Set(q.answers.map((a) => a.id)).size, q.id).toBe(q.answers.length);
      const known = q.answers.filter((a) => (views[q.id]?.[a.id] ?? 0) > 0).length;
      expect(known / q.answers.length, q.id).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('accepts a surname only when one answer has it', () => {
    const questions = POINTLESS_TOPICS.flatMap((t) => t.questions);
    const ballonDor = questions.find((q) => q.id === 'ballonDor')!.answers;
    const f1 = questions.find((q) => q.id === 'f1Champions')!.answers;
    expect(matchAnswer('Owen', ballonDor)).toBe('Michael Owen');
    expect(matchAnswer('Van Basten', ballonDor)).toBe('Marco van Basten');
    expect(matchAnswer('Ronaldo', ballonDor)).toBe('Ronaldo');
    expect(matchAnswer('Hill', f1)).toBeNull();
  });
});

describe('wikidata content', () => {
  it('every fetched list and topic is large, distinct and in the past', () => {
    for (const list of [...WIKIDATA_TIMELINE_LISTS, ...WIKIDATA_MEASURE_LISTS]) {
      expect(new Set(list.items.map((i) => i.value)).size, list.id).toBeGreaterThanOrEqual(25);
      expect(new Set(list.items.map((i) => i.label)).size, list.id).toBe(list.items.length);
    }
    for (const list of WIKIDATA_TIMELINE_LISTS) for (const item of list.items) expect(item.value, item.label).toBeLessThanOrEqual(2025);
    for (const topic of WIKIDATA_CLOSEST_TOPICS) expect(topic.questions.length, topic.id).toBeGreaterThanOrEqual(30);
  });
});

describe('music', () => {
  it('splits featured artists and cleans titles', () => {
    expect(findLeadArtist('Kygo feat. Conrad Sewell')).toBe('Kygo');
    expect(findLeadArtist('Louis Prima & His Orchestra')).toBe('Louis Prima');
    expect(cleanSongTitle('Firestone (Radio Edit)')).toBe('Firestone');
  });

  it('every song topic has plenty of distinct songs', () => {
    for (const topic of SONG_NAME_TOPICS) expect(topic.buildPrompts(createSeededRng(1)).length, topic.id).toBeGreaterThanOrEqual(40);
    for (const list of SONG_TIMELINE_LISTS) expect(new Set(list.items.map((i) => i.value)).size, list.id).toBeGreaterThanOrEqual(15);
  });

  it('accepts the lead artist for a featured song', () => {
    const topic = SONG_NAME_TOPICS.find((t) => t.id === 'songArtist-all')!;
    const prompt = topic.buildPrompts(createSeededRng(3)).find((p) => / feat\.? /i.test(p.answerLabel));
    if (!prompt) return;
    const lead = findLeadArtist(prompt.answerLabel.split(' – ')[1]);
    expect(matchAnswer(lead, topic.universe)).toBe(prompt.answerId);
  });

  it('accepts any one credited artist', () => {
    expect(listArtists('Eminem / Dr. Dre / 50 Cent')).toEqual(['Eminem', 'Dr. Dre', '50 Cent']);
    const topic = SONG_NAME_TOPICS.find((t) => t.id === 'songArtist-all')!;
    for (const prompt of topic.buildPrompts(createSeededRng(3)).filter((p) => p.acceptedIds!.length > 1)) {
      const artists = listArtists(prompt.answerLabel.split(' – ').slice(1).join(' – '));
      for (const artist of artists) expect(prompt.acceptedIds, `${artist} in ${prompt.answerLabel}`).toContain(matchAnswer(artist, topic.universe));
    }
  });
});

describe('host override', () => {
  const start = (topicId = 'flags') => nameItMode.start(topicId, { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 });

  it('counts a misspelled typed answer once the answer is shown', () => {
    const round = start();
    for (const id of PLAYERS) nameItMode.act(round, id, { type: 'answer', text: 'xyzzy' }, 1);
    nameItMode.accept!(round, 'p1', 2);
    expect(nameItMode.metrics(round)).toEqual({ p1: 1, p2: 0, p3: 0 });
    expect(nameItMode.appealable!(round).map((a) => a.playerId)).toEqual(['p2', 'p3']);
    expect(() => nameItMode.accept!(round, 'p1', 3)).toThrow(RuleError);
  });

  it('puts an eliminated player back in a take-turns list', () => {
    const round = listRaceMode.start(listRaceMode.topics[0].id, { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 });
    listRaceMode.act(round, 'p1', { type: 'answer', text: 'xyzzy' }, 1);
    listRaceMode.timeout(round, 30_000);
    listRaceMode.accept!(round, 'p1', 31_000);
    expect(listRaceMode.metrics(round).p1).toBe(1);
    const view = listRaceMode.view(round);
    if (view.kind !== 'typed') throw new Error('expected a list view');
    expect(view.turn.eliminated).toEqual([]);
    expect(view.turn.deadline).toBe(61_000);
  });
});

describe('map pin', () => {
  it('treats every pin inside the place area as equally good', () => {
    const tokyo = { label: 'Tokyo', latlng: [35.69, 139.692] as [number, number], radiusKm: 40 };
    expect(measurePinErrorKm([35.6, 139.8], tokyo)).toBe(0);
    expect(measurePinErrorKm([35.69, 139.692], tokyo)).toBe(0);
    expect(Math.round(measurePinErrorKm([34.69, 135.5], tokyo))).toBe(Math.round(measureDistanceKm([34.69, 135.5], tokyo.latlng) - 40));
  });
});
