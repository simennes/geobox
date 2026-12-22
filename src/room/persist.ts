/**
 * Turns game state into JSON and back. Round data holds live references to modes, topics and
 * rule functions, so those are stored by id and looked up again when the state is restored.
 */
import { COUNTRY_NAMES } from '../game/content/countries';
import type { GameState } from '../game/rules';
import { MODES } from '../game/modes';

/** Randomness passed into the rules; round data may keep a reference to it. */
export const rng = () => Math.random();

let refs: { toKey: Map<unknown, string>; fromKey: Map<string, unknown> } | null = null;

function listRefs() {
  if (refs) return refs;
  const toKey = new Map<unknown, string>();
  const fromKey = new Map<string, unknown>();
  const add = (key: string, value: unknown) => {
    toKey.set(value, key);
    fromKey.set(key, value);
  };
  add('rng', rng);
  // toPublicState recognises the country list by identity.
  add('countryNames', COUNTRY_NAMES);
  for (const mode of MODES) {
    add(mode.id, mode);
    for (const [key, value] of Object.entries(mode.persistent ?? {})) add(`${mode.id}/${key}`, value);
  }
  return (refs = { toKey, fromKey });
}

const TAGS = ['$ref', '$same', '$set', '$map', '$num', '$undefined'];

/** `seen` numbers objects in visiting order, so one object held in two places stays one object. */
function encode(value: unknown, path: string, seen: Map<object, number>): unknown {
  const key = listRefs().toKey.get(value);
  if (key !== undefined) return { $ref: key };
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : { $num: String(value) };
  if (value === undefined) return { $undefined: true };
  if (typeof value !== 'object') throw new Error(`Cannot persist ${typeof value} at ${path}`);
  const index = seen.get(value);
  if (index !== undefined) return { $same: index };
  seen.set(value, seen.size);
  const child = (item: unknown, name: string | number) => encode(item, `${path}.${name}`, seen);
  if (Array.isArray(value)) return value.map(child);
  if (value instanceof Set) return { $set: [...value].map(child) };
  if (value instanceof Map) return { $map: [...value].map(([k, v], i) => [child(k, i), child(v, i)]) };
  if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
    throw new Error(`Cannot persist a class instance at ${path}`);
  }
  const result: Record<string, unknown> = {};
  for (const [name, item] of Object.entries(value)) {
    if (item !== undefined) result[name] = child(item, name);
  }
  return result;
}

function decode(value: unknown, seen: unknown[]): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const array: unknown[] = [];
    seen.push(array);
    for (const item of value) array.push(decode(item, seen));
    return array;
  }
  const entries = Object.entries(value);
  if (entries.length === 1 && TAGS.includes(entries[0][0])) {
    const [tag, item] = entries[0];
    if (tag === '$set') {
      const set = new Set();
      seen.push(set);
      for (const entry of item as unknown[]) set.add(decode(entry, seen));
      return set;
    }
    if (tag === '$map') {
      const map = new Map();
      seen.push(map);
      for (const [k, v] of item as [unknown, unknown][]) map.set(decode(k, seen), decode(v, seen));
      return map;
    }
    if (tag === '$same') return seen[item as number];
    if (tag === '$num') return Number(item);
    if (tag === '$undefined') return undefined;
    const found = listRefs().fromKey.get(item as string);
    if (found === undefined) throw new Error(`Unknown saved reference ${String(item)}`);
    return found;
  }
  const object: Record<string, unknown> = {};
  seen.push(object);
  for (const [name, item] of entries) object[name] = decode(item, seen);
  return object;
}

export const encodeState = (state: GameState): unknown => encode(state, 'state', new Map());

export const decodeState = (saved: unknown): GameState => decode(saved, []) as GameState;
