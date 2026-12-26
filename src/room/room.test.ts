import { describe, expect, it, vi } from 'vitest';
import type { PublicState } from '../shared/types';
import { findDeadline } from '../client/game';
import { MODES } from '../game/modes';
import { GameRoom, type RoomConnection } from './room';

function connect(room: GameRoom, open: RoomConnection[], isHost = false) {
  const states: PublicState[] = [];
  const connection: RoomConnection = {
    isHost,
    playerId: null,
    send: (event, payload) => event === 'state' && states.push(payload as PublicState),
  };
  open.push(connection);
  room.join(connection);
  return { connection, state: () => states.at(-1)! };
}

function startRound() {
  const open: RoomConnection[] = [];
  const host = { connections: () => open, changed: () => {}, disband: () => {} };
  const room = new GameRoom(host, { hosted: true });
  const screen = connect(room, open, true);
  const players = ['Ada', 'Bo'].map((name) => {
    const player = connect(room, open);
    room.receive(player.connection, 'player:join', [{ name, avatar: '' }], () => {});
    return player;
  });
  const disabledModes = MODES.map((mode) => mode.id).filter((id) => id !== 'ranking');
  room.receive(screen.connection, 'host:updateSettings', [{ disabledModes, showTutorials: false }]);
  room.receive(screen.connection, 'host:startGame', [], () => {});
  room.receive(screen.connection, 'host:pickTile', [screen.state().board[0].id]);
  expect(screen.state().phase).toBe('round');
  return { room, host, open, screen, players, saved: JSON.parse(JSON.stringify(room.save())) };
}

describe('a hosted room', () => {
  it('lets only the host disband, and only from the lobby', () => {
    const { room, host, screen, players } = startRound();
    host.disband = vi.fn();
    room.receive(screen.connection, 'host:disband', []);
    room.receive(screen.connection, 'host:backToLobby', []);
    room.receive(players[0].connection, 'host:disband', []);
    expect(host.disband).not.toHaveBeenCalled();
    room.receive(screen.connection, 'host:disband', []);
    expect(host.disband).toHaveBeenCalledOnce();
  });
  it('keeps debug off and only gives a phone host controls when the screen delegates them', () => {
    const open: RoomConnection[] = [];
    const room = new GameRoom({ connections: () => open, changed: () => {}, disband: () => {} }, { hosted: true });
    const screen = connect(room, open, true);
    const phone = connect(room, open);
    room.receive(phone.connection, 'player:join', [{ name: 'Ada', avatar: '' }], () => {});
    const startError = () => {
      const ack = vi.fn();
      room.receive(phone.connection, 'host:startGame', [], ack);
      return ack.mock.calls[0][0].error;
    };
    room.receive(screen.connection, 'host:updateSettings', [{ debug: true }]);
    expect(screen.state().settings.debug).toBe(false);
    expect(screen.state().hostPlayerId).toBeNull();
    expect(startError()).toBe('Not the host');
    room.receive(screen.connection, 'host:setHostPlayer', [phone.connection.playerId]);
    expect(startError()).not.toBe('Not the host');
    room.receive(screen.connection, 'host:setHostPlayer', [null]);
    expect(startError()).toBe('Not the host');
    room.receive(screen.connection, 'host:setHostPlayer', [phone.connection.playerId]);
    room.receive(screen.connection, 'host:removePlayer', [phone.connection.playerId]);
    expect(screen.state().hostPlayerId).toBeNull();
  });
});

describe('a round timer that never fired', () => {
  it.each(['sync', 'player:draft'])('moves on at the next message (%s)', (event) => {
    vi.useFakeTimers();
    try {
      const { room, screen, players } = startRound();
      const deadline = () => findDeadline(screen.state().round?.view);
      const missed = deadline()!;
      vi.setSystemTime(missed - 1);
      for (const player of players) room.receive(player.connection, event, ['']);
      expect(deadline()).toBe(missed);
      vi.setSystemTime(missed + 1);
      for (const player of players) room.receive(player.connection, event, ['']);
      expect(deadline()).not.toBe(missed);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('restoring a saved room', () => {
  it('continues the round and marks players without a live connection as away', () => {
    const { host, open, screen, players, saved } = startRound();
    open.splice(open.indexOf(players[1].connection), 1);
    const room = new GameRoom(host, { hosted: true }, saved);
    room.receive(screen.connection, 'host:endRound', []);
    expect(screen.state().phase).toBe('results');
    expect(screen.state().players.map((player) => player.connected)).toEqual([true, false]);
  });

  it('returns players to the lobby if a new version no longer has the saved content', () => {
    const { host, screen, players, saved } = startRound();
    const broken = JSON.parse(JSON.stringify(saved).replaceAll('"$ref":"ranking', '"$ref":"removed'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const room = new GameRoom(host, { hosted: true }, broken);
    room.receive(players[0].connection, 'player:rejoin', [{ playerId: players[0].connection.playerId, secret: saved.secrets[0][1] }], () => {});
    expect(screen.state().phase).toBe('lobby');
    expect(screen.state().players.map((player) => [player.name, player.score])).toEqual([['Ada', 0], ['Bo', 0]]);
    vi.restoreAllMocks();
  });
});
