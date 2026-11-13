import { createServer, type Server as HttpServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from '../shared/events';
import type { PublicState } from '../shared/types';
import { installHostedAccess, readHostedAccess, requireHostAccess, type HostedAccess } from './access';
import { GameServer } from './game';

type GameClient = Socket<ServerToClientEvents, ClientToServerEvents>;
const config: HostedAccess = {
  publicOrigin: 'https://geobox.example', hostPassword: 'test-host-password-only',
  joinCode: 'test-code', sessionSecret: 'test-session-secret-not-for-deployment',
};
let httpServer: HttpServer;
let gameIo: Server;
let serverUrl: string;
let clients: GameClient[];

beforeEach(async () => {
  clients = [];
  const app = express();
  httpServer = createServer(app);
  const typedIo = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer);
  gameIo = typedIo;
  installHostedAccess(app, typedIo, config);
  new GameServer(typedIo, { hosted: true });
  app.get('/api/join-info', requireHostAccess(config), (_request, response) => response.json({ joinCode: config.joinCode }));
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const address = httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Missing test address');
  serverUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const client of clients) client.disconnect();
  await new Promise<void>((resolve) => gameIo.close(() => resolve()));
});

async function signIn(role: 'host' | 'player', credential = role === 'host' ? config.hostPassword : config.joinCode, origin = config.publicOrigin) {
  const response = await fetch(`${serverUrl}/api/access`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' },
    body: JSON.stringify({ role, credential }),
  });
  const cookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  return { response, cookie };
}

function createGameClient(cookie = '', origin = config.publicOrigin): GameClient {
  const client: GameClient = createClient(serverUrl, {
    transports: ['websocket'], autoConnect: false, reconnection: false, timeout: 1500,
    extraHeaders: { Cookie: cookie, Origin: origin },
  });
  clients.push(client);
  return client;
}

function receiveState(client: GameClient): Promise<PublicState> {
  return new Promise((resolve) => client.once('state', resolve));
}

async function connectPlayer(role: 'host' | 'player') {
  const { cookie } = await signIn(role);
  const client = createGameClient(cookie);
  const statePromise = receiveState(client);
  client.connect();
  return { client, state: await statePromise };
}

describe('hosted access', () => {
  it('requires safe production configuration and preserves local mode', () => {
    expect(readHostedAccess({})).toBeNull();
    expect(() => readHostedAccess({ NODE_ENV: 'production' })).toThrow('GEOBOX_PUBLIC_URL');
    expect(() => readHostedAccess({ GEOBOX_PUBLIC_URL: 'http://example.com' })).toThrow('HTTPS');
    expect(() => readHostedAccess({ GEOBOX_PUBLIC_URL: config.publicOrigin })).toThrow('GEOBOX_HOST_PASSWORD');
    expect(readHostedAccess({ RENDER_EXTERNAL_URL: config.publicOrigin, GEOBOX_HOST_PASSWORD: config.hostPassword, GEOBOX_JOIN_CODE: config.joinCode, GEOBOX_SESSION_SECRET: config.sessionSecret })).toEqual(config);
  });

  it('rejects incorrect credentials and cross-origin sign-in', async () => {
    expect((await signIn('host', 'wrong')).response.status).toBe(401);
    expect((await signIn('player', 'wrong')).response.status).toBe(401);
    expect((await signIn('host', config.hostPassword, 'https://stranger.example')).response.status).toBe(403);
  });

  it('issues secure signed cookies and protects join information', async () => {
    const { cookie, response } = await signIn('host');
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()[0]).toMatch(/httponly/i);
    expect(response.headers.getSetCookie()[0]).toMatch(/secure/i);
    expect(response.headers.getSetCookie()[0]).toMatch(/samesite=strict/i);
    expect(await (await fetch(`${serverUrl}/api/access`, { headers: { Cookie: cookie } })).json()).toEqual({ hosted: true, host: true, member: true });
    expect((await fetch(`${serverUrl}/api/join-info`)).status).toBe(403);
    expect((await fetch(`${serverUrl}/api/join-info`, { headers: { Cookie: (await signIn('player')).cookie } })).status).toBe(403);
    expect((await fetch(`${serverUrl}/api/join-info`, { headers: { Cookie: cookie } })).status).toBe(200);
    const tampered = cookie.replace('geobox-access=', 'geobox-access=invalid');
    expect((await fetch(`${serverUrl}/api/join-info`, { headers: { Cookie: tampered } })).status).toBe(403);
  });

  it('rejects unauthenticated and cross-origin socket connections without exposing state', async () => {
    const cookie = (await signIn('host')).cookie;
    for (const client of [createGameClient(), createGameClient(cookie, 'https://stranger.example')]) {
      const receivePublicState = vi.fn();
      client.on('state', receivePublicState);
      const errorPromise = new Promise<Error>((resolve) => client.once('connect_error', resolve));
      client.connect();
      expect((await errorPromise).message).toBe('Sign in to Geobox again');
      expect(receivePublicState).not.toHaveBeenCalled();
    }
  });

  it('does not grant host privileges to the first player or trust loopback in hosted mode', async () => {
    const { client } = await connectPlayer('player');
    expect((await client.emitWithAck('host:hello')).ok).toBe(false);
    const statePromise = receiveState(client);
    expect((await client.emitWithAck('player:join', { name: 'First', avatar: 'fox' })).ok).toBe(true);
    expect((await statePromise).hostPlayerId).toBeNull();
    expect((await client.emitWithAck('host:startGame')).ok).toBe(false);
    expect((await client.emitWithAck('player:join', { name: 'Duplicate', avatar: 'cat' })).ok).toBe(false);
  });

  it('authorizes the host, disables hosted debug, and requires explicit phone-host delegation', async () => {
    const host = (await connectPlayer('host')).client;
    const guest = (await connectPlayer('player')).client;
    expect((await host.emitWithAck('host:hello')).ok).toBe(true);
    const joined = await guest.emitWithAck('player:join', { name: 'Guest', avatar: 'fox' });
    if (!joined.ok) throw new Error(joined.error);
    let statePromise = receiveState(host);
    host.emit('host:updateSettings', { debug: true });
    expect((await statePromise).settings.debug).toBe(false);
    statePromise = receiveState(host);
    host.emit('host:setHostPlayer', joined.playerId);
    expect((await statePromise).hostPlayerId).toBe(joined.playerId);
    const startResponse = await guest.emitWithAck('host:startGame');
    expect(startResponse.ok).toBe(false);
    if (!startResponse.ok) expect(startResponse.error).not.toBe('Not the host');
    statePromise = receiveState(host);
    host.emit('host:removePlayer', joined.playerId);
    expect((await statePromise).hostPlayerId).toBeNull();
    expect((await guest.emitWithAck('host:startGame')).ok).toBe(false);
  });

  it('rejects expired signed cookies on HTTP and WebSocket access', async () => {
    const { cookie } = await signIn('host');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 9 * 60 * 60 * 1000);
    expect((await fetch(`${serverUrl}/api/join-info`, { headers: { Cookie: cookie } })).status).toBe(403);
    const client = createGameClient(cookie);
    const errorPromise = new Promise<Error>((resolve) => client.once('connect_error', resolve));
    client.connect();
    expect((await errorPromise).message).toBe('Sign in to Geobox again');
  });

  it('rate-limits unsuccessful sign-ins', async () => {
    for (let attempt = 0; attempt < 10; attempt++) expect((await signIn('host', 'wrong')).response.status).toBe(401);
    expect((await signIn('host', 'wrong')).response.status).toBe(429);
  });

  it('clears access cookies on same-origin sign-out', async () => {
    const { cookie } = await signIn('host');
    const response = await fetch(`${serverUrl}/api/access/logout`, { method: 'POST', headers: { Cookie: cookie, Origin: config.publicOrigin, 'X-Forwarded-Proto': 'https' } });
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie().some((value) => value.startsWith('geobox-access=;'))).toBe(true);
    expect((await fetch(`${serverUrl}/api/access/logout`, { method: 'POST', headers: { Cookie: cookie, Origin: 'https://stranger.example' } })).status).toBe(403);
  });

  it('runs a hosted round with two players and verifies reconnect secrets', async () => {
    const host = (await connectPlayer('host')).client;
    const first = (await connectPlayer('player')).client;
    const second = (await connectPlayer('player')).client;
    const identity = await first.emitWithAck('player:join', { name: 'First', avatar: 'fox' });
    if (!identity.ok) throw new Error(identity.error);
    expect((await second.emitWithAck('player:join', { name: 'Second', avatar: 'cat' })).ok).toBe(true);
    let statePromise = receiveState(host);
    expect((await host.emitWithAck('host:startGame')).ok).toBe(true);
    const board = await statePromise;
    expect(board.phase).toBe('board');
    expect(board.board).toHaveLength(9);
    statePromise = receiveState(host);
    host.emit('host:pickTile', board.board[0].id);
    expect((await statePromise).phase).toBe('round');
    statePromise = receiveState(host);
    host.emit('host:endRound');
    expect((await statePromise).phase).toBe('results');
    first.disconnect();
    const reconnected = (await connectPlayer('player')).client;
    expect((await reconnected.emitWithAck('player:rejoin', { playerId: identity.playerId, secret: 'wrong' })).ok).toBe(false);
    expect((await reconnected.emitWithAck('player:rejoin', { playerId: identity.playerId, secret: identity.secret })).ok).toBe(true);
    statePromise = receiveState(host);
    host.emit('host:backToLobby');
    expect((await statePromise).phase).toBe('lobby');
  });
});