/** Lobbies for the Node server: local network play and the Render fallback. Held in memory. */
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import type { Express, Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import type { ServerToClientEvents } from '../shared/events';
import {
  createRateLimiter,
  LOBBY_IDLE_MS,
  MAX_CONNECTIONS_PER_LOBBY,
  MAX_MESSAGE_BYTES,
  parseClientMessage,
  PING,
  PONG,
  STALE_AFTER_MS,
  WS_PATH,
  type ServerMessage,
} from '../shared/protocol';
import { GameRoom, type RoomConnection } from '../room/room';
import { generateLobbyCode, hashToken, isHostToken, LOBBY_CODE_PATTERN, randomHex } from '../room/tokens';
import { renderJoinQr } from '../room/web';

export { LOBBY_CODE_PATTERN };

/** Connections that have not sent `auth` by then are closed. */
const AUTH_TIMEOUT_MS = 10_000;

export interface LobbyOptions {
  /** HTTPS origin of the public deployment, or null when running on the local network. */
  publicOrigin: string | null;
  /** Builds the join URL base for local play, where phones need the laptop's network address. */
  localJoinOrigin?: () => { origin: string; lanFound: boolean };
  maxLobbies?: number;
  /** Lobbies without any connected screen or phone for this long are removed. */
  idleMs?: number;
}

interface Lobby {
  code: string;
  hostTokenHash: string;
  room: GameRoom;
  connections: Set<NodeConnection>;
  timer: NodeJS.Timeout | undefined;
  lastActive: number;
}

class NodeConnection implements RoomConnection {
  isHost = false;
  playerId: string | null = null;
  ready = false;
  lastSeen = Date.now();

  constructor(readonly ws: WebSocket) {}

  write(message: ServerMessage): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  send<E extends keyof ServerToClientEvents>(event: E, payload: Parameters<ServerToClientEvents[E]>[0]): void {
    this.write({ e: event, a: payload });
  }
}

export function readPublicOrigin(environment: NodeJS.ProcessEnv): string | null {
  const publicUrl = environment.GEOBOX_PUBLIC_URL ?? environment.RENDER_EXTERNAL_URL;
  if (!publicUrl && environment.NODE_ENV !== 'production') return null;
  if (!publicUrl) throw new Error('Set GEOBOX_PUBLIC_URL for production');
  const parsed = new URL(publicUrl);
  const local = ['127.0.0.1', 'localhost'].includes(parsed.hostname);
  if ((!local && parsed.protocol !== 'https:') || !['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('GEOBOX_PUBLIC_URL must be an HTTPS origin (HTTP is allowed only on loopback for testing)');
  }
  return parsed.origin;
}

export class LobbyManager {
  private readonly lobbies = new Map<string, Lobby>();
  private readonly maxLobbies: number;
  private readonly idleMs: number;
  private readonly sweepTimer: NodeJS.Timeout;
  private readonly webSockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });

  constructor(private readonly options: LobbyOptions) {
    this.maxLobbies = options.maxLobbies ?? 100;
    this.idleMs = options.idleMs ?? LOBBY_IDLE_MS;
    this.sweepTimer = setInterval(() => this.sweep(), 30_000);
    this.sweepTimer.unref();
  }

  get size(): number {
    return this.lobbies.size;
  }

  async create(): Promise<{ code: string; hostToken: string } | null> {
    if (this.lobbies.size >= this.maxLobbies) this.sweep();
    const hostToken = randomHex(32);
    const hostTokenHash = await hashToken(hostToken);
    if (this.lobbies.size >= this.maxLobbies) return null;
    let code = generateLobbyCode();
    while (this.lobbies.has(code)) code = generateLobbyCode();
    const lobby: Lobby = {
      code,
      hostTokenHash,
      connections: new Set(),
      timer: undefined,
      lastActive: Date.now(),
      room: new GameRoom(
        {
          connections: () => [...lobby.connections].filter((c) => c.ready),
          changed: () => this.schedule(lobby),
        },
        { hosted: this.options.publicOrigin !== null },
      ),
    };
    this.lobbies.set(code, lobby);
    return { code, hostToken };
  }

  async isHost(code: string, token: unknown): Promise<boolean> {
    const lobby = this.lobbies.get(code);
    return !!lobby && isHostToken(token, lobby.hostTokenHash);
  }

  has(code: string): boolean {
    return this.lobbies.has(code);
  }

  private schedule(lobby: Lobby): void {
    clearTimeout(lobby.timer);
    const wakeAt = lobby.room.nextWakeAt();
    if (wakeAt === null) return;
    lobby.timer = setTimeout(() => {
      try {
        lobby.room.wake();
      } catch (error) {
        console.error(error);
      }
      // A timer may fire a moment early, so always reschedule.
      this.schedule(lobby);
    }, Math.max(0, wakeAt - Date.now()));
  }

  /** Drops silent connections and removes lobbies nobody has used for a while. */
  sweep(now = Date.now()): void {
    for (const lobby of this.lobbies.values()) {
      for (const connection of lobby.connections) {
        if (now - connection.lastSeen > STALE_AFTER_MS) connection.ws.terminate();
      }
      if (lobby.connections.size === 0 && now - lobby.lastActive >= this.idleMs) this.remove(lobby);
    }
  }

  private remove(lobby: Lobby): void {
    clearTimeout(lobby.timer);
    this.lobbies.delete(lobby.code);
  }

  close(): void {
    clearInterval(this.sweepTimer);
    for (const lobby of this.lobbies.values()) {
      for (const connection of lobby.connections) connection.ws.terminate();
      this.remove(lobby);
    }
    this.webSockets.close();
  }

  joinInfo(code: string): { code: string; joinUrl: string; lanFound: boolean; hosted: boolean } {
    const { origin, lanFound } = this.options.publicOrigin
      ? { origin: this.options.publicOrigin, lanFound: true }
      : this.options.localJoinOrigin?.() ?? { origin: 'http://127.0.0.1', lanFound: false };
    return { code, joinUrl: `${origin}/join/${code}`, lanFound, hosted: this.options.publicOrigin !== null };
  }

  /** Rejects requests from other sites; locally the page and API share whatever address the laptop was opened on. */
  private isSameOrigin(origin: string | undefined, host: string | undefined, protocol?: string): boolean {
    if (this.options.publicOrigin) return origin === this.options.publicOrigin;
    if (!origin || !host) return false;
    if (protocol) return origin === `${protocol}://${host}`;
    return origin === `http://${host}` || origin === `https://${host}`;
  }

  install(app: Express, server: HttpServer): void {
    const { publicOrigin } = this.options;
    if (publicOrigin) app.set('trust proxy', 1);
    const limitLobbyCreation = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false });

    app.post('/api/lobbies', limitLobbyCreation, async (request: Request, response) => {
      response.set('Cache-Control', 'no-store');
      if (!this.isSameOrigin(request.get('origin'), request.get('host'), request.protocol)) {
        response.status(403).json({ error: 'Invalid origin' });
        return;
      }
      const lobby = await this.create();
      if (!lobby) {
        response.status(503).json({ error: 'Too many lobbies are open. Try again later.' });
        return;
      }
      response.json(lobby);
    });

    app.get('/api/lobbies/:code/join-info', async (request, response) => {
      response.set('Cache-Control', 'no-store');
      const code = String(request.params.code).toUpperCase();
      if (!this.has(code)) {
        response.status(404).json({ error: 'Lobby not found' });
        return;
      }
      if (!(await this.isHost(code, request.get('x-host-token')))) {
        response.status(403).json({ error: 'Not the host' });
        return;
      }
      const info = this.joinInfo(code);
      response.json({ ...info, qrSvg: await renderJoinQr(info.joinUrl) });
    });

    server.on('upgrade', (request, socket, head) => this.upgrade(request, socket, head));
  }

  private upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    const { pathname } = new URL(request.url ?? '/', 'http://localhost');
    if (!pathname.startsWith(WS_PATH)) {
      // In development Vite handles its own hot-reload socket on the same port.
      if (this.options.publicOrigin) socket.destroy();
      return;
    }
    if (!this.isSameOrigin(request.headers.origin, request.headers.host)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    this.webSockets.handleUpgrade(request, socket, head, (ws) => this.accept(ws, pathname.slice(WS_PATH.length).toUpperCase()));
  }

  private accept(ws: WebSocket, code: string): void {
    const connection = new NodeConnection(ws);
    ws.on('error', () => ws.terminate());
    const lobby = this.lobbies.get(code);
    if (!lobby || lobby.connections.size >= MAX_CONNECTIONS_PER_LOBBY) {
      connection.write({ error: lobby ? 'The game is full' : 'Lobby not found' });
      ws.close(1008);
      return;
    }
    lobby.connections.add(connection);
    lobby.lastActive = Date.now();
    const allow = createRateLimiter();
    const authTimer = setTimeout(() => ws.terminate(), AUTH_TIMEOUT_MS);
    let authenticating = false;

    ws.on('message', async (raw: RawData) => {
      connection.lastSeen = lobby.lastActive = Date.now();
      if (!allow()) return ws.terminate();
      const text = raw.toString();
      if (text === PING) return ws.send(PONG);
      const message = parseClientMessage(text);
      if (!message) return ws.close(1008);
      if ('auth' in message) {
        if (authenticating) return;
        authenticating = true;
        connection.isHost = await isHostToken(message.auth.hostToken, lobby.hostTokenHash);
        clearTimeout(authTimer);
        if (ws.readyState !== WebSocket.OPEN) return;
        connection.ready = true;
        connection.write({ ready: true });
        lobby.room.join(connection);
        return;
      }
      if (!connection.ready) return ws.close(1008);
      const { id } = message;
      lobby.room.receive(connection, message.e, message.a, id === undefined ? undefined : (a) => connection.write({ ack: id, a }));
    });

    ws.on('close', () => {
      clearTimeout(authTimer);
      lobby.connections.delete(connection);
      lobby.lastActive = Date.now();
      if (connection.ready && this.lobbies.has(code)) lobby.room.leave(connection);
    });
  }
}
