/** Limits lobby creation across all visitors: per network per quarter hour and in total. */
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './index';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_WINDOW = 20;
export const MAX_LOBBIES = 100;
/** Entries are released when a lobby is cleaned up; this is the fallback. */
const MAX_LOBBY_AGE_MS = 24 * 60 * 60 * 1000;

export class LobbyRegistry extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS lobbies (code TEXT PRIMARY KEY, created INTEGER NOT NULL)');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS attempts (client TEXT NOT NULL, at INTEGER NOT NULL)');
  }

  reserve(client: string): 'ok' | 'rate-limited' | 'full' {
    const { sql } = this.ctx.storage;
    const now = Date.now();
    sql.exec('DELETE FROM attempts WHERE at <= ?', now - WINDOW_MS);
    sql.exec('DELETE FROM lobbies WHERE created <= ?', now - MAX_LOBBY_AGE_MS);
    const attempts = sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM attempts WHERE client = ?', client).one().n;
    if (attempts >= MAX_PER_WINDOW) return 'rate-limited';
    sql.exec('INSERT INTO attempts (client, at) VALUES (?, ?)', client, now);
    if (sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM lobbies').one().n >= MAX_LOBBIES) return 'full';
    return 'ok';
  }

  add(code: string): void {
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO lobbies (code, created) VALUES (?, ?)', code, Date.now());
  }

  release(code: string): void {
    this.ctx.storage.sql.exec('DELETE FROM lobbies WHERE code = ?', code);
  }
}
