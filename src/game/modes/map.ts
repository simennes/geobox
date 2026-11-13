import type { CategoryId, MapMark, MapRegionId } from '../../shared/types';
import { COUNTRIES_WITH_CAPITAL, COUNTRY_BY_CODE, isWellKnownCountry, speaksLanguage, type Country } from '../content/countries';
import {
  HISTORIC_EVENTS,
  ISLANDS,
  LAKES_AND_WATERFALLS,
  listRegionCountries,
  MOUNTAINS,
  NORWEGIAN_FJORDS,
  NORWEGIAN_ISLANDS,
  NORWEGIAN_LAKES,
  NORWEGIAN_LANDMARKS,
  NORWEGIAN_PLACES,
  NORWEGIAN_TOWNS,
  SPORTS_VENUES,
  US_CITIES,
  WORLD_CITIES,
  WORLD_LANDMARKS,
  type MapPlace,
} from '../content/mapPlaces';
import { US_STATES } from '../content/places';
import { COUNTRY_SET_BY_ID } from '../content/sets';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, isTurnPaused, recordTurnResult, toTurnView, type Turns } from '../turns';
import { RuleError, sample, shuffle, type Rng } from '../util';
import { addScoredPlayer, advanceAfterReveal, advanceSimultaneousRound, createSimultaneousRound, recordSimultaneousAnswer, type SimultaneousRound } from './simultaneous';

const MAP_TURN_FACTOR = 1.5;
const US_STATE_NAMES = US_STATES.map((s) => s.name);

function listSelectableIds(region: MapRegionId): string[] {
  return region === 'usa' ? US_STATE_NAMES : listRegionCountries(region).map((c) => c.code);
}

function labelMapId(id: string): string {
  return COUNTRY_BY_CODE.get(id)?.name ?? id;
}

// ---------------------------------------------------------------- Find on map

interface FindTarget {
  id: string;
  prompt: string;
}

interface FindTopic {
  id: string;
  title: string;
  region: MapRegionId;
  question: string;
  buildTargets(rng: Rng): FindTarget[];
}

const findCountries = (id: string, title: string, region: MapRegionId, filter: (c: Country) => boolean = () => true): FindTopic => ({
  id,
  title,
  region,
  question: 'Find this country',
  buildTargets: (rng) =>
    shuffle(
      listRegionCountries(region).filter(filter),
      rng,
    ).map((c) => ({ id: c.code, prompt: c.name })),
});

const FIND_TOPICS: FindTopic[] = [
  findCountries('europe', 'Europe', 'europe'),
  findCountries('africa', 'Africa', 'africa'),
  findCountries('asia', 'Asia', 'asia'),
  findCountries('americas', 'The Americas', 'americas'),
  findCountries('world', 'World', 'world', isWellKnownCountry),
  {
    id: 'capitals',
    title: 'Capitals',
    region: 'world',
    question: 'Which country has this capital? Tap it',
    buildTargets: (rng) =>
      shuffle(
        COUNTRIES_WITH_CAPITAL.filter((c) => c.onMap && isWellKnownCountry(c)),
        rng,
      ).map((c) => ({ id: c.code, prompt: c.capital! })),
  },
  {
    id: 'europeanCapitals',
    title: 'European capitals',
    region: 'europe',
    question: 'Which country has this capital? Tap it',
    buildTargets: (rng) =>
      shuffle(
        COUNTRIES_WITH_CAPITAL.filter((c) => listRegionCountries('europe').some((r) => r.code === c.code)),
        rng,
      ).map((c) => ({ id: c.code, prompt: c.capital! })),
  },
  {
    id: 'norwegianNames',
    title: 'Countries in Norwegian',
    region: 'world',
    question: 'Find this country (Norwegian name)',
    buildTargets: (rng) =>
      shuffle(
        listRegionCountries('world').filter((c) => isWellKnownCountry(c) && c.nameNb && c.nameNb !== c.name),
        rng,
      ).map((c) => ({ id: c.code, prompt: c.nameNb })),
  },
  {
    id: 'usStates',
    title: 'US states',
    region: 'usa',
    question: 'Find this state',
    buildTargets: (rng) => shuffle(US_STATE_NAMES, rng).map((name) => ({ id: name, prompt: name })),
  },
];

interface FindRound {
  topic: FindTopic;
  turns: Turns;
  selectable: string[];
  targets: FindTarget[];
  current: FindTarget | null;
  found: MapMark[];
  /** Marks shown only during the reveal pause. */
  revealMarks: MapMark[];
}

function drawNextTarget(round: FindRound): void {
  round.revealMarks = [];
  round.current = round.targets.pop() ?? null;
  if (!round.current) endTurns(round.turns);
}

function tapForTarget(round: FindRound, playerId: string, id: string | null, now: number): void {
  const target = round.current!;
  const correct = id === target.id;
  if (correct) round.found.push({ id, state: 'correct', playerId });
  else {
    round.revealMarks = [{ id: target.id, state: 'answer' }];
    if (id) round.revealMarks.push({ id, state: 'wrong', playerId });
  }
  const text = correct ? labelMapId(target.id) : id ? `That was ${labelMapId(id)}` : "Time's up";
  recordTurnResult(round.turns, correct, text, now, correct ? undefined : labelMapId(target.id));
  if (!isTurnPaused(round.turns)) drawNextTarget(round);
}

export const findOnMapMode: Mode<FindRound> = {
  id: 'findOnMap',
  name: 'Find on map',
  description: 'Take turns tapping the place on the map. A wrong tap knocks you out.',
  metricLabel: 'places found',
  turnSecondsFactor: MAP_TURN_FACTOR,
  topics: FIND_TOPICS.map((t) => ({ id: t.id, title: t.title })),
  start(topicId, ctx) {
    const topic = FIND_TOPICS.find((t) => t.id === topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const targets = topic.buildTargets(ctx.rng);
    return {
      topic,
      turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds),
      selectable: listSelectableIds(topic.region),
      targets,
      current: targets.pop() ?? null,
      found: [],
      revealMarks: [],
    };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (action.type !== 'tapRegion') throw new RuleError('Tap the map');
    if (!round.selectable.includes(action.id)) throw new RuleError('Tap a highlighted area');
    tapForTarget(round, playerId, action.id, now);
  },
  timeout(round, now) {
    if (endTurnPause(round.turns, now)) {
      if (!round.turns.over) drawNextTarget(round);
    } else if (round.current) tapForTarget(round, round.turns.order[round.turns.index], null, now);
  },
  deadline: (round) => round.turns.deadline,
  isFinished: (round) => round.turns.over,
  finish: (round) => endTurns(round.turns),
  addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
  metrics: (round) => round.turns.correct,
  view(round) {
    return {
      kind: 'map',
      turn: toTurnView(round.turns),
      region: round.topic.region,
      question: round.topic.question,
      prompt: round.current ? { text: round.current.prompt } : null,
      marks: [...round.found, ...round.revealMarks],
      selectable: round.selectable,
    };
  },
};

// ---------------------------------------------------------------- Minefield

interface MinefieldTopic {
  id: string;
  title: string;
  theme: string;
  category?: CategoryId;
  region: MapRegionId;
  question: string;
  isSafe: (c: Country) => boolean;
}

function minefieldFromSet(setId: string, region: MapRegionId): MinefieldTopic {
  const set = COUNTRY_SET_BY_ID.get(setId)!;
  const codes = new Set(set.codes);
  return { id: `${setId}-${region}`, title: set.description, theme: setId, category: set.category, region, question: `Tap a country ${set.memberPhrase}`, isSafe: (c) => codes.has(c.code) };
}

const minefieldFromLanguage = (language: string, title: string, region: MapRegionId, theme = language.toLowerCase()): MinefieldTopic => ({
  id: `${language.toLowerCase()}-${region}`,
  title,
  theme,
  region,
  question: `Tap a country where ${language} is official`,
  isSafe: (c) => speaksLanguage(c, language),
});

const MINEFIELD_TOPICS: MinefieldTopic[] = [
  minefieldFromSet('nato', 'europe'),
  minefieldFromSet('eu', 'europe'),
  minefieldFromSet('euro', 'europe'),
  minefieldFromSet('schengen', 'europe'),
  minefieldFromSet('monarchy', 'europe'),
  minefieldFromSet('eurovision', 'europe'),
  minefieldFromSet('commonwealth', 'africa'),
  minefieldFromSet('g20', 'world'),
  minefieldFromSet('opec', 'world'),
  minefieldFromSet('driveLeft', 'world'),
  minefieldFromSet('worldCup', 'world'),
  minefieldFromLanguage('French', 'French-speaking Africa', 'africa'),
  minefieldFromLanguage('English', 'English-speaking Africa', 'africa', 'english-africa'),
  minefieldFromLanguage('Spanish', 'Spanish-speaking Americas', 'americas'),
  minefieldFromLanguage('Arabic', 'Arabic-speaking countries', 'world'),
  minefieldFromLanguage('Portuguese', 'Portuguese-speaking countries', 'world'),
];

interface MinefieldRound {
  topic: MinefieldTopic;
  turns: Turns;
  selectable: string[];
  safe: Set<string>;
  marks: MapMark[];
}

function tapMinefield(round: MinefieldRound, playerId: string, id: string | null, now: number): void {
  const correct = id !== null && round.safe.has(id);
  if (id) round.marks.push({ id, state: correct ? 'correct' : 'mine', playerId });
  const text = id === null ? "Time's up" : correct ? labelMapId(id) : `${labelMapId(id)} is a mine`;
  recordTurnResult(round.turns, correct, text, now);
  if (round.marks.filter((m) => m.state === 'correct').length === round.safe.size) endTurns(round.turns);
}

export const minefieldMode: Mode<MinefieldRound> = {
  id: 'minefield',
  name: 'Minefield',
  description: 'Take turns tapping countries that fit. Tap a mine and you are out.',
  metricLabel: 'safe taps',
  turnSecondsFactor: MAP_TURN_FACTOR,
  topics: MINEFIELD_TOPICS.map((t) => ({ id: t.id, title: t.title, theme: t.theme, category: t.category })),
  start(topicId, ctx) {
    const topic = MINEFIELD_TOPICS.find((t) => t.id === topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const countries = listRegionCountries(topic.region);
    return {
      topic,
      turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds),
      selectable: countries.map((c) => c.code),
      safe: new Set(countries.filter(topic.isSafe).map((c) => c.code)),
      marks: [],
    };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (action.type !== 'tapRegion') throw new RuleError('Tap the map');
    if (!round.selectable.includes(action.id)) throw new RuleError('Tap a highlighted country');
    if (round.marks.some((m) => m.id === action.id)) throw new RuleError('Already tapped');
    tapMinefield(round, playerId, action.id, now);
  },
  timeout(round, now) {
    if (!endTurnPause(round.turns, now) && !round.turns.over) tapMinefield(round, round.turns.order[round.turns.index], null, now);
  },
  deadline: (round) => round.turns.deadline,
  isFinished: (round) => round.turns.over,
  finish: (round) => endTurns(round.turns),
  addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
  metrics: (round) => round.turns.correct,
  view(round) {
    const revealing = round.turns.over || round.turns.closing;
    const tapped = new Set(round.marks.map((m) => m.id));
    const missed: MapMark[] = revealing ? [...round.safe].filter((id) => !tapped.has(id)).map((id) => ({ id, state: 'answer' })) : [];
    return {
      kind: 'map',
      turn: toTurnView(round.turns),
      region: round.topic.region,
      question: round.topic.question,
      prompt: null,
      marks: [...round.marks, ...missed],
      selectable: round.selectable,
    };
  },
  missed: (round) => [...round.safe].filter((id) => !round.marks.some((m) => m.id === id)).map(labelMapId),
};

// ---------------------------------------------------------------- Map pin

const PINS_PER_ROUND = 5;
const CAPITAL_RADIUS_KM = 8;
const EARTH_RADIUS_KM = 6371;

interface PinTopic {
  id: string;
  title: string;
  category?: CategoryId;
  region: MapRegionId;
  places: () => MapPlace[];
}

const capitalPlaces = (filter: (c: Country) => boolean) => () =>
  COUNTRIES_WITH_CAPITAL.filter((c) => c.capitalLatLng && filter(c)).map((c) => ({ label: `${c.capital}, ${c.name}`, latlng: c.capitalLatLng!, radiusKm: CAPITAL_RADIUS_KM }));

const PIN_TOPICS: PinTopic[] = [
  { id: 'europeanCapitals', title: 'European capitals', region: 'europe', places: capitalPlaces((c) => c.continent === 'Europe' && c.code !== 'ru') },
  { id: 'worldCapitals', title: 'World capitals', region: 'world', places: capitalPlaces(isWellKnownCountry) },
  { id: 'worldCities', title: 'Big cities', region: 'world', places: () => WORLD_CITIES },
  { id: 'landmarks', title: 'Landmarks', region: 'world', places: () => WORLD_LANDMARKS },
  { id: 'norway', title: 'Places in Norway', region: 'norway', places: () => NORWEGIAN_PLACES },
  { id: 'usCities', title: 'US cities', region: 'usa', places: () => US_CITIES },
  { id: 'mountains', title: 'Mountains', region: 'world', places: () => MOUNTAINS },
  { id: 'lakes', title: 'Lakes and waterfalls', region: 'world', places: () => LAKES_AND_WATERFALLS },
  { id: 'islands', title: 'Islands', region: 'world', places: () => ISLANDS },
  { id: 'norwegianTowns', title: 'Norwegian towns', region: 'norway', places: () => NORWEGIAN_TOWNS },
  { id: 'norwegianLandmarks', title: 'Norwegian landmarks', region: 'norway', places: () => NORWEGIAN_LANDMARKS },
  { id: 'norwegianIslands', title: 'Norwegian islands', region: 'norway', places: () => NORWEGIAN_ISLANDS },
  { id: 'norwegianLakes', title: 'Norwegian lakes', region: 'norway', places: () => NORWEGIAN_LAKES },
  { id: 'norwegianFjords', title: 'Norwegian fjords', region: 'norway', places: () => NORWEGIAN_FJORDS },
  { id: 'sportsVenues', title: 'Sports venues', category: 'sport', region: 'world', places: () => SPORTS_VENUES },
  { id: 'historicEvents', title: 'Where it happened', category: 'history', region: 'world', places: () => HISTORIC_EVENTS },
];

type PinRound = SimultaneousRound<MapPlace, [number, number]> & { topic: PinTopic };

export function measureDistanceKm(a: [number, number], b: [number, number]): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Distance to the edge of the place's area; anywhere inside it counts as 0. */
export function measurePinErrorKm(pin: [number, number], place: MapPlace): number {
  return Math.max(0, measureDistanceKm(pin, place.latlng) - place.radiusKm);
}

/** Each player gets a point for every player whose pin was further away. Missing pins count as furthest. */
function scorePinQuestion(round: SimultaneousRound<MapPlace, [number, number]>): void {
  const place = round.questions[round.index];
  const distanceOf = (id: string) => (id in round.answers ? measurePinErrorKm(round.answers[id], place) : Infinity);
  for (const id of round.playerIds) {
    if (!(id in round.answers)) continue;
    round.scores[id] += round.playerIds.filter((other) => distanceOf(other) > distanceOf(id)).length;
  }
  const [bestId] = Object.keys(round.answers).sort((a, b) => distanceOf(a) - distanceOf(b));
  if (bestId) {
    const km = Math.round(distanceOf(bestId));
    const detail = km === 0 ? `Spot on: ${place.label}` : `${km.toLocaleString('en-US').replace(/,/g, ' ')} km from ${place.label}`;
    round.highlights.push({ title: 'Best pin', playerId: bestId, detail, score: -km });
  }
}

export const mapPinMode: Mode<PinRound> = {
  id: 'mapPin',
  name: 'Map pin',
  description: 'Everyone drops a pin at once. Closest pin wins.',
  metricLabel: 'points',
  turnSecondsFactor: MAP_TURN_FACTOR,
  topics: PIN_TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  start(topicId, ctx) {
    const topic = PIN_TOPICS.find((t) => t.id === topicId);
    if (!topic) throw new RuleError('Unknown topic');
    return { ...createSimultaneousRound<MapPlace, [number, number]>(sample(topic.places(), PINS_PER_ROUND, ctx.rng), ctx), topic };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'pin') throw new RuleError('Drop a pin');
    recordSimultaneousAnswer(round, playerId, [action.lat, action.lng], now, scorePinQuestion);
  },
  timeout: (round, now) => advanceSimultaneousRound(round, now, scorePinQuestion),
  advance: advanceAfterReveal,
  deadline: (round) => round.deadline,
  isFinished: (round) => round.stage === 'done',
  addPlayer: addScoredPlayer,
  finish(round) {
    round.stage = 'done';
    round.deadline = null;
  },
  metrics: (round) => round.scores,
  highlights: (round) => round.highlights,
  view(round) {
    const place = round.questions[round.index];
    return {
      kind: 'mapPin',
      region: round.topic.region,
      index: round.index,
      total: round.questions.length,
      prompt: place.label,
      question: place.question ?? `Where is ${place.label}?`,
      deadline: round.deadline,
      answered: Object.keys(round.answers),
      scores: round.scores,
      reveal:
        round.stage === 'answer'
          ? null
          : {
              target: place.latlng,
              radiusKm: place.radiusKm,
              label: place.label,
              pins: Object.fromEntries(
                Object.entries(round.answers).map(([id, latlng]) => [id, { latlng, km: Math.round(measurePinErrorKm(latlng, place)) }]),
              ),
            },
    };
  },
};
