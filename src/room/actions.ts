/** Validation of untrusted input from phones. */
import type { MapViewport, PlayerAction } from '../shared/events';

export const MAX_TEXT_LENGTH = 100;

export function sanitizeAction(input: unknown): PlayerAction | null {
  if (typeof input !== 'object' || input === null) return null;
  const a = input as Record<string, unknown>;
  const isInteger = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
  switch (a.type) {
    case 'place':
      return isInteger(a.slot) ? { type: 'place', slot: a.slot, ...(a.draft === true && { draft: true }) } : null;
    case 'answer':
      if (typeof a.text !== 'string') return null;
      if (a.cell !== undefined && !isInteger(a.cell)) return null;
      return { type: 'answer', text: a.text.slice(0, MAX_TEXT_LENGTH), cell: a.cell as number | undefined };
    case 'pick':
      return isInteger(a.index) ? { type: 'pick', index: a.index } : null;
    case 'choose':
      return isInteger(a.index) ? { type: 'choose', index: a.index } : null;
    case 'match':
      return Array.isArray(a.pairs) && a.pairs.length <= 12 && a.pairs.every(isInteger) ? { type: 'match', pairs: a.pairs } : null;
    case 'guess':
      return typeof a.value === 'number' && Number.isFinite(a.value) ? { type: 'guess', value: a.value } : null;
    case 'pin': {
      const isCoordinate = (v: unknown, limit: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;
      return isCoordinate(a.lat, 90) && isCoordinate(a.lng, 180) ? { type: 'pin', lat: a.lat, lng: a.lng, ...(a.draft === true && { draft: true }) } : null;
    }
    case 'pinYear': {
      const isCoordinate = (v: unknown, limit: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;
      const draft = a.draft === true;
      const year = isInteger(a.year) && a.year >= -5000 && a.year <= 2100 ? a.year : null;
      if (!isCoordinate(a.lat, 90) || !isCoordinate(a.lng, 180) || (year === null && !draft)) return null;
      return { type: 'pinYear', lat: a.lat, lng: a.lng, year, ...(draft && { draft }) };
    }
    case 'tapRegion':
      return typeof a.id === 'string' && a.id.length <= MAX_TEXT_LENGTH ? { type: 'tapRegion', id: a.id } : null;
    case 'bid':
      return isInteger(a.amount) ? { type: 'bid', amount: a.amount } : null;
    case 'pass':
      return { type: 'pass' };
    case 'buzz':
      return { type: 'buzz' };
    default:
      return null;
  }
}

export function sanitizeMapViewport(input: unknown): MapViewport | null {
  if (typeof input !== 'object' || input === null) return null;
  const v = input as Record<string, unknown>;
  const isBounded = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  if (!isBounded(v.k, 1, 64) || !isBounded(v.x, -100_000, 100_000) || !isBounded(v.y, -100_000, 100_000)) return null;
  const selected = typeof v.selected === 'string' && v.selected.length <= MAX_TEXT_LENGTH ? v.selected : null;
  return { k: v.k, x: v.x, y: v.y, selected };
}
