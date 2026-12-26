/**
 * One Durable Object per lobby. Connections use WebSocket hibernation, so an idle lobby costs
 * nothing; the game is saved after every change and restored when the object wakes up again.
 */
import { DurableObject } from 'cloudflare:workers';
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
  type ServerMessage,
} from '../shared/protocol';
import { GameRoom, type RoomConnection, type SavedRoom } from '../room/room';
import { isHostToken } from '../room/tokens';
import type { Env } from './index';

const AUTH_TIMEOUT_MS = 10_000;

interface LobbyRecord {
  code: string;
  hostTokenHash: string;
  lastActive: number;
  room: SavedRoom | null;
}

/** Survives hibernation with the socket (see `serializeAttachment`). */
interface Attachment {
  ready: boolean;
  closed: boolean;
  isHost: boolean;
  playerId: string | null;
  connectedAt: number;
}

class SocketConnection implements RoomConnection {
  constructor(readonly ws: WebSocket) {}

  get attachment(): Attachment {
    return this.ws.deserializeAttachment() as Attachment;
  }

  update(changes: Partial<Attachment>): void {
    this.ws.serializeAttachment({ ...this.attachment, ...changes });
  }

  get isHost(): boolean {
    return this.attachment.isHost;
  }

  get playerId(): string | null {
    return this.attachment.playerId;
  }

  set playerId(playerId: string | null) {
    this.update({ playerId });
  }

  write(message: ServerMessage): void {
    try {
      this.ws.send(JSON.stringify(message));
    } catch {
      // Already closing; its close event tidies up.
    }
  }

  send<E extends keyof ServerToClientEvents>(event: E, payload: Parameters<ServerToClientEvents[E]>[0]): void {
    this.write({ e: event, a: payload });
  }
}

export class LobbyRoom extends DurableObject<Env> {
  private record: LobbyRecord | null = null;
  private room: GameRoom | null = null;
  private dirty = false;
  private disbanding = false;
  private alarmAt: number | null = null;
  private readonly wrappers = new WeakMap<WebSocket, SocketConnection>();
  private readonly limiters = new WeakMap<WebSocket, () => boolean>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by Cloudflare without waking the lobby.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    void ctx.blockConcurrencyWhile(async () => {
      this.record = (await ctx.storage.get<LobbyRecord>('lobby')) ?? null;
      this.alarmAt = await ctx.storage.getAlarm();
      if (this.record) this.room = this.createRoom(this.record.room ?? undefined);
    });
  }

  private createRoom(saved?: SavedRoom): GameRoom {
    return new GameRoom(
      {
        connections: () => this.connections(),
        changed: () => {
          this.dirty = true;
        },
        disband: () => {
          this.disbanding = true;
        },
      },
      { hosted: true },
      saved,
    );
  }

  private connection(ws: WebSocket): SocketConnection {
    let wrapper = this.wrappers.get(ws);
    if (!wrapper) this.wrappers.set(ws, (wrapper = new SocketConnection(ws)));
    return wrapper;
  }

  private openConnections(): SocketConnection[] {
    return this.ctx
      .getWebSockets()
      .map((ws) => this.connection(ws))
      .filter((connection) => !connection.attachment.closed);
  }

  private connections(): SocketConnection[] {
    return this.openConnections().filter((connection) => connection.attachment.ready);
  }

  /** Claims this lobby code. Returns false if it is already in use. */
  async create(code: string, hostTokenHash: string): Promise<boolean> {
    if (this.record) return false;
    this.record = { code, hostTokenHash, lastActive: Date.now(), room: null };
    this.room = this.createRoom();
    this.dirty = true;
    await this.flush();
    return true;
  }

  async checkHost(hostToken: string | null): Promise<'ok' | 'not-found' | 'forbidden'> {
    if (!this.record) return 'not-found';
    return (await isHostToken(hostToken, this.record.hostTokenHash)) ? 'ok' : 'forbidden';
  }

  override async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    const error = !this.record ? 'Lobby not found' : this.openConnections().length >= MAX_CONNECTIONS_PER_LOBBY ? 'The game is full' : null;
    if (error) {
      server.accept();
      server.send(JSON.stringify({ error } satisfies ServerMessage));
      server.close(1008, error);
    } else {
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ ready: false, closed: false, isHost: false, playerId: null, connectedAt: Date.now() } satisfies Attachment);
      this.sweep();
      await this.flush();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const connection = this.connection(ws);
    if (!this.record || !this.room || connection.attachment.closed) return ws.close(1008, 'Lobby not found');
    let allow = this.limiters.get(ws);
    if (!allow) this.limiters.set(ws, (allow = createRateLimiter()));
    if (typeof data !== 'string' || new TextEncoder().encode(data).length > MAX_MESSAGE_BYTES) return this.drop(connection, 1009);
    if (!allow()) return this.drop(connection, 1008);
    this.record.lastActive = Date.now();

    const message = parseClientMessage(data);
    if (!message) return this.drop(connection, 1008);
    if ('auth' in message) {
      if (connection.attachment.ready) return;
      const isHost = await isHostToken(message.auth.hostToken, this.record.hostTokenHash);
      if (connection.attachment.closed || connection.attachment.ready) return;
      connection.update({ ready: true, isHost });
      connection.write({ ready: true });
      this.room.join(connection);
    } else {
      if (!connection.attachment.ready) return this.drop(connection, 1008);
      const { id } = message;
      this.room.receive(connection, message.e, message.a, id === undefined ? undefined : (a) => connection.write({ ack: id, a }));
    }
    if (this.disbanding) return this.destroy();
    this.sweep();
    await this.flush();
  }

  /** Deletes the lobby and frees its code. */
  private async destroy(): Promise<void> {
    if (!this.record) return;
    const { code } = this.record;
    this.record = this.room = null;
    this.disbanding = false;
    for (const connection of this.openConnections()) this.drop(connection, 1000);
    await this.env.REGISTRY.getByName('registry').release(code);
    this.alarmAt = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    this.disconnect(this.connection(ws));
    await this.flush();
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.disconnect(this.connection(ws));
    await this.flush();
  }

  private disconnect(connection: SocketConnection): void {
    if (connection.attachment.closed) return;
    connection.update({ closed: true });
    if (!this.record || !this.room) return;
    this.record.lastActive = Date.now();
    this.dirty = true;
    this.room.leave(connection);
  }

  private drop(connection: SocketConnection, code: number): void {
    try {
      connection.ws.close(code);
    } catch {
      // Already closed.
    }
    this.disconnect(connection);
  }

  /** Drops sockets that never authenticated and phones that stopped pinging. */
  private sweep(now = Date.now()): void {
    for (const connection of this.openConnections()) {
      const { ready, connectedAt } = connection.attachment;
      const lastPing = this.ctx.getWebSocketAutoResponseTimestamp(connection.ws)?.getTime() ?? connectedAt;
      if (ready ? now - lastPing > STALE_AFTER_MS : now - connectedAt > AUTH_TIMEOUT_MS) this.drop(connection, 1001);
    }
  }

  /** Saves changes and makes sure the object wakes up for the next deadline, bot move or cleanup. */
  private async flush(minDelay = 0): Promise<void> {
    if (!this.record || !this.room) return;
    if (this.dirty) {
      this.dirty = false;
      this.record.room = this.room.save();
      await this.ctx.storage.put('lobby', this.record);
    }
    const now = Date.now();
    const connected = this.openConnections().length > 0;
    let wakeAt = connected ? now + STALE_AFTER_MS : this.record.lastActive + LOBBY_IDLE_MS;
    wakeAt = Math.max(now + minDelay, Math.min(wakeAt, this.room.nextWakeAt() ?? Infinity));
    // Keep an earlier alarm rather than paying a write to move it later; it reschedules itself.
    if (this.alarmAt === null || this.alarmAt <= now || wakeAt < this.alarmAt) {
      this.alarmAt = wakeAt;
      await this.ctx.storage.setAlarm(wakeAt);
    }
  }

  override async alarm(): Promise<void> {
    this.alarmAt = null;
    if (!this.record || !this.room) return;
    const now = Date.now();
    this.sweep(now);
    if (this.openConnections().length === 0 && now - this.record.lastActive >= LOBBY_IDLE_MS) {
      return this.destroy();
    }
    this.room.wake(now);
    const due = this.room.nextWakeAt();
    // A deadline that stays due would otherwise spin, using up the daily write quota.
    const stuck = due !== null && due <= now;
    if (stuck) console.error('Deadline did not clear in lobby', this.record.code);
    await this.flush(stuck ? 10_000 : 0);
  }
}
