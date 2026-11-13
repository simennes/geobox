import { matchAnswer } from '../../shared/answers';
import type { HotColdGuess, MapRegionId } from '../../shared/types';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_ENTRIES, COUNTRY_NAMES, getCountryDifficulty, isCountryInContinentGroup, type Country } from '../content/countries';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, getActivePlayer, noteTurnEvent, toTurnView, type Turns } from '../turns';
import { RuleError, shuffle } from '../util';

const MYSTERIES_PER_ROUND = 3;
/** Each player gets this many guesses per mystery before it is revealed. */
const GUESSES_PER_PLAYER = 8;
const EARTH_RADIUS_KM = 6371;
/** Late players get the best clues, so early players earn points for each new closest guess too. */
const CLOSER_POINTS = 1;
const FIND_POINTS = 3;

interface HotColdTopic {
  id: string;
  title: string;
  region: MapRegionId;
  isCandidate(country: Country): boolean;
}

const HOT_COLD_TOPICS: HotColdTopic[] = [
  { id: 'world', title: 'Mystery country', region: 'world', isCandidate: (c) => getCountryDifficulty(c) !== 'hard' },
  { id: 'europe', title: 'Mystery country in Europe', region: 'europe', isCandidate: (c) => isCountryInContinentGroup(c.code, 'europe') },
  { id: 'africa', title: 'Mystery country in Africa', region: 'africa', isCandidate: (c) => isCountryInContinentGroup(c.code, 'africa') },
  { id: 'asia', title: 'Mystery country in Asia', region: 'asia', isCandidate: (c) => isCountryInContinentGroup(c.code, 'asia') },
  { id: 'americas', title: 'Mystery country in the Americas', region: 'americas', isCandidate: (c) => isCountryInContinentGroup(c.code, 'americas') },
  { id: 'hard', title: 'Obscure mystery country', region: 'world', isCandidate: (c) => getCountryDifficulty(c) === 'hard' },
];

const TOPIC_BY_ID = new Map(HOT_COLD_TOPICS.map((t) => [t.id, t]));

interface HotColdRound {
  topic: HotColdTopic;
  turns: Turns;
  mysteries: Country[];
  index: number;
  guesses: HotColdGuess[];
  /** Guesses and timeouts on the current mystery. */
  attempts: number;
  /** Set while the found or given-up mystery is shown. */
  revealed: { foundBy: string | null } | null;
}

export function measureDistanceKm([lat1, lng1]: [number, number], [lat2, lng2]: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a)));
}

function revealMystery(round: HotColdRound, foundBy: string | null): void {
  round.revealed = { foundBy };
  round.turns.paused = true;
  round.turns.deadline = null;
  round.turns.closing = round.index + 1 >= round.mysteries.length;
  round.turns.index = (round.index + 1) % round.turns.order.length;
}

function passTurn(round: HotColdRound, now: number): void {
  round.turns.index = (round.turns.index + 1) % round.turns.order.length;
  round.turns.deadline = now + round.turns.turnMs;
}

function submitGuess(round: HotColdRound, playerId: string, text: string | null, now: number): void {
  const mystery = round.mysteries[round.index];
  if (text === null) {
    noteTurnEvent(round.turns, playerId, false, "Time's up");
  } else {
    const code = matchAnswer(text, COUNTRY_ENTRIES);
    const country = code ? COUNTRY_BY_CODE.get(code) : undefined;
    if (!country) throw new RuleError(`"${text}" is not a country`);
    if (round.guesses.some((g) => g.code === code)) throw new RuleError(`${country.name} was already guessed`);
    if (code === mystery.code) {
      round.turns.correct[playerId] = (round.turns.correct[playerId] ?? 0) + FIND_POINTS;
      noteTurnEvent(round.turns, playerId, true, `${country.name} is right, +${FIND_POINTS}`);
      passTurn(round, now);
      revealMystery(round, playerId);
      return;
    }
    const km = measureDistanceKm(country.latlng, mystery.latlng);
    const neighbour = mystery.borders.includes(country.code);
    const closest = round.guesses.every((g) => km < g.km);
    if (closest) round.turns.correct[playerId] = (round.turns.correct[playerId] ?? 0) + CLOSER_POINTS;
    round.guesses.unshift({ code: country.code, label: country.name, playerId, km, neighbour });
    const distance = neighbour ? `${country.name}: neighbour!` : `${country.name}: ${km.toLocaleString('en')} km`;
    noteTurnEvent(round.turns, playerId, closest, closest ? `${distance} Closest yet, +${CLOSER_POINTS}` : distance);
  }
  passTurn(round, now);
  round.attempts++;
  if (round.attempts >= GUESSES_PER_PLAYER * round.turns.order.length) revealMystery(round, null);
}

export const hotColdMode: Mode<HotColdRound> = {
  id: 'hotCold',
  name: 'Hot or cold',
  description: `Take turns guessing the mystery country. Each guess shows how far off it is. A new closest guess scores ${CLOSER_POINTS}, finding it scores ${FIND_POINTS}.`,
  metricLabel: 'points',
  topics: HOT_COLD_TOPICS.map((t) => ({ id: t.id, title: t.title, theme: `hotCold-${t.id}` })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const mysteries = shuffle(
      COUNTRIES.filter((c) => c.onMap && topic.isCandidate(c)),
      ctx.rng,
    ).slice(0, MYSTERIES_PER_ROUND);
    return { topic, turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds), mysteries, index: 0, guesses: [], attempts: 0, revealed: null };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type a country');
    submitGuess(round, playerId, action.text.slice(0, 100), now);
  },
  timeout(round, now) {
    if (endTurnPause(round.turns, now)) {
      if (round.turns.over) return;
      round.index++;
      round.guesses = [];
      round.attempts = 0;
      round.revealed = null;
      return;
    }
    const playerId = getActivePlayer(round.turns);
    if (playerId) submitGuess(round, playerId, null, now);
  },
  deadline: (round) => round.turns.deadline,
  isFinished: (round) => round.turns.over,
  finish: (round) => endTurns(round.turns),
  addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
  metrics: (round) => round.turns.correct,
  view(round) {
    const mystery = round.mysteries[round.index];
    return {
      kind: 'hotCold',
      turn: toTurnView(round.turns),
      region: round.topic.region,
      question: 'Guess the mystery country',
      index: round.index,
      total: round.mysteries.length,
      guesses: round.guesses,
      answer: round.revealed && mystery ? { code: mystery.code, label: mystery.name, foundBy: round.revealed.foundBy } : null,
      suggestions: COUNTRY_NAMES,
    };
  },
};
