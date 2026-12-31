/**
 * One lobby's game, independent of how phones are connected or how timers run.
 * The Node server and the Cloudflare Durable Object both drive it.
 */
import { chooseRandomAction, listActingPlayerIds } from '../game/bots';
import * as rules from '../game/rules';
import type { ServerToClientEvents } from '../shared/events';
import { MAX_TEXT_LENGTH, sanitizeAction, sanitizeMapViewport } from './actions';
import { decodeState, encodeState, rng } from './persist';
import { isSameSecret, randomHex } from './tokens';

const BOT_DELAY_MS = { min: 1200, max: 3500 };

export interface RoomConnection {
  /** Opened by the screen that created the lobby. */
  readonly isHost: boolean;
  playerId: string | null;
  send<E extends keyof ServerToClientEvents>(event: E, payload: Parameters<ServerToClientEvents[E]>[0]): void;
}

export interface RoomHost {
  /** Every open connection that has been let into the lobby. */
  connections(): RoomConnection[];
  /** The saved state or the next wake-up time changed. */
  changed(): void;
  /** Removes the lobby and closes its connections. */
  disband(): void;
}

export interface SavedRoom {
  state: unknown;
  secrets: [string, string][];
  botMoveAt: number | null;
}

type Ack = (response: unknown) => void;

function errorMessage(error: unknown): string {
  return error instanceof rules.RuleError ? error.message : 'Something went wrong';
}

export class GameRoom {
  private state = rules.createGame();
  private playerSecrets = new Map<string, string>();
  private botMoveAt: number | null = null;

  constructor(private readonly host: RoomHost, private readonly options: { hosted: boolean }, saved?: SavedRoom) {
    if (saved) this.restore(saved);
  }

  private restore(saved: SavedRoom): void {
    this.playerSecrets = new Map(saved.secrets);
    this.botMoveAt = saved.botMoveAt;
    try {
      this.state = decodeState(saved.state);
    } catch (error) {
      // A new version can drop content a running game used. Keep the players and go back to the lobby.
      console.error('Could not restore the game', error);
      const previous = saved.state as rules.GameState;
      this.state.players = previous.players.map((player) => ({ ...player, score: 0 }));
      this.state.hostPlayerId = previous.hostPlayerId;
      this.state.settings.language = previous.settings.language;
      this.botMoveAt = null;
    }
    for (const player of this.state.players) this.syncConnected(player.id);
  }

  save(): SavedRoom {
    return { state: encodeState(this.state), secrets: [...this.playerSecrets], botMoveAt: this.botMoveAt };
  }

  join(connection: RoomConnection): void {
    connection.send('state', rules.toPublicState(this.state, Date.now()));
  }

  /** The connection must already be gone from `host.connections()`. */
  leave(connection: RoomConnection): void {
    if (!connection.playerId) return;
    this.syncConnected(connection.playerId);
    this.broadcast();
  }

  nextWakeAt(): number | null {
    const times = [rules.findRoundDeadline(this.state), this.botMoveAt].filter((time): time is number => time !== null);
    return times.length ? Math.min(...times) : null;
  }

  /** Runs whatever timed work is due. */
  wake(now = Date.now()): void {
    const deadline = rules.findRoundDeadline(this.state);
    if (deadline !== null && deadline <= now && rules.handleDeadline(this.state, now)) this.broadcast();
    if (this.botMoveAt !== null && this.botMoveAt <= now) this.makeBotMove();
  }

  private broadcast(): void {
    const publicState = rules.toPublicState(this.state, Date.now());
    for (const connection of this.host.connections()) connection.send('state', publicState);
    this.scheduleBotMove();
    this.host.changed();
  }

  /** Bots make one move after a short pause; every broadcast reschedules, so they keep going until nothing is left for them. */
  private scheduleBotMove(): void {
    const playing = this.state.phase === 'round' && this.state.players.some((p) => p.bot);
    this.botMoveAt = playing ? Date.now() + BOT_DELAY_MS.min + Math.random() * (BOT_DELAY_MS.max - BOT_DELAY_MS.min) : null;
  }

  private makeBotMove(): void {
    this.botMoveAt = null;
    this.host.changed();
    const state = this.state;
    if (state.phase !== 'round' || !state.round) return;
    const view = state.round.mode.view(state.round.data);
    const botIds = state.players.filter((p) => p.bot).map((p) => p.id);
    const actors = listActingPlayerIds(view, botIds);
    const action = actors.length ? chooseRandomAction(view, Math.random) : null;
    if (!action) return;
    const botId = actors[Math.floor(Math.random() * actors.length)];
    // A rejected move (say, a repeated guess) is not broadcast, so try again.
    if (this.apply(() => rules.act(state, botId, action, Date.now()))) {
      this.scheduleBotMove();
      this.host.changed();
    }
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

  private syncConnected(playerId: string): void {
    const player = this.state.players.find((p) => p.id === playerId);
    if (player && !player.bot) player.connected = this.host.connections().some((c) => c.playerId === playerId);
  }

  private bindPlayer(connection: RoomConnection, playerId: string): void {
    const previous = connection.playerId;
    if (previous === playerId) return;
    connection.playerId = playerId;
    if (previous) this.syncConnected(previous);
    this.syncConnected(playerId);
    rules.addPlayerToRound(this.state, playerId);
  }

  receive(connection: RoomConnection, event: string, args: unknown[], ack?: Ack): void {
    try {
      this.handle(connection, event, args[0] as any, ack);
      // Timers can fire late, so any message also moves on what is overdue. Last, so a late pass counts for the clue it was meant for.
      this.wake();
    } catch (error) {
      console.error(error);
      ack?.({ ok: false, error: 'Something went wrong' });
    }
  }

  private handle(connection: RoomConnection, event: string, input: any, ack?: Ack): void {
    // The laptop screen, or the phone of the player chosen as host.
    const isHost = () => connection.isHost || (!!connection.playerId && connection.playerId === this.state.hostPlayerId);
    const asHost = (action: () => void) => {
      if (isHost()) this.apply(action);
    };
    const reply = (error: string | null) => ack?.(error ? { ok: false, error } : { ok: true });
    const playerId = connection.playerId;

    switch (event) {
      case 'sync':
        this.wake();
        return this.join(connection);
      case 'host:hello':
        ack?.(connection.isHost ? { ok: true } : { ok: false, error: 'This lobby is hosted on another screen' });
        return;
      case 'host:updateSettings':
        if (!isHost()) return reply('Not the host');
        return reply(this.apply(() => rules.updateSettings(this.state, this.options.hosted ? { ...input, debug: false } : input ?? {})));
      case 'host:startGame':
        if (!ack) return;
        if (!isHost()) return reply('Not the host');
        return reply(this.apply(() => rules.startGame(this.state, rng)));
      case 'host:pickTile':
        if (isHost()) this.applyRoundStart('board', () => rules.pickTile(this.state, null, String(input), rng, Date.now()));
        return;
      case 'host:skipIntro':
        if (!ack) return;
        if (!isHost()) return reply('Not the host');
        return reply(this.applyRoundStart('intro', () => rules.skipIntro(this.state, Date.now())));
      case 'host:endRound':
        return asHost(() => rules.endRound(this.state));
      case 'host:next':
        return asHost(() => rules.advanceRound(this.state, Date.now()));
      case 'host:acceptAnswer':
        return asHost(() => rules.acceptAnswer(this.state, String(input), Date.now()));
      case 'host:continue':
        return asHost(() => rules.continueGame(this.state, rng));
      case 'host:newBoard':
        return asHost(() => rules.newBoard(this.state, rng));
      case 'host:removePlayer':
        return asHost(() => {
          if (this.state.phase !== 'lobby') throw new rules.RuleError('Players can only be removed in the lobby');
          rules.removePlayer(this.state, String(input));
          this.playerSecrets.delete(String(input));
        });
      case 'host:backToLobby':
        return asHost(() => rules.backToLobby(this.state));
      case 'host:disband':
        if (!isHost() || this.state.phase !== 'lobby') return;
        for (const other of this.host.connections()) other.send('disbanded', null);
        this.host.disband();
        return;
      case 'host:playAgain':
        return asHost(() => rules.playAgain(this.state, rng));
      case 'host:setHostPlayer':
        return asHost(() => rules.setHostPlayer(this.state, input === null ? null : String(input)));
      case 'host:addBot':
        return asHost(() => {
          if (this.state.phase !== 'lobby') throw new rules.RuleError('Bots can only join in the lobby');
          rules.addBot(this.state, crypto.randomUUID());
        });
      case 'host:listTopics':
        ack?.(isHost() && !this.options.hosted ? { ok: true, modes: rules.listTopicCatalog(this.state) } : { ok: false, error: 'Topic preview is local-only' });
        return;
      case 'host:playTopic':
        if (!this.options.hosted && isHost()) this.applyRoundStart('board', () => rules.playTopic(this.state, String(input?.modeId), String(input?.topicId), rng, Date.now()));
        return;

      case 'player:join': {
        if (!ack) return;
        if (playerId) return reply('Already joined');
        const id = crypto.randomUUID();
        const error = this.apply(() => {
          rules.addPlayer(this.state, { id, name: String(input?.name ?? ''), avatar: String(input?.avatar ?? ''), color: typeof input?.color === 'string' ? input.color : undefined, look: input?.look });
        });
        if (error) return reply(error);
        const secret = randomHex(24);
        this.playerSecrets.set(id, secret);
        this.bindPlayer(connection, id);
        this.broadcast();
        ack({ ok: true, playerId: id, secret });
        return;
      }
      case 'player:rejoin': {
        if (!ack) return;
        const id = String(input?.playerId);
        const expected = this.playerSecrets.get(id);
        if (!expected || !isSameSecret(String(input?.secret ?? ''), expected)) return reply('Player not found');
        this.bindPlayer(connection, id);
        this.broadcast();
        return reply(null);
      }
      case 'player:updateCharacter':
        if (!ack) return;
        if (!playerId) return reply('Player not found');
        return reply(this.apply(() => rules.updateCharacter(this.state, playerId, input ?? {})));
      case 'player:pickTile':
        if (playerId) this.applyRoundStart('board', () => rules.pickTile(this.state, playerId, String(input), rng, Date.now()));
        return;
      case 'player:newBoard':
        if (playerId) this.apply(() => rules.newBoardByPicker(this.state, playerId, rng));
        return;
      case 'player:act': {
        const action = sanitizeAction(input);
        if (!ack) return;
        if (!playerId || !action) return reply('Invalid action');
        return reply(this.apply(() => rules.act(this.state, playerId, action, Date.now())));
      }
      case 'player:useDouble':
        if (!ack) return;
        if (!playerId) return reply('Player not found');
        return reply(this.apply(() => rules.useDouble(this.state, playerId, Date.now())));
      // Live typing and map movements are relayed to screens and never saved.
      case 'player:draft': {
        if (!playerId || playerId !== rules.findActivePlayerId(this.state)) return;
        const draft = { playerId, text: String(input ?? '').slice(0, MAX_TEXT_LENGTH) };
        for (const other of this.host.connections()) other.send('draft', draft);
        return;
      }
      case 'player:mapView': {
        const view = sanitizeMapViewport(input);
        if (!playerId || !view || playerId !== rules.findActivePlayerId(this.state)) return;
        for (const other of this.host.connections()) if (other !== connection) other.send('mapView', { playerId, view });
        return;
      }
    }
  }
}
