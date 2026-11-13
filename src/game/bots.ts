import type { PlayerAction } from '../shared/events';
import type { RoundView } from '../shared/types';
import { COUNTRY_NAMES } from './content/countries';
import { shuffle, type Rng } from './util';

export const BOT_NAMES = ['Atlas', 'Mercator', 'Compass', 'Magellan', 'Sextant', 'Meridian', 'Polaris', 'Tundra'];

/** A random but legal-looking move for the round; null when there is nothing to do. */
export function chooseRandomAction(view: RoundView, rng: Rng): PlayerAction | null {
  const pick = <T,>(items: readonly T[]) => items[Math.floor(rng() * items.length)];
  switch (view.kind) {
    case 'ranking':
      return { type: 'place', slot: Math.floor(rng() * (view.line.length + 1)) };
    case 'typed':
      return { type: 'answer', text: pick(view.suggestions ?? COUNTRY_NAMES) };
    case 'nameIt':
      return view.reveal ? null : { type: 'answer', text: pick(view.suggestions?.length ? view.suggestions : COUNTRY_NAMES) };
    case 'pick': {
      const open = view.options.map((o, i) => (o.state === 'open' ? i : -1)).filter((i) => i >= 0);
      return open.length ? { type: 'pick', index: pick(open) } : null;
    }
    case 'higherLower':
      return { type: 'higher', higher: rng() < 0.5 };
    case 'grid': {
      const empty = view.cells.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
      return { type: 'answer', text: pick(view.suggestions), cell: pick(empty) };
    }
    case 'quiz':
      return view.reveal ? null : { type: 'choose', index: Math.floor(rng() * view.current.options.length) };
    case 'closest':
      return view.reveal ? null : { type: 'guess', value: Math.round(rng() * 10000) };
    case 'map': {
      const taken = new Set(view.marks.map((m) => m.id));
      const open = view.selectable.filter((id) => !taken.has(id));
      return open.length ? { type: 'tapRegion', id: pick(open) } : null;
    }
    case 'mapPin':
      return view.reveal ? null : { type: 'pin', lat: rng() * 120 - 60, lng: rng() * 300 - 150 };
    case 'hotCold':
      return { type: 'answer', text: pick(view.suggestions) };
    case 'bid':
      if (view.stage === 'proving') return { type: 'answer', text: pick(view.suggestions ?? COUNTRY_NAMES) };
      return rng() < 0.4 && view.highBid ? { type: 'pass' } : { type: 'bid', amount: (view.highBid?.amount ?? 0) + 1 + Math.floor(rng() * 3) };
    case 'buzzer':
      if (view.stage === 'open') return { type: 'buzz' };
      return view.stage === 'answering' ? { type: 'answer', text: pick(view.suggestions ?? COUNTRY_NAMES) } : null;
    case 'blur':
      if (view.reveal) return null;
      return rng() < 0.5 ? { type: 'pass' } : { type: 'answer', text: pick(view.suggestions.length ? view.suggestions : COUNTRY_NAMES) };
    case 'top10':
      return { type: 'answer', text: pick(view.suggestions ?? COUNTRY_NAMES) };
    case 'matching':
      return view.reveal ? null : { type: 'match', pairs: shuffle(view.left.map((_, i) => i), rng) };
    case 'whereWhen':
      return view.reveal ? null : { type: 'pinYear', lat: rng() * 120 - 50, lng: rng() * 340 - 170, year: Math.round(1000 + rng() * 1000) };
    case 'pointless':
      return view.reveal ? null : { type: 'answer', text: pick(COUNTRY_NAMES) };
  }
}

/** The players who may act right now, out of playerIds. */
export function listActingPlayerIds(view: RoundView, playerIds: string[]): string[] {
  return listAllActingPlayerIds(view, playerIds).filter((id) => playerIds.includes(id));
}

function listAllActingPlayerIds(view: RoundView, playerIds: string[]): string[] {
  if (view.kind === 'buzzer') {
    if (view.stage === 'answering') return view.buzzedBy ? [view.buzzedBy] : [];
    return view.stage === 'open' ? playerIds.filter((p) => !view.lockedOut.includes(p)) : [];
  }
  if (view.kind === 'blur' && view.reveal) return [];
  if (view.kind === 'nameIt' && view.reveal) return [];
  if ('turn' in view) return view.turn.activePlayerId && !view.turn.paused ? [view.turn.activePlayerId] : [];
  return playerIds.filter((p) => !view.answered.includes(p));
}
