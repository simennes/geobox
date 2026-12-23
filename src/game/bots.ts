import type { PlayerAction } from '../shared/events';
import { translateGameText } from '../shared/i18n';
import type { RoundView } from '../shared/types';
import { COUNTRY_NAMES } from './content/countries';
import { SURVEY_TOPICS } from './content/pointlessSurvey';
import { shuffle, type Rng } from './util';

export const BOT_NAMES = ['Atlas', 'Mercator', 'Compass', 'Magellan', 'Sextant', 'Meridian', 'Polaris', 'Tundra'];
/** After a rejected answer a bot may stop trying and let its time run out, so it does not guess on and on. */
const BOT_GIVE_UP_CHANCE = 0.4;
const SURVEY_BY_PROMPT = new Map(SURVEY_TOPICS.flatMap((topic) => topic.questions).flatMap((question) => [
  [question.prompt, question] as const,
  [translateGameText(question.prompt, 'nb'), question] as const,
]));

/** A random but legal-looking move for the round; null when there is nothing to do. */
export function chooseRandomAction(view: RoundView, rng: Rng): PlayerAction | null {
  const pick = <T,>(items: readonly T[]) => items[Math.floor(rng() * items.length)];
  switch (view.kind) {
    case 'ranking':
    case 'partyRanking':
      return { type: 'place', slot: Math.floor(rng() * (view.line.length + 1)) };
    case 'typed':
      if (view.turn.lastEvent?.retry && rng() < BOT_GIVE_UP_CHANCE) return null;
      return { type: 'answer', text: pick(view.suggestions ?? COUNTRY_NAMES) };
    case 'nameIt':
      return view.reveal ? null : { type: 'answer', text: pick(view.suggestions?.length ? view.suggestions : COUNTRY_NAMES) };
    case 'pick':
    case 'partyPick': {
      const open = view.options.map((o, i) => (o.state === 'open' ? i : -1)).filter((i) => i >= 0);
      return open.length ? { type: 'pick', index: pick(open) } : null;
    }
    case 'grid':
    case 'partyGrid': {
      const blocked = view.kind === 'partyGrid' ? view.blocked : [];
      const empty = view.cells.map((c, i) => (c || blocked.includes(i) ? -1 : i)).filter((i) => i >= 0);
      const unused = view.suggestions.filter((name) => !view.cells.some((c) => c?.label === name));
      return empty.length ? { type: 'answer', text: pick(unused), cell: pick(empty) } : null;
    }
    case 'quiz':
      return view.reveal ? null : { type: 'choose', index: Math.floor(rng() * view.current.options.length) };
    case 'closest':
      return view.reveal ? null : { type: 'guess', value: Math.round(rng() * 10000) };
    case 'map':
    case 'partyMap': {
      const taken = new Set(view.marks.map((m) => m.id));
      const open = view.selectable.filter((id) => !taken.has(id));
      return open.length ? { type: 'tapRegion', id: pick(open) } : null;
    }
    case 'mapPin':
      return view.reveal ? null : { type: 'pin', lat: rng() * 120 - 60, lng: rng() * 300 - 150 };
    case 'hotCold':
      return { type: 'answer', text: pick(view.suggestions) };
    case 'bid':
      if (view.stage === 'proving' && view.turn.lastEvent?.retry && rng() < BOT_GIVE_UP_CHANCE) return null;
      if (view.stage === 'proving') return { type: 'answer', text: pick(view.suggestions ?? COUNTRY_NAMES) };
      return rng() < 0.4 && view.highBid ? { type: 'pass' } : { type: 'bid', amount: (view.highBid?.amount ?? 0) + 1 + Math.floor(rng() * 3) };
    case 'buzzer':
      if (view.stage === 'open') return { type: 'buzz' };
      return view.stage === 'answering' ? { type: 'answer', text: pick(view.suggestions ?? COUNTRY_NAMES) } : null;
    case 'blur':
      if (view.reveal) return null;
      return rng() < 0.5 ? { type: 'pass' } : { type: 'answer', text: pick(view.suggestions.length ? view.suggestions : COUNTRY_NAMES) };
    case 'top10':
    case 'partyTop10':
      return { type: 'answer', text: pick(view.suggestions ?? COUNTRY_NAMES) };
    case 'matching':
      return view.reveal ? null : { type: 'match', pairs: shuffle(view.left.map((_, i) => i), rng) };
    case 'whereWhen':
      return view.reveal ? null : { type: 'pinYear', lat: rng() * 120 - 50, lng: rng() * 340 - 170, year: Math.round(1000 + rng() * 1000) };
    case 'pointless': {
      if (view.reveal) return null;
      const question = SURVEY_BY_PROMPT.get(view.prompt);
      if (!question) throw new Error(`Unknown survey prompt: ${view.prompt}`);
      return { type: 'answer', text: pick(question.answers).names[0] };
    }
  }
}

/** The players who may act right now, out of playerIds. */
export function listActingPlayerIds(view: RoundView, playerIds: string[]): string[] {
  return listAllActingPlayerIds(view, playerIds).filter((id) => playerIds.includes(id));
}

function listAllActingPlayerIds(view: RoundView, playerIds: string[]): string[] {
  if (view.kind === 'partyGrid' || view.kind === 'partyRanking' || view.kind === 'partyTop10' || view.kind === 'partyPick' || view.kind === 'partyMap') {
    return view.reveal ? [] : view.order.filter((id) => !view.eliminated.includes(id) && !view.answered.includes(id));
  }
  if (view.kind === 'buzzer') {
    if (view.stage === 'answering') return view.buzzedBy ? [view.buzzedBy] : [];
    return view.stage === 'open' ? playerIds.filter((p) => !view.lockedOut.includes(p)) : [];
  }
  if (view.kind === 'blur' && view.reveal) return [];
  if ((view.kind === 'nameIt' || view.kind === 'pointless') && view.reveal) return [];
  if ('turn' in view) return view.turn.activePlayerId && !view.turn.paused ? [view.turn.activePlayerId] : [];
  return playerIds.filter((p) => !view.answered.includes(p));
}
