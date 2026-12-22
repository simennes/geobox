/**
 * The WebSocket protocol between screens/phones and a lobby at `/ws/:code`.
 * The client first sends `{ auth }`; the server replies `{ ready }` or `{ error }`.
 * After that, events carry an `id` when the sender wants an `{ ack }` back.
 */
export type ClientMessage =
  | { auth: { hostToken?: string } }
  | { e: string; a: unknown[]; id?: number };

export type ServerMessage =
  | { ready: true }
  | { error: string }
  | { ack: number; a: unknown }
  | { e: string; a: unknown };

export const WS_PATH = '/ws/';
/** Sent as plain text so Cloudflare can answer without waking the lobby. */
export const PING = 'ping';
export const PONG = 'pong';
export const PING_INTERVAL_MS = 25_000;
/** A connection that has not pinged for this long is dropped, e.g. a phone that went to sleep. */
export const STALE_AFTER_MS = 90_000;
export const MAX_MESSAGE_BYTES = 16 * 1024;
export const MAX_MESSAGES_PER_SECOND = 120;
export const MAX_CONNECTIONS_PER_LOBBY = 100;
export const LOBBY_IDLE_MS = 2 * 60 * 60 * 1000;

/** Parses a client message, or returns null if it is malformed. */
export function parseClientMessage(data: string): ClientMessage | null {
  let message: unknown;
  try {
    message = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof message !== 'object' || message === null) return null;
  const m = message as Record<string, unknown>;
  if ('auth' in m) {
    const auth = m.auth as { hostToken?: unknown } | null;
    return { auth: { hostToken: typeof auth?.hostToken === 'string' ? auth.hostToken : undefined } };
  }
  if (typeof m.e !== 'string' || !Array.isArray(m.a) || (m.id !== undefined && !Number.isSafeInteger(m.id))) return null;
  return { e: m.e, a: m.a, id: m.id as number | undefined };
}

/** Counts messages in one-second windows. Returns false once the limit is exceeded. */
export function createRateLimiter(limit = MAX_MESSAGES_PER_SECOND): () => boolean {
  let windowStarted = 0;
  let count = 0;
  return () => {
    if (Date.now() - windowStarted >= 1000) {
      windowStarted = Date.now();
      count = 0;
    }
    return ++count <= limit;
  };
}
