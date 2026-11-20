import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import * as rules from '../game/rules';
import { chooseRandomAction, listActingPlayerIds } from '../game/bots';
import type { ClientToServerEvents, MapViewport, PlayerAction, ServerToClientEvents, SocketData } from '../shared/events';

type GameIO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const LOOPBACK_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const MAX_TEXT_LENGTH = 100;
const BOT_DELAY_MS = { min: 1200, max: 3500 };

function errorMessage(error: unknown): string {
  return error instanceof rules.RuleError ? error.message : 'Something went wrong';
}

function sanitizeAction(input: unknown): PlayerAction | null {
  if (typeof input !== 'object' || input === null) return null;
  const a = input as Record<string, unknown>;
  const isInteger = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
  switch (a.type) {
    case 'place':
      return isInteger(a.slot) ? { type: 'place', slot: a.slot } : null;
    case 'answer':
      if (typeof a.text !== 'string') return null;
      if (a.cell !== undefined && !isInteger(a.cell)) return null;
      return { type: 'answer', text: a.text.slice(0, MAX_TEXT_LENGTH), cell: a.cell as number | undefined };
    case 'pick':
      return isInteger(a.index) ? { type: 'pick', index: a.index } : null;
    case 'higher':
      return typeof a.higher === 'boolean' ? { type: 'higher', higher: a.higher } : null;
    case 'choose':
      return isInteger(a.index) ? { type: 'choose', index: a.index } : null;
    case 'match':
      return Array.isArray(a.pairs) && a.pairs.length <= 12 && a.pairs.every(isInteger) ? { type: 'match', pairs: a.pairs } : null;
    case 'guess':
      return typeof a.value === 'number' && Number.isFinite(a.value) ? { type: 'guess', value: a.value } : null;
    case 'pin': {
      const isCoordinate = (v: unknown, limit: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;
      return isCoordinate(a.lat, 90) && isCoordinate(a.lng, 180) ? { type: 'pin', lat: a.lat, lng: a.lng } : null;
    }
    case 'pinYear': {
      const isCoordinate = (v: unknown, limit: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit;
      const validYear = isInteger(a.year) && a.year >= -5000 && a.year <= 2100;
      return isCoordinate(a.lat, 90) && isCoordinate(a.lng, 180) && validYear ? { type: 'pinYear', lat: a.lat, lng: a.lng, year: a.year as number } : null;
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

function sanitizeMapViewport(input: unknown): MapViewport | null {
  if (typeof input !== 'object' || input === null) return null;
  const v = input as Record<string, unknown>;
  const isBounded = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  if (!isBounded(v.k, 1, 64) || !isBounded(v.x, -100_000, 100_000) || !isBounded(v.y, -100_000, 100_000)) return null;
  const selected = typeof v.selected === 'string' && v.selected.length <= MAX_TEXT_LENGTH ? v.selected : null;
  return { k: v.k, x: v.x, y: v.y, selected };
}

export class GameServer {
  private state = rules.createGame();
  private readonly playerSecrets = new Map<string, string>();
  private readonly playerConnections = new Map<string, number>();
  private timer: NodeJS.Timeout | undefined;
  private botTimer: NodeJS.Timeout | undefined;

  constructor(private readonly io: GameIO, private readonly options = { hosted: false }) {
    io.on('connection', (socket) => this.attachSocket(socket));
  }

  private broadcast(): void {
    const now = Date.now();
    this.io.emit('state', rules.toPublicState(this.state, now));
    this.scheduleDeadline(now);
    this.scheduleBotMove();
  }

  /** Bots make one move after a short pause; every broadcast reschedules, so they keep going until nothing is left for them. */
  private scheduleBotMove(): void {
    clearTimeout(this.botTimer);
    if (this.state.phase !== 'round' || !this.state.players.some((p) => p.bot)) return;
    const delay = BOT_DELAY_MS.min + Math.random() * (BOT_DELAY_MS.max - BOT_DELAY_MS.min);
    this.botTimer = setTimeout(() => this.makeBotMove(), delay);
  }

  private makeBotMove(): void {
    const state = this.state;
    if (state.phase !== 'round' || !state.round) return;
    const view = state.round.mode.view(state.round.data);
    const botIds = state.players.filter((p) => p.bot).map((p) => p.id);
    const actors = listActingPlayerIds(view, botIds);
    const action = actors.length ? chooseRandomAction(view, Math.random) : null;
    if (!action) return;
    const botId = actors[Math.floor(Math.random() * actors.length)];
    // A rejected move (say, a repeated guess) is not broadcast, so try again.
    if (this.apply(() => rules.act(state, botId, action, Date.now()))) this.scheduleBotMove();
  }

  private scheduleDeadline(now: number): void {
    clearTimeout(this.timer);
    const deadline = rules.findRoundDeadline(this.state);
    if (deadline === null) return;
    this.timer = setTimeout(() => {
      const currentTime = Date.now();
      if (rules.handleDeadline(this.state, currentTime)) this.broadcast();
      else this.scheduleDeadline(currentTime);
    }, Math.max(0, deadline - now));
  }

  private applyRoundStart(expectedPhase: 'board' | 'intro', action: () => void): string | null {
    const canStart = this.state.phase === expectedPhase;
    const error = this.apply(action);
    if (canStart && error && this.state.phase === 'intro' && this.state.intro) {
      this.state.intro.error = error;
      this.broadcast();
    }
    return error;
  }

  /** Runs a rule action, broadcasting on success. Returns an error message on failure. */
  private apply(action: () => void): string | null {
    try {
      action();
    } catch (error) {
      if (!(error instanceof rules.RuleError)) console.error(error);
      return errorMessage(error);
    }
    this.broadcast();
    return null;
  }

  private setPlayerConnected(playerId: string, delta: 1 | -1): void {
    const count = (this.playerConnections.get(playerId) ?? 0) + delta;
    this.playerConnections.set(playerId, count);
    const player = this.state.players.find((p) => p.id === playerId);
    if (player) player.connected = count > 0;
  }

  private bindPlayer(socket: GameSocket, playerId: string): void {
    if (socket.data.playerId === playerId) return;
    if (socket.data.playerId) this.setPlayerConnected(socket.data.playerId, -1);
    socket.data.playerId = playerId;
    this.setPlayerConnected(playerId, 1);
    rules.addPlayerToRound(this.state, playerId);
  }

  private attachSocket(socket: GameSocket): void {
    socket.emit('state', rules.toPublicState(this.state, Date.now()));

    // The laptop screen, or the phone of the player chosen as host.
    const isHost = () => !!socket.data.isHost || (!!socket.data.playerId && socket.data.playerId === this.state.hostPlayerId);
    const asHost = (action: () => void) => {
      if (isHost()) this.apply(action);
    };

    socket.on('host:hello', (ack) => {
      if (typeof ack !== 'function') return;
      if (this.options.hosted ? !socket.data.isHost : !LOOPBACK_ADDRESSES.has(socket.handshake.address)) {
        return ack({ ok: false, error: this.options.hosted ? 'Host sign-in required' : 'The host screen must be opened on this laptop at http://127.0.0.1' });
      }
      socket.data.isHost = true;
      ack({ ok: true });
    });
    socket.on('host:updateSettings', (patch, ack) => {
      if (!isHost()) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Not the host' });
        return;
      }
      const error = this.apply(() => rules.updateSettings(this.state, this.options.hosted ? { ...patch, debug: false } : patch ?? {}));
      if (typeof ack === 'function') ack(error ? { ok: false, error } : { ok: true });
    });
    socket.on('host:startGame', (ack) => {
      if (typeof ack !== 'function') return;
      if (!isHost()) return ack({ ok: false, error: 'Not the host' });
      const error = this.apply(() => rules.startGame(this.state, Math.random));
      ack(error ? { ok: false, error } : { ok: true });
    });
    socket.on('host:pickTile', (tileId) => {
      if (isHost()) this.applyRoundStart('board', () => rules.pickTile(this.state, null, String(tileId), Math.random, Date.now()));
    });
    socket.on('host:skipIntro', (ack) => {
      if (typeof ack !== 'function') return;
      if (!isHost()) return ack({ ok: false, error: 'Not the host' });
      const error = this.applyRoundStart('intro', () => rules.skipIntro(this.state, Date.now()));
      ack(error ? { ok: false, error } : { ok: true });
    });
    socket.on('host:endRound', () => asHost(() => rules.endRound(this.state)));
    socket.on('host:next', () => asHost(() => rules.advanceRound(this.state, Date.now())));
    socket.on('host:continue', () => asHost(() => rules.continueGame(this.state, Math.random)));
    socket.on('host:newBoard', () => asHost(() => rules.newBoard(this.state, Math.random)));
    socket.on('host:removePlayer', (playerId) =>
      asHost(() => {
        if (this.state.phase !== 'lobby') throw new rules.RuleError('Players can only be removed in the lobby');
        const removedHost = this.state.hostPlayerId === String(playerId);
        rules.removePlayer(this.state, String(playerId));
        if (this.options.hosted && removedHost) this.state.hostPlayerId = null;
        this.playerSecrets.delete(String(playerId));
      }),
    );
    socket.on('host:backToLobby', () => asHost(() => rules.backToLobby(this.state)));
    socket.on('host:playAgain', () => asHost(() => rules.playAgain(this.state, Math.random)));
    socket.on('host:setHostPlayer', (playerId) => asHost(() => rules.setHostPlayer(this.state, String(playerId))));
    socket.on('host:addBot', () =>
      asHost(() => {
        if (this.state.phase !== 'lobby') throw new rules.RuleError('Bots can only join in the lobby');
        rules.addBot(this.state, randomUUID());
      }),
    );
    socket.on('host:listTopics', (ack) => {
      if (typeof ack !== 'function') return;
      ack(isHost() && !this.options.hosted ? { ok: true, modes: rules.listTopicCatalog(this.state) } : { ok: false, error: 'Topic preview is local-only' });
    });
    socket.on('host:playTopic', (input) => {
      if (!this.options.hosted && isHost()) this.applyRoundStart('board', () => rules.playTopic(this.state, String(input?.modeId), String(input?.topicId), Math.random, Date.now()));
    });

    socket.on('player:join', (input, ack) => {
      if (typeof ack !== 'function') return;
      if (socket.data.playerId) return ack({ ok: false, error: 'Already joined' });
      const id = randomUUID();
      const error = this.apply(() => {
        const hostPlayerId = this.state.hostPlayerId;
        rules.addPlayer(this.state, { id, name: String(input?.name ?? ''), avatar: String(input?.avatar ?? ''), color: typeof input?.color === 'string' ? input.color : undefined, look: input?.look });
        if (this.options.hosted) this.state.hostPlayerId = hostPlayerId;
      });
      if (error) return ack({ ok: false, error });
      const secret = randomBytes(24).toString('hex');
      this.playerSecrets.set(id, secret);
      this.bindPlayer(socket, id);
      this.broadcast();
      ack({ ok: true, playerId: id, secret });
    });

    socket.on('player:rejoin', (input, ack) => {
      if (typeof ack !== 'function') return;
      const expected = this.playerSecrets.get(String(input?.playerId));
      const given = Buffer.from(String(input?.secret ?? ''));
      if (!expected || given.length !== expected.length || !timingSafeEqual(given, Buffer.from(expected))) {
        return ack({ ok: false, error: 'Player not found' });
      }
      this.bindPlayer(socket, input.playerId);
      this.broadcast();
      ack({ ok: true });
    });

    socket.on('player:pickTile', (tileId) => {
      const playerId = socket.data.playerId;
      if (playerId) this.applyRoundStart('board', () => rules.pickTile(this.state, playerId, String(tileId), Math.random, Date.now()));
    });

    socket.on('player:act', (input, ack) => {
      const playerId = socket.data.playerId;
      const action = sanitizeAction(input);
      if (typeof ack !== 'function') return;
      if (!playerId || !action) return ack({ ok: false, error: 'Invalid action' });
      const error = this.apply(() => rules.act(this.state, playerId, action, Date.now()));
      ack(error ? { ok: false, error } : { ok: true });
    });

    socket.on('player:useDouble', (ack) => {
      const playerId = socket.data.playerId;
      if (typeof ack !== 'function') return;
      if (!playerId) return ack({ ok: false, error: 'Player not found' });
      const error = this.apply(() => rules.useDouble(this.state, playerId, Date.now()));
      ack(error ? { ok: false, error } : { ok: true });
    });

    socket.on('player:draft', (text) => {
      const playerId = socket.data.playerId;
      if (!playerId || playerId !== rules.findActivePlayerId(this.state)) return;
      this.io.emit('draft', { playerId, text: String(text ?? '').slice(0, MAX_TEXT_LENGTH) });
    });

    socket.on('player:mapView', (input) => {
      const playerId = socket.data.playerId;
      const view = sanitizeMapViewport(input);
      if (!playerId || !view || playerId !== rules.findActivePlayerId(this.state)) return;
      socket.broadcast.emit('mapView', { playerId, view });
    });

    socket.on('disconnect', () => {
      if (socket.data.playerId) {
        this.setPlayerConnected(socket.data.playerId, -1);
        this.broadcast();
      }
    });
  }
}
