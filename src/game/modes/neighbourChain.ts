import { matchAnswer } from '../../shared/answers';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_ENTRIES, COUNTRY_NAMES, type Country } from '../content/countries';
import type { Mode } from '../mode';
import { addTurnPlayer, assertActivePlayer, createTurns, endTurnPause, endTurns, noteTurnEvent, recordTurnResult, toTurnView, type Turns } from '../turns';
import { pickRandom, RuleError, type Rng } from '../util';

const CHAIN_TOPICS = [
  { id: 'world', title: 'World', continents: null },
  { id: 'europe', title: 'Europe', continents: ['Europe'] },
  { id: 'africa', title: 'Africa', continents: ['Africa'] },
  { id: 'asia', title: 'Asia', continents: ['Asia'] },
  { id: 'americas', title: 'The Americas', continents: ['North America', 'South America'] },
  { id: 'eurasia', title: 'Europe and Asia', continents: ['Europe', 'Asia'] },
  { id: 'africaAsia', title: 'Africa and Asia', continents: ['Africa', 'Asia'] },
];

interface ChainRound {
  turns: Turns;
  areaName: string;
  pool: Set<string>;
  used: Set<string>;
  current: Country;
  chain: { code: string; playerId: string | null }[];
}

function listOpenNeighbours(round: Pick<ChainRound, 'pool' | 'used'>, country: Country): string[] {
  return country.borders.filter((b) => round.pool.has(b) && !round.used.has(b));
}

/** Picks a new country that still has unused neighbours, or null if the map is exhausted. */
function pickStartCountry(round: Pick<ChainRound, 'pool' | 'used'>, rng: Rng): Country | null {
  const candidates = [...round.pool]
    .filter((code) => !round.used.has(code))
    .map((code) => COUNTRY_BY_CODE.get(code)!)
    .filter((c) => listOpenNeighbours(round, c).length >= 1);
  return candidates.length > 0 ? pickRandom(candidates, rng) : null;
}

function restartIfStuck(round: ChainRound, rng: Rng): void {
  if (round.turns.over || listOpenNeighbours(round, round.current).length > 0) return;
  const next = pickStartCountry(round, rng);
  if (!next) return endTurns(round.turns);
  round.used.add(next.code);
  round.current = next;
  round.chain.push({ code: next.code, playerId: null });
  const last = round.turns.lastEvent;
  const note = `Dead end! New start: ${next.name}`;
  noteTurnEvent(round.turns, last?.playerId ?? round.turns.order[round.turns.index], last?.correct ?? true, last ? `${last.text}. ${note}` : note);
}

function submitNeighbour(round: ChainRound, text: string | null, now: number, rng: Rng): void {
  const code = text === null ? null : matchAnswer(text, COUNTRY_ENTRIES);
  const country = code ? COUNTRY_BY_CODE.get(code) : undefined;
  if (country && !round.pool.has(country.code) && round.current.borders.includes(country.code)) {
    throw new RuleError(`${country.name} is not in ${round.areaName}. Try another neighbour`);
  }
  const playerId = round.turns.order[round.turns.index];
  const correct = !!country && round.pool.has(country.code) && !round.used.has(country.code) && round.current.borders.includes(country.code);
  let shown = country?.name ?? `"${text}"`;
  if (text === null) shown = "Time's up";
  else if (country && round.used.has(country.code)) shown = `${shown} was already used`;
  else if (!correct) shown = `${shown} does not border ${round.current.name}`;
  if (correct) {
    round.used.add(country.code);
    round.current = country;
    round.chain.push({ code: country.code, playerId });
  }
  const isLastPlayer = round.turns.order.filter((id) => !round.turns.eliminated.includes(id)).length === 1;
  // Possible answers are only shown when the round ends, so they don't hand the next player a free answer.
  const possible = listOpenNeighbours(round, round.current).map((b) => COUNTRY_BY_CODE.get(b)!.name);
  const answer = !correct && isLastPlayer ? `Could have been ${possible.slice(0, 4).join(', ')}` : undefined;
  recordTurnResult(round.turns, correct, shown, now, answer);
  restartIfStuck(round, rng);
}

interface ChainRoundWithRng extends ChainRound {
  rng: Rng;
}

export const neighbourChainMode: Mode<ChainRoundWithRng> = {
  id: 'neighbourChain',
  name: 'Neighbour chain',
  description: 'Name a country that borders the last one. A wrong or repeated answer knocks you out.',
  metricLabel: 'links added',
  turnSecondsFactor: 1.5,
  topics: CHAIN_TOPICS.map((t) => ({ id: t.id, title: t.title, theme: `neighbourChain-${t.id}` })),
  start(topicId, ctx) {
    const topic = CHAIN_TOPICS.find((t) => t.id === topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const pool = new Set(COUNTRIES.filter((c) => !topic.continents || topic.continents.includes(c.continent)).map((c) => c.code));
    const used = new Set<string>();
    const first = pickStartCountry({ pool, used }, ctx.rng)!;
    used.add(first.code);
    return { turns: createTurns(ctx.playerIds, ctx.now, ctx.turnSeconds), areaName: topic.title, pool, used, current: first, chain: [{ code: first.code, playerId: null }], rng: ctx.rng };
  },
  act(round, playerId, action, now) {
    assertActivePlayer(round.turns, playerId);
    if (action.type !== 'answer' || typeof action.text !== 'string') throw new RuleError('Type a country');
    submitNeighbour(round, action.text.slice(0, 100), now, round.rng);
  },
  timeout(round, now) {
    if (!endTurnPause(round.turns, now) && !round.turns.over) submitNeighbour(round, null, now, round.rng);
  },
  deadline: (round) => round.turns.deadline,
  isFinished: (round) => round.turns.over,
  finish: (round) => endTurns(round.turns),
  addPlayer: (round, playerId) => addTurnPlayer(round.turns, playerId),
  metrics: (round) => round.turns.correct,
  view(round) {
    return {
      kind: 'typed',
      turn: toTurnView(round.turns),
      question: `Name a country that borders ${round.current.name}`,
      prompt: { text: round.current.name, flagCode: round.current.code },
      suggestions: COUNTRY_NAMES,
      given: round.chain.map((link) => ({ label: COUNTRY_BY_CODE.get(link.code)!.name, playerId: link.playerId ?? '', flagCode: link.code })),
      total: null,
    };
  },
};
