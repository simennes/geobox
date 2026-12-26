import { WHERE_WHEN_TOPICS, type WhereWhenEvent } from '../content/whereWhen';
import type { Mode } from '../mode';
import { RuleError, sample } from '../util';
import { measurePinErrorKm } from './map';
import { addScoredPlayer, advanceAfterReveal, advanceSimultaneousRound, createSimultaneousRound, lockSimultaneousDrafts, recordSimultaneousAnswer, recordSimultaneousDraft, type SimultaneousRound } from './simultaneous';
import { withoutNorwegian } from '../international';

const EVENTS_PER_ROUND = 5;
/** Distances (km) that earn 2 and 1 points; Norway is a smaller map. */
const PLACE_TIERS_KM = { world: [150, 750], norway: [30, 150] } as const;

interface PinYear {
  latlng: [number, number];
  /** Missing when time ran out before the player typed one. */
  year: number | null;
}

type WhereWhenRound = SimultaneousRound<WhereWhenEvent, PinYear> & { topicId: string; region: 'world' | 'norway' };

const TOPIC_BY_ID = new Map(WHERE_WHEN_TOPICS.map((t) => [t.id, t]));

const displayYear = (year: number) => (year < 0 ? `${-year} BC` : String(year));

/** Older events are fuzzier, so their year tolerance is wider. */
function findYearToleranceFor(year: number): number {
  if (year >= 1900) return 2;
  if (year >= 1800) return 5;
  if (year >= 1500) return 15;
  return 50;
}

export function scorePinYear(event: WhereWhenEvent, answer: PinYear, region: 'world' | 'norway'): number {
  const [near, far] = PLACE_TIERS_KM[region];
  const km = measurePinErrorKm(answer.latlng, event);
  const placePoints = km === 0 ? 3 : km <= near ? 2 : km <= far ? 1 : 0;
  if (answer.year === null) return placePoints;
  const off = Math.abs(answer.year - event.year);
  const tolerance = findYearToleranceFor(event.year);
  const yearPoints = off === 0 ? 3 : off <= tolerance ? 2 : off <= tolerance * 4 ? 1 : 0;
  return placePoints + yearPoints;
}

function scoreEvent(round: SimultaneousRound<WhereWhenEvent, PinYear>): void {
  const event = round.questions[round.index];
  const region = (round as WhereWhenRound).region;
  let best: { id: string; points: number } | null = null;
  for (const [id, answer] of Object.entries(round.answers)) {
    const points = scorePinYear(event, answer, region);
    round.scores[id] += points;
    if (!best || points > best.points) best = { id, points };
  }
  if (best && best.points >= 4) {
    round.highlights.push({ title: 'Time traveller', playerId: best.id, detail: `${best.points} points for ${event.label} (${displayYear(event.year)})`, score: best.points });
  }
}

export const whereWhenMode: Mode<WhereWhenRound> = {
  id: 'whereWhen',
  name: 'Where and when',
  description: 'Pin where it happened and guess the year. Up to 3 points for each.',
  metricLabel: 'points',
  turnSecondsFactor: 2,
  topics: WHERE_WHEN_TOPICS.map((t) => ({ id: t.id, title: t.title, category: t.category })),
  start(topicId, ctx) {
    const topic = TOPIC_BY_ID.get(topicId);
    if (!topic) throw new RuleError('Unknown topic');
    const region = topic.region === 'norway' ? 'norway' : 'world';
    return { ...createSimultaneousRound<WhereWhenEvent, PinYear>(sample(withoutNorwegian(topic.events, (e) => e.label, ctx.international, EVENTS_PER_ROUND), EVENTS_PER_ROUND, ctx.rng), ctx), topicId, region };
  },
  act(round, playerId, action, now) {
    if (action.type !== 'pinYear') throw new RuleError('Drop a pin and pick a year');
    const answer: PinYear = { latlng: [action.lat, action.lng], year: action.year };
    if (action.draft) return recordSimultaneousDraft(round, playerId, answer, now);
    if (answer.year === null) throw new RuleError('Drop a pin and pick a year');
    recordSimultaneousAnswer(round, playerId, answer, now, scoreEvent);
  },
  timeout(round, now) {
    lockSimultaneousDrafts(round);
    advanceSimultaneousRound(round, now, scoreEvent);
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
    const event = round.questions[round.index];
    return {
      kind: 'whereWhen',
      region: round.region,
      index: round.index,
      total: round.questions.length,
      prompt: event.label,
      deadline: round.deadline,
      answered: Object.keys(round.answers),
      scores: round.scores,
      reveal:
        round.stage === 'answer'
          ? null
          : {
              target: event.latlng,
              radiusKm: event.radiusKm,
              year: event.year,
              pins: Object.fromEntries(
                Object.entries(round.answers).map(([id, a]) => [
                  id,
                  { latlng: a.latlng, year: a.year, km: Math.round(measurePinErrorKm(a.latlng, event)), points: scorePinYear(event, a, round.region) },
                ]),
              ),
            },
    };
  },
};
