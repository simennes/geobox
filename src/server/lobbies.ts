import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Express, Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import QRCode from 'qrcode';
import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from '../shared/events';
import { GameServer } from './game';

type GameIO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

/** Without ambiguous characters such as 0/O and 1/I/L, so codes are easy to read off a TV. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
export const LOBBY_CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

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
  hostTokenHash: Buffer;
  game: GameServer;
  sockets: number;
  lastActive: number;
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

const hashToken = (token: string) => createHash('sha256').update(token).digest();

function generateCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
}

export class LobbyManager {
  private readonly lobbies = new Map<string, Lobby>();
  private readonly maxLobbies: number;
  private readonly idleMs: number;
  private readonly sweepTimer: NodeJS.Timeout;

  constructor(private readonly io: GameIO, private readonly options: LobbyOptions) {
    this.maxLobbies = options.maxLobbies ?? 100;
    this.idleMs = options.idleMs ?? 2 * 60 * 60 * 1000;
    this.sweepTimer = setInterval(() => this.sweep(), 10 * 60 * 1000);
    this.sweepTimer.unref();
  }

  get size(): number {
    return this.lobbies.size;
  }

  create(): { code: string; hostToken: string } | null {
    if (this.lobbies.size >= this.maxLobbies) this.sweep();
    if (this.lobbies.size >= this.maxLobbies) return null;
    let code = generateCode();
    while (this.lobbies.has(code)) code = generateCode();
    const hostToken = randomBytes(32).toString('base64url');
    const game = new GameServer(this.io, code, { hosted: this.options.publicOrigin !== null });
    this.lobbies.set(code, { code, hostTokenHash: hashToken(hostToken), game, sockets: 0, lastActive: Date.now() });
    return { code, hostToken };
  }

  isHost(code: string, token: unknown): boolean {
    const lobby = this.lobbies.get(code);
    if (!lobby || typeof token !== 'string' || token.length === 0 || token.length > 128) return false;
    return timingSafeEqual(hashToken(token), lobby.hostTokenHash);
  }

  has(code: string): boolean {
    return this.lobbies.has(code);
  }

  sweep(now = Date.now()): void {
    for (const lobby of this.lobbies.values()) {
      if (lobby.sockets === 0 && now - lobby.lastActive >= this.idleMs) {
        lobby.game.dispose();
        this.lobbies.delete(lobby.code);
      }
    }
  }

  close(): void {
    clearInterval(this.sweepTimer);
    for (const lobby of this.lobbies.values()) lobby.game.dispose();
    this.lobbies.clear();
  }

  joinInfo(code: string): { code: string; joinUrl: string; lanFound: boolean; hosted: boolean } {
    const { origin, lanFound } = this.options.publicOrigin
      ? { origin: this.options.publicOrigin, lanFound: true }
      : this.options.localJoinOrigin?.() ?? { origin: 'http://127.0.0.1', lanFound: false };
    return { code, joinUrl: `${origin}/join/${code}`, lanFound, hosted: this.options.publicOrigin !== null };
  }

  install(app: Express): void {
    const { publicOrigin } = this.options;
    if (publicOrigin) app.set('trust proxy', 1);
    // Rejects requests from other sites; locally the page and API share whatever address the laptop was opened on.
    const sameOrigin = (request: Request) => {
      const origin = request.get('origin');
      return publicOrigin ? origin === publicOrigin : !!origin && origin === `${request.protocol}://${request.get('host')}`;
    };
    const limitLobbyCreation = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false });

    app.post('/api/lobbies', limitLobbyCreation, (request, response) => {
      response.set('Cache-Control', 'no-store');
      if (!sameOrigin(request)) {
        response.status(403).json({ error: 'Invalid origin' });
        return;
      }
      const lobby = this.create();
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
      if (!this.isHost(code, request.get('x-host-token'))) {
        response.status(403).json({ error: 'Not the host' });
        return;
      }
      const info = this.joinInfo(code);
      const qrSvg = await QRCode.toString(info.joinUrl, { type: 'svg', margin: 1, color: { dark: '#0b1424', light: '#ffffff' } });
      response.json({ ...info, qrSvg });
    });

    this.io.use((socket, next) => {
      if (publicOrigin && socket.handshake.headers.origin !== publicOrigin) {
        next(new Error('Invalid origin'));
        return;
      }
      const auth = socket.handshake.auth as { lobby?: unknown; hostToken?: unknown } | undefined;
      const code = typeof auth?.lobby === 'string' ? auth.lobby.toUpperCase() : '';
      const lobby = this.lobbies.get(code);
      if (!lobby) {
        next(new Error('Lobby not found'));
        return;
      }
      socket.data.lobby = code;
      socket.data.isHost = auth?.hostToken !== undefined && this.isHost(code, auth.hostToken);
      let windowStarted = Date.now();
      let eventCount = 0;
      socket.use((_event, nextEvent) => {
        if (Date.now() - windowStarted >= 1000) {
          windowStarted = Date.now();
          eventCount = 0;
        }
        if (++eventCount > 120) socket.disconnect(true);
        else nextEvent();
      });
      next();
    });

    this.io.on('connection', (socket) => {
      const lobby = this.lobbies.get(socket.data.lobby ?? '');
      if (!lobby) {
        socket.disconnect(true);
        return;
      }
      lobby.sockets++;
      lobby.lastActive = Date.now();
      socket.join(lobby.code);
      socket.onAny(() => {
        lobby.lastActive = Date.now();
      });
      socket.once('disconnect', () => {
        lobby.sockets--;
        lobby.lastActive = Date.now();
      });
      lobby.game.attachSocket(socket);
    });
  }
}
