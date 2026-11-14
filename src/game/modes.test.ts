import { describe, expect, it } from 'vitest';
import { chooseRandomAction, listActingPlayerIds } from './bots';
import type { Mode } from './mode';
import { MODES } from './modes';
import { findExampleAnswer, gridMode } from './modes/grid';
import { LETTER_TOPICS, LIST_TOPICS } from './modes/listRace';
import { measureDistanceKm, measurePinErrorKm } from './modes/map';
import { COUNTRIES, COUNTRY_BY_CODE } from './content/countries';
import { TOP10_LISTS } from './content/top10';
import { WHERE_WHEN_TOPICS } from './content/whereWhen';
import { scorePinYear } from './modes/whereWhen';
import { pointsForPointlessScore, scoreAnswersByViews } from './modes/pointless';
import { POINTLESS_TOPICS } from './content/pointless';
import pointlessViews from '../content/pointless.json';
import { cleanSongTitle, findLeadArtist, listArtists, SONG_NAME_TOPICS, SONG_TIMELINE_LISTS } from './content/songs';
import { WIKIDATA_CLOSEST_TOPICS, WIKIDATA_MEASURE_LISTS, WIKIDATA_TIMELINE_LISTS } from './content/wikidata';
import { matchAnswer } from '../shared/answers';
import { createSeededRng, RuleError } from './util';
import { nameItMode } from './modes/nameIt';
import { translateGameText, type GameLanguage } from '../shared/i18n';
import norwegian from '../shared/nb.json';

const PLAYERS = ['p1', 'p2', 'p3'];

describe('Norwegian letter rules', () => {
  it('uses Norwegian country spellings for grid name conditions', () => {
    const checkedRules = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const round = gridMode.start('letters', { playerIds: PLAYERS, rng: createSeededRng(seed), now: 0, turnSeconds: 30, language: 'nb' });
      for (const condition of [...round.rows, ...round.columns]) {
        if (!['firstLetter', 'nameShape'].includes(condition.group)) continue;
        checkedRules.add(condition.group === 'firstLetter' ? 'firstLetter' : condition.label);
        for (const country of COUNTRIES) {
          const name = translateGameText(country.name, 'nb');
          const expected = condition.group === 'firstLetter' ? name.startsWith(condition.label.at(-1)!)
            : condition.label === 'Name ends in "-ia"' ? name.endsWith('ia')
            : condition.label === 'Name has 6 letters or fewer' ? name.replace(/[^\p{L}]/gu, '').length <= 6
            : name.trim().includes(' ');
          expect(condition.test(country, round.language), `${condition.label}: ${name}`).toBe(expected);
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
        if (view.kind !== 'grid') throw new Error('expected a grid view');
        expect(view.columns.length, `${topic.id}/${seed}`).toBe(4);
        expect(view.turnsEach).toBe(2);
      }
    }
  });

  it('neighbour chain warns instead of failing for a neighbour outside the area', () => {
    const chain = MODES.find((m) => m.id === 'neighbourChain')!;
    const round = chain.start('europe', { playerIds: PLAYERS, rng: createSeededRng(1), now: 0, turnSeconds: 30 }) as { current: unknown };
    round.current = COUNTRY_BY_CODE.get('ru');
    const before = chain.view(round);
    if (!('turn' in before)) throw new Error('expected a turn view');
    const active = before.turn.activePlayerId!;
    expect(() => chain.act(round, active, { type: 'answer', text: 'China' }, 1)).toThrow('not in Europe');
    const after = chain.view(round);
    if (!('turn' in after)) throw new Error('expected a turn view');
    expect(after.turn.eliminated).not.toContain(active);
    expect(after.turn.activePlayerId).toBe(active);
  });

  it('grid ends once every player has had the same number of turns', () => {
    const grid = MODES.find((m) => m.id === 'grid')!;
    const players = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
    const round = grid.start('general', { playerIds: players, rng: createSeededRng(3), now: 0, turnSeconds: 30 });
    const view = grid.view(round);
    if (view.kind !== 'grid') throw new Error('expected a grid view');
    let now = 0;
    for (let turn = 0; turn < players.length * view.turnsEach; turn++) {
      expect(grid.isFinished(round)).toBe(false);
      const current = grid.view(round);
      if (current.kind !== 'grid') throw new Error('expected a grid view');
      const cell = current.cells.findIndex((c) => !c);
      const answer = findExampleAnswer(round as Parameters<typeof findExampleAnswer>[0], cell)!.name;
      grid.act(round, current.turn.activePlayerId!, { type: 'answer', text: answer, cell }, (now += 1000));
    }
    expect(grid.isFinished(round)).toBe(true);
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

describe('top 10', () => {
  it('every list has 10 distinct entries', () => {
    for (const list of TOP10_LISTS) {
      expect(list.entries.length, list.id).toBe(10);
      expect(new Set(list.entries.map((e) => e.id)).size, list.id).toBe(10);
    }
  });

  it('scores lower ranks higher and knocks out after two misses', () => {
    const top10 = MODES.find((m) => m.id === 'top10')!;
    const round = top10.start('mountains', { playerIds: ['p1', 'p2'], rng: createSeededRng(1), now: 0, turnSeconds: 30 });
    top10.act(round, 'p1', { type: 'answer', text: 'Annapurna' }, 1);
    top10.act(round, 'p2', { type: 'answer', text: 'Everest' }, 2);
    top10.act(round, 'p1', { type: 'answer', text: 'Mont Blanc' }, 3);
    top10.act(round, 'p2', { type: 'answer', text: 'Everest' }, 4);
    top10.act(round, 'p1', { type: 'answer', text: 'Denali' }, 5);
    expect(top10.metrics(round)).toEqual({ p1: 4, p2: 1 });
    const view = top10.view(round);
    if (view.kind !== 'top10') throw new Error('expected a top 10 view');
    expect(view.turn.eliminated).toEqual(['p1']);
    expect(view.lives).toEqual({ p1: 0, p2: 1 });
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

describe('where and when', () => {
  it('gives up to 3 points each for place and year', () => {
    const wall = { label: 'Berlin Wall falls', latlng: [52.516, 13.377] as [number, number], radiusKm: 5, year: 1989 };
    expect(scorePinYear(wall, { latlng: [52.52, 13.38], year: 1989 }, 'world')).toBe(6);
    expect(scorePinYear(wall, { latlng: [48.14, 11.58], year: 1991 }, 'world')).toBe(3);
    expect(scorePinYear(wall, { latlng: [40.4, -3.7], year: 1960 }, 'world')).toBe(0);
    const rome = { label: 'Rome founded', latlng: [41.893, 12.483] as [number, number], radiusKm: 10, year: -753 };
    expect(scorePinYear(rome, { latlng: [41.9, 12.5], year: -700 }, 'world')).toBe(4);
  });

  it('every topic has enough events', () => {
    for (const topic of WHERE_WHEN_TOPICS) expect(topic.events.length, topic.id).toBeGreaterThanOrEqual(15);
  });
});

describe('pointless', () => {
  it('scores answers from 0 (least viewed) to 100 (most viewed)', () => {
    const question = { id: 'q', prompt: 'p', answers: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, names: [id], titles: [id] })) };
    const scored = scoreAnswersByViews(question, { a: 10, b: 500, c: 50, d: 9000 });
    expect(scored.answers.map((a) => [a.id, a.score])).toEqual([['e', 0], ['a', 25], ['c', 50], ['b', 75], ['d', 100]]);
    expect(pointsForPointlessScore(0)).toBe(5);
    expect(pointsForPointlessScore(25)).toBe(4);
    expect(pointsForPointlessScore(100)).toBe(1);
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

describe('map pin', () => {
  it('treats every pin inside the place area as equally good', () => {
    const tokyo = { label: 'Tokyo', latlng: [35.69, 139.692] as [number, number], radiusKm: 40 };
    expect(measurePinErrorKm([35.6, 139.8], tokyo)).toBe(0);
    expect(measurePinErrorKm([35.69, 139.692], tokyo)).toBe(0);
    expect(Math.round(measurePinErrorKm([34.69, 135.5], tokyo))).toBe(Math.round(measureDistanceKm([34.69, 135.5], tokyo.latlng) - 40));
  });
});
