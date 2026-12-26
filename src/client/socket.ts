/**
 * The connection to one lobby: a small typed event layer over a WebSocket that reconnects
 * on its own. See `shared/protocol.ts` for the wire format.
 */
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/events';
import { PING, PING_INTERVAL_MS, PONG, type ServerMessage } from '../shared/protocol';

type LocalEvents = {
  connect: () => void;
  disconnect: (reason: string) => void;
  connect_error: (error: Error) => void;
};
export type ListenEvents = ServerToClientEvents & LocalEvents;

type Listener = (...args: any[]) => void;
type Args<E extends keyof ClientToServerEvents> = Parameters<ClientToServerEvents[E]>;
/** The arguments of an event without its acknowledgement callback, and what that callback receives. */
type Payload<E extends keyof ClientToServerEvents> = Required<Args<E>> extends [...infer A, (response: any) => void] ? A : never;
type Response<E extends keyof ClientToServerEvents> = Required<Args<E>> extends [...any[], (response: infer R) => void] ? R : never;

/** Live updates are pointless once stale, so they are not queued while reconnecting. */
const VOLATILE_EVENTS = new Set<string>(['sync', 'player:draft', 'player:mapView']);
const PONG_TIMEOUT_MS = 10_000;
const MAX_RETRY_MS = 5_000;

interface WebSocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number): void;
  onopen: ((event: any) => void) | null;
  onmessage: ((event: any) => void) | null;
  onclose: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
}

export interface GameSocketOptions {
  createWebSocket?: (url: string) => WebSocketLike;
  reconnect?: boolean;
}

export class GameSocket {
  connected = false;
  private url = '';
  private hostToken: string | undefined;
  private ws: WebSocketLike | null = null;
  private active = false;
  private retryMs = 500;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly listeners = new Map<string, Set<Listener>>();
  private readonly acks = new Map<number, Listener>();
  private queue: string[] = [];
  private nextAckId = 1;

  constructor(private readonly options: GameSocketOptions = {}) {}

  /** Sets the lobby to use on the next connect. */
  configure(url: string, hostToken?: string | null): void {
    this.url = url;
    this.hostToken = hostToken ?? undefined;
  }

  on<E extends keyof ListenEvents>(event: E, listener: ListenEvents[E]): this {
    let set = this.listeners.get(event);
    if (!set) this.listeners.set(event, (set = new Set()));
    set.add(listener);
    return this;
  }

  off<E extends keyof ListenEvents>(event: E, listener: ListenEvents[E]): this {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  once<E extends keyof ListenEvents>(event: E, listener: ListenEvents[E]): this {
    const wrapper = ((...args: unknown[]) => {
      this.off(event, wrapper);
      (listener as Listener)(...args);
    }) as ListenEvents[E];
    return this.on(event, wrapper);
  }

  private dispatch(event: string, ...args: unknown[]): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) listener(...args);
  }

  emit<E extends keyof ClientToServerEvents>(event: E, ...args: Args<E>): this {
    const values = [...args] as unknown[];
    const ack = typeof values[values.length - 1] === 'function' ? (values.pop() as Listener) : undefined;
    this.send(event, values, ack);
    return this;
  }

  emitWithAck<E extends keyof ClientToServerEvents>(event: E, ...args: Payload<E>): Promise<Response<E>> {
    return new Promise((resolve) => this.send(event, args as unknown[], resolve));
  }

  /** Like `emit`, but the callback gets an error if no acknowledgement arrives in time. */
  timeout(ms: number) {
    return {
      emit: <E extends keyof ClientToServerEvents>(event: E, ...args: [...Payload<E>, (error: Error | null, response: Response<E>) => void]) => {
        const values = [...args] as unknown[];
        const callback = values.pop() as Listener;
        let settled = false;
        let message: string | undefined;
        const settle = (error: Error | null, response?: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          // A request that timed out must not run later.
          if (error) this.queue = this.queue.filter((queued) => queued !== message);
          callback(error, response);
        };
        const timer = setTimeout(() => settle(new Error('Timed out')), ms);
        message = this.send(event, values, (response) => settle(null, response));
      },
    };
  }

  private send(event: string, args: unknown[], ack?: Listener): string | undefined {
    if (!this.connected && VOLATILE_EVENTS.has(event)) return;
    const id = ack ? this.nextAckId++ : undefined;
    if (ack) this.acks.set(id!, ack);
    const message = JSON.stringify({ e: event, a: args, id });
    if (this.connected) this.ws!.send(message);
    else this.queue.push(message);
    return message;
  }

  connect(): this {
    if (this.active) return this;
    this.active = true;
    this.retryMs = 500;
    this.open();
    return this;
  }

  disconnect(): this {
    this.active = false;
    clearTimeout(this.retryTimer);
    this.queue = [];
    this.acks.clear();
    this.close('client disconnect');
    return this;
  }

  /** Reconnects right away, e.g. when a phone is unlocked. */
  wake(): void {
    if (!this.active) return;
    if (this.connected) return this.ping();
    if (this.ws) return;
    clearTimeout(this.retryTimer);
    this.open();
  }

  private open(): void {
    const ws: WebSocketLike = this.options.createWebSocket?.(this.url) ?? new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ auth: { hostToken: this.hostToken } }));
    ws.onmessage = (event) => {
      if (ws === this.ws) this.receive(String(event.data));
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      if (ws === this.ws) this.close('transport close');
    };
    this.pingTimer = setInterval(() => this.ping(), PING_INTERVAL_MS);
  }

  private ping(): void {
    if (!this.connected || this.pongTimer) return;
    this.ws!.send(PING);
    this.pongTimer = setTimeout(() => this.close('ping timeout'), PONG_TIMEOUT_MS);
  }

  private receive(data: string): void {
    clearTimeout(this.pongTimer);
    this.pongTimer = undefined;
    if (data === PONG) return;
    let message: ServerMessage;
    try {
      message = JSON.parse(data);
    } catch {
      return;
    }
    if ('ready' in message) {
      this.connected = true;
      this.retryMs = 500;
      // Listeners rejoin first, so queued actions arrive from a known player.
      this.dispatch('connect');
      for (const queued of this.queue.splice(0)) this.ws?.send(queued);
    } else if ('error' in message) {
      // The server refused this lobby; retrying would not help.
      this.active = false;
      const error = new Error(message.error);
      this.close('server disconnect');
      this.dispatch('connect_error', error);
    } else if ('ack' in message) {
      const ack = this.acks.get(message.ack);
      this.acks.delete(message.ack);
      ack?.(message.a);
    } else {
      this.dispatch(message.e, message.a);
    }
  }

  private close(reason: string): void {
    const ws = this.ws;
    if (!ws) return;
    this.ws = null;
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
    this.pongTimer = undefined;
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close(1000);
    const wasConnected = this.connected;
    this.connected = false;
    if (wasConnected) this.dispatch('disconnect', reason);
    else if (this.active) this.dispatch('connect_error', new Error('Connection failed'));
    if (this.active && this.options.reconnect !== false) {
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.open(), this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, MAX_RETRY_MS);
    } else {
      this.active = false;
    }
  }
}
