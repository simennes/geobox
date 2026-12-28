import type { CategoryId, MapMark, MapRegionId, PartyMapView } from '../../shared/types';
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
import { listSitePlaces } from '../content/sites';
import { US_STATES } from '../content/places';
import { COUNTRY_SET_BY_ID } from '../content/sets';
import type { Mode } from '../mode';
import { addPartyPlayer, advancePartyRound, createPartyRound, finishPartyRound, recordPartyAnswer, revealPartyAnswers, settlePartyReveal, toPartyView, type PartyRound } from './party';
import { RuleError, sample, shuffle, type Rng } from '../util';
import { addScoredPlayer, advanceAfterReveal, advanceSimultaneousRound, createSimultaneousRound, lockSimultaneousDrafts, recordSimultaneousAnswer, recordSimultaneousDraft, type SimultaneousRound } from './simultaneous';
import { withoutNorwegian } from '../international';
import { getCountryLevel, withinDifficulty } from '../difficulty';

const MIN_FIND_POOL = 10;
const MIN_PIN_POOL = 15;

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
    id: 'usStates',
    title: 'US states',
    region: 'usa',
    question: 'Find this state',
    buildTargets: (rng) => shuffle(US_STATE_NAMES, rng).map((name) => ({ id: name, prompt: name })),
  },
];

interface FindRound {
  topic: FindTopic;
  selectable: string[];
  targets: FindTarget[];
  current: FindTarget;
  found: MapMark[];
  /** Marks shown only during the reveal. */
  revealMarks: MapMark[];
  party: PartyRound<string>;
}

function revealFindAnswers(round: FindRound): void {
  if (round.party.stage !== 'answer') return;
  const target = round.current;
  revealPartyAnswers(round.party, (id) => ({ correct: id === target.id, text: labelMapId(id) }), { label: labelMapId(target.id), display: '' });
  const finders = Object.keys(round.party.answers).filter((playerId) => round.party.answers[playerId] === target.id);
  if (finders.length > 0) round.found.push({ id: target.id, state: 'correct', playerId: finders.length === 1 ? finders[0] : undefined });
  else round.revealMarks.push({ id: target.id, state: 'answer' });
  for (const [playerId, id] of Object.entries(round.party.answers)) {
    if (id !== target.id && !round.revealMarks.some((m) => m.id === id)) round.revealMarks.push({ id, state: 'wrong', playerId });
  }
  settlePartyReveal(round.party, round.targets.length === 0);
}

export const findOnMapMode: Mode<FindRound> = {
  id: 'findOnMap',
  name: 'Find on map',
  description: 'Everyone taps the place on the map at once. A wrong tap knocks you out.',
  metricLabel: 'places found',
  turnSecondsFactor: MAP_TURN_FACTOR,
  topics: FIND_TOPICS.map((t) => ({ id: t.id, title: t.title })),
  persistent: Object.fromEntries(FIND_TOPICS.map((t) => [t.id, t])),
  start(topicId, ctx) {
    const topic = FIND_TOPICS.find((t) => t.id === topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const all = topic.buildTargets(ctx.rng);
    // US states share names with countries, such as Georgia, so they are not levelled.
    const targets = withinDifficulty(all, (t) => (topic.id === 'usStates' ? undefined : getCountryLevel(t.id)), ctx.difficulty, MIN_FIND_POOL);
    const current = targets.pop();
    if (!current) throw new RuleError('Not enough places for this round');
    return { topic, selectable: listSelectableIds(topic.region), targets, current, found: [], revealMarks: [], party: createPartyRound(ctx) };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'tapRegion') throw new RuleError('Tap the map');
    if (!round.selectable.includes(action.id)) throw new RuleError('Tap a highlighted area');
    recordPartyAnswer(round.party, playerId, action.id, now, () => revealFindAnswers(round));
  },
  timeout: (round) => revealFindAnswers(round),
  deadline: (round) => round.party.deadline,
  advance(round, now) {
    advancePartyRound(round.party, now);
    if (round.party.stage !== 'answer') return;
    round.revealMarks = [];
    round.current = round.targets.pop()!;
  },
  isFinished: (round) => round.party.stage === 'done',
  finish: (round) => finishPartyRound(round.party),
  addPlayer: (round, playerId) => addPartyPlayer(round.party, playerId),
  metrics: (round) => round.party.scores,
  view(round): PartyMapView {
    return {
      kind: 'partyMap',
      ...toPartyView(round.party),
      region: round.topic.region,
      question: round.topic.question,
      prompt: { text: round.current.prompt },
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
  selectable: string[];
  safe: Set<string>;
  marks: MapMark[];
  party: PartyRound<string>;
}

function revealMinefield(round: MinefieldRound): void {
  if (round.party.stage !== 'answer') return;
  revealPartyAnswers(round.party, (id) => ({ correct: round.safe.has(id), text: labelMapId(id) }));
  const tappers = new Map<string, string[]>();
  for (const [playerId, id] of Object.entries(round.party.answers)) tappers.set(id, [...(tappers.get(id) ?? []), playerId]);
  for (const [id, players] of tappers) {
    round.marks.push({ id, state: round.safe.has(id) ? 'correct' : 'mine', playerId: players.length === 1 ? players[0] : undefined });
  }
  settlePartyReveal(round.party, round.marks.filter((m) => m.state === 'correct').length === round.safe.size);
}

export const minefieldMode: Mode<MinefieldRound> = {
  id: 'minefield',
  name: 'Minefield',
  description: 'Everyone taps a country that fits at once. Tap a mine and you are out.',
  metricLabel: 'safe taps',
  turnSecondsFactor: MAP_TURN_FACTOR,
  topics: MINEFIELD_TOPICS.map((t) => ({ id: t.id, title: t.title, theme: t.theme, category: t.category })),
  persistent: Object.fromEntries(MINEFIELD_TOPICS.map((t) => [t.id, t])),
  start(topicId, ctx) {
    const topic = MINEFIELD_TOPICS.find((t) => t.id === topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const countries = listRegionCountries(topic.region);
    return {
      topic,
      selectable: countries.map((c) => c.code),
      safe: new Set(countries.filter(topic.isSafe).map((c) => c.code)),
      marks: [],
      party: createPartyRound(ctx),
    };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'tapRegion') throw new RuleError('Tap the map');
    if (!round.selectable.includes(action.id)) throw new RuleError('Tap a highlighted country');
    if (round.marks.some((m) => m.id === action.id)) throw new RuleError('Already tapped');
    recordPartyAnswer(round.party, playerId, action.id, now, () => revealMinefield(round));
  },
  timeout: (round) => revealMinefield(round),
  deadline: (round) => round.party.deadline,
  advance: (round, now) => advancePartyRound(round.party, now),
  isFinished: (round) => round.party.stage === 'done',
  finish: (round) => finishPartyRound(round.party),
  addPlayer: (round, playerId) => addPartyPlayer(round.party, playerId),
  metrics: (round) => round.party.scores,
  view(round): PartyMapView {
    const revealing = round.party.closing || round.party.stage === 'done';
    const tapped = new Set(round.marks.map((m) => m.id));
    const missed: MapMark[] = revealing ? [...round.safe].filter((id) => !tapped.has(id)).map((id) => ({ id, state: 'answer' })) : [];
    return {
      kind: 'partyMap',
      ...toPartyView(round.party),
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
  COUNTRIES_WITH_CAPITAL.filter((c) => c.capitalLatLng && filter(c)).map((c) => ({ label: `${c.capital}, ${c.name}`, latlng: c.capitalLatLng!, radiusKm: CAPITAL_RADIUS_KM, level: getCountryLevel(c.code) }));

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
  { id: 'heritageSites', title: 'World Heritage', category: 'history', region: 'world', places: () => listSitePlaces('heritage') },
  { id: 'castles', title: 'Castles', category: 'history', region: 'world', places: () => listSitePlaces('castles') },
  { id: 'volcanoes', title: 'Volcanoes', region: 'world', places: () => listSitePlaces('volcanoes') },
  { id: 'nationalParks', title: 'National parks', region: 'world', places: () => listSitePlaces('parks') },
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
  persistent: Object.fromEntries(PIN_TOPICS.map((t) => [t.id, t])),
  start(topicId, ctx) {
    const topic = PIN_TOPICS.find((t) => t.id === topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const places = withoutNorwegian(topic.places(), (p) => `${p.label} ${p.question ?? ''}`, ctx.international, PINS_PER_ROUND);
    return { ...createSimultaneousRound<MapPlace, [number, number]>(sample(withinDifficulty(places, (p) => p.level, ctx.difficulty, MIN_PIN_POOL), PINS_PER_ROUND, ctx.rng), ctx), topic };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'pin') throw new RuleError('Drop a pin');
    if (action.draft) recordSimultaneousDraft(round, playerId, [action.lat, action.lng], now);
    else recordSimultaneousAnswer(round, playerId, [action.lat, action.lng], now, scorePinQuestion);
  },
  timeout(round, now) {
    lockSimultaneousDrafts(round);
    advanceSimultaneousRound(round, now, scorePinQuestion);
  },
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
