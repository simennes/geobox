import { createServer, type Server as HttpServer } from 'node:http';
import { MODES } from '../game/modes';
import express from 'express';
import { Server } from 'socket.io';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from '../shared/events';
import type { PublicState } from '../shared/types';
import { translateGameText } from '../shared/i18n';
import { SURVEY_TOPICS } from '../game/content/pointlessSurvey';
import { createSeededRng } from '../game/util';
import { RuleError } from '../game/rules';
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

function receiveState(client: GameClient, matches: (state: PublicState) => boolean = () => true): Promise<PublicState> {
  return new Promise((resolve) => {
    const onState = (state: PublicState) => {
      if (!matches(state)) return;
      client.off('state', onState);
      resolve(state);
    };
    client.on('state', onState);
  });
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
    const secondIdentity = await second.emitWithAck('player:join', { name: 'Second', avatar: 'cat' });
    if (!secondIdentity.ok) throw new Error(secondIdentity.error);
    let statePromise = receiveState(host);
    expect((await host.emitWithAck('host:startGame')).ok).toBe(true);
    const board = await statePromise;
    expect(board.phase).toBe('board');
    expect(board.board).toHaveLength(9);
    statePromise = receiveState(host, (state) => state.hostPlayerId === identity.playerId);
    host.emit('host:setHostPlayer', identity.playerId);
    await statePromise;
    statePromise = receiveState(host, (state) => state.phase === 'intro');
    expect([identity.playerId, secondIdentity.playerId]).toContain(board.pickerId);
    (board.pickerId === identity.playerId ? first : second).emit('player:pickTile', board.board[0].id);
    const intro = await statePromise;
    expect(intro.intro?.modeId).toBe(board.board[0].modeId);
    expect(intro.round).toBeNull();
    statePromise = receiveState(host);
    first.emit('player:pickTile', board.board[0].id);
    expect(await first.emitWithAck('host:updateSettings', { showTutorials: true })).toEqual({ ok: true });
    expect((await statePromise).intro?.error).toBeNull();
    expect(await second.emitWithAck('host:skipIntro')).toEqual({ ok: false, error: 'Not the host' });
    expect(await second.emitWithAck('player:act', { type: 'answer', text: 'Norway' })).toEqual({ ok: false, error: 'No round is running' });
    statePromise = receiveState(host, (state) => state.phase === 'round');
    expect(await first.emitWithAck('host:skipIntro')).toEqual({ ok: true });
    expect((await statePromise).phase).toBe('round');
    statePromise = receiveState(host, (state) => state.phase === 'results');
    host.emit('host:endRound');
    expect((await statePromise).phase).toBe('results');
    statePromise = receiveState(host, (state) => state.phase === 'board');
    host.emit('host:continue');
    const nextBoard = await statePromise;
    expect(await second.emitWithAck('host:updateSettings', { showTutorials: false })).toEqual({ ok: false, error: 'Not the host' });
    expect(await first.emitWithAck('host:updateSettings', { showTutorials: false })).toEqual({ ok: true });
    statePromise = receiveState(host, (state) => state.phase === 'round');
    (nextBoard.pickerId === identity.playerId ? first : second).emit('player:pickTile', nextBoard.board.find((tile) => !tile.used)!.id);
    const immediate = await statePromise;
    expect(immediate.intro).toBeNull();
    expect(immediate.settings.showTutorials).toBe(false);
    expect(immediate.round?.doubleOpenUntil).toBeGreaterThan(immediate.serverNow + 9_000);
    first.disconnect();
    const reconnected = (await connectPlayer('player')).client;
    expect((await reconnected.emitWithAck('player:rejoin', { playerId: identity.playerId, secret: 'wrong' })).ok).toBe(false);
    expect((await reconnected.emitWithAck('player:rejoin', { playerId: identity.playerId, secret: identity.secret })).ok).toBe(true);
    statePromise = receiveState(host);
    host.emit('host:backToLobby');
    expect((await statePromise).phase).toBe('lobby');
  });

  it.each([true, false])('shows a round-start error and lets the host retry with tutorials %s', async (showTutorials) => {
    const host = (await connectPlayer('host')).client;
    for (const name of ['First', 'Second']) {
      const player = (await connectPlayer('player')).client;
      expect((await player.emitWithAck('player:join', { name, avatar: '' })).ok).toBe(true);
    }
    const mode = MODES.find((entry) => entry.id === 'nameIt')!;
    const disabledModes = MODES.filter((entry) => entry !== mode).map((entry) => entry.id);
    expect(await host.emitWithAck('host:updateSettings', { disabledModes, showTutorials })).toEqual({ ok: true });
    const boardPromise = receiveState(host, (state) => state.phase === 'board');
    expect(await host.emitWithAck('host:startGame')).toEqual({ ok: true });
    const board = await boardPromise;
    vi.spyOn(mode, 'start').mockImplementationOnce(() => { throw new RuleError('Not enough items for this round'); });
    const introPromise = receiveState(host, (state) => state.phase === 'intro');
    const failedPromise = receiveState(host, (state) => state.intro?.error !== null && state.intro?.error !== undefined);
    host.emit('host:pickTile', board.board[0].id);
    await introPromise;

    if (showTutorials) expect(await host.emitWithAck('host:skipIntro')).toEqual({ ok: false, error: 'Not enough items for this round' });
    const failed = await failedPromise;
    expect(failed.intro).toMatchObject({ error: 'Not enough items for this round' });
    expect(failed.round).toBeNull();

    const roundPromise = receiveState(host, (state) => state.phase === 'round');
    expect(await host.emitWithAck('host:skipIntro')).toEqual({ ok: true });
    expect((await roundPromise).round?.modeId).toBe('nameIt');
  });

  it('acknowledges Party Mode validation and enables it for six joined players', async () => {
    const host = (await connectPlayer('host')).client;
    expect((await host.emitWithAck('host:hello')).ok).toBe(true);
    const tooFew = await host.emitWithAck('host:updateSettings', { partyMode: true });
    expect(tooFew).toEqual({ ok: false, error: 'Party Mode requires at least 6 players' });
    let guest: GameClient | undefined;
    for (let i = 1; i <= 6; i++) {
      guest = (await connectPlayer('player')).client;
      expect((await guest.emitWithAck('player:join', { name: `Player ${i}`, avatar: '' })).ok).toBe(true);
    }
    expect(await guest!.emitWithAck('host:updateSettings', { partyMode: true })).toEqual({ ok: false, error: 'Not the host' });
    let statePromise = receiveState(host);
    expect((await host.emitWithAck('host:updateSettings', { partyMode: true })).ok).toBe(true);
    expect((await statePromise).settings.partyMode).toBe(true);
    statePromise = receiveState(host);
    expect((await host.emitWithAck('host:startGame')).ok).toBe(true);
    expect((await statePromise).phase).toBe('board');
    expect(await host.emitWithAck('host:updateSettings', { partyMode: false })).toEqual({ ok: false, error: 'Party Mode can only be changed in the lobby' });
  });

  it('runs a simultaneous round with eleven connected players', async () => {
    const host = (await connectPlayer('host')).client;
    expect((await host.emitWithAck('host:hello')).ok).toBe(true);
    const playerCookie = (await signIn('player')).cookie;
    const players: { client: GameClient; id: string }[] = [];
    for (let i = 1; i <= 11; i++) {
      const client = createGameClient(playerCookie);
      const connected = receiveState(client);
      client.connect();
      await connected;
      const joined = await client.emitWithAck('player:join', { name: `Player ${i}`, avatar: '' });
      if (!joined.ok) throw new Error(joined.error);
      players.push({ client, id: joined.playerId });
    }
    const disabledModes = MODES.map((mode) => mode.id).filter((id) => id !== 'higherLower');
    expect((await host.emitWithAck('host:updateSettings', { language: 'nb', partyMode: true, disabledModes })).ok).toBe(true);
    vi.spyOn(Math, 'random').mockImplementation(createSeededRng(1));
    const boardPromise = receiveState(host, (state) => state.phase === 'board');
    expect((await host.emitWithAck('host:startGame')).ok).toBe(true);
    const board = await boardPromise;
    const tile = board.board.find((entry) => entry.modeId === 'higherLower');
    if (!tile) throw new Error('Expected a higher/lower tile');
    const introPromise = receiveState(host, (state) => state.phase === 'intro');
    const roundPromise = receiveState(host, (state) => state.round?.view.kind === 'partyHigherLower');
    host.emit('host:pickTile', tile.id);
    await introPromise;
    expect(await host.emitWithAck('host:skipIntro')).toEqual({ ok: true });
    const round = await roundPromise;
    if (round.round?.view.kind !== 'partyHigherLower') throw new Error('Expected party comparison');
    expect(round.round.view.order).toHaveLength(11);

    const pendingPromise = receiveState(host, (state) => state.round?.view.kind === 'partyHigherLower' && state.round.view.answered.length === 1);
    expect((await players[0].client.emitWithAck('player:act', { type: 'higher', higher: true })).ok).toBe(true);
    const pending = await pendingPromise;
    if (pending.round?.view.kind !== 'partyHigherLower') throw new Error('Expected party comparison');
    expect(pending.round.view.reveal).toBeNull();
    expect(pending.round.view.next?.display).toBeUndefined();
    const revealPromise = receiveState(host, (state) => state.round?.view.kind === 'partyHigherLower' && state.round.view.reveal !== null);
    const responses = await Promise.all(players.slice(1).map(({ client }, index) => client.emitWithAck('player:act', { type: 'higher', higher: index < 5 })));
    expect(responses.every((response) => response.ok)).toBe(true);
    const revealed = await revealPromise;
    const view = revealed.round?.view;
    if (view?.kind !== 'partyHigherLower' || !view.reveal) throw new Error('Expected party comparison reveal');
    expect(Object.keys(view.reveal.answers)).toHaveLength(11);
    for (const { id } of players) expect(view.scores[id]).toBe(view.reveal.answers[id].correct ? 1 : 0);

    const nextPromise = receiveState(host, (state) => state.round?.view.kind === 'partyHigherLower' && state.round.view.index === 1);
    host.emit('host:next');
    await nextPromise;
    const eliminated = players.find(({ id }) => !view.reveal!.answers[id].correct);
    if (!eliminated) throw new Error('Expected an eliminated player');
    expect(await eliminated.client.emitWithAck('player:act', { type: 'higher', higher: true })).toEqual({ ok: false, error: "You're out" });
    const resultsPromise = receiveState(host, (state) => state.phase === 'results');
    host.emit('host:endRound');
    const results = await resultsPromise;
    expect(results.lastResult?.entries).toHaveLength(11);
    for (const entry of results.lastResult!.entries) expect(entry.metric).toBe(view.scores[entry.playerId]);
  });

  it('reveals survey answers together for eleven hosted Party Mode players', async () => {
    const host = (await connectPlayer('host')).client;
    expect((await host.emitWithAck('host:hello')).ok).toBe(true);
    const playerCookie = (await signIn('player')).cookie;
    const players: { client: GameClient; id: string }[] = [];
    for (let i = 1; i <= 11; i++) {
      const client = createGameClient(playerCookie);
      const connected = receiveState(client);
      client.connect();
      await connected;
      const joined = await client.emitWithAck('player:join', { name: `Player ${i}`, avatar: '' });
      if (!joined.ok) throw new Error(joined.error);
      players.push({ client, id: joined.playerId });
    }
    const disabledModes = MODES.map((mode) => mode.id).filter((id) => id !== 'pointless');
    expect((await host.emitWithAck('host:updateSettings', { language: 'nb', partyMode: true, disabledModes })).ok).toBe(true);
    vi.spyOn(Math, 'random').mockImplementation(createSeededRng(1));
    const boardPromise = receiveState(host, (state) => state.phase === 'board');
    expect((await host.emitWithAck('host:startGame')).ok).toBe(true);
    const tile = (await boardPromise).board.find((entry) => entry.modeId === 'pointless');
    if (!tile) throw new Error('Expected a Pointless tile');
    const introPromise = receiveState(host, (state) => state.phase === 'intro');
    const questionPromise = receiveState(host, (state) => state.round?.view.kind === 'pointless');
    host.emit('host:pickTile', tile.id);
    await introPromise;
    expect(await host.emitWithAck('host:skipIntro')).toEqual({ ok: true });
    const questionState = await questionPromise;
    const questionView = questionState.round?.view;
    if (questionView?.kind !== 'pointless') throw new Error('Expected survey question');
    const question = SURVEY_TOPICS.flatMap((topic) => topic.questions).find((entry) => translateGameText(entry.prompt, 'nb') === questionView.prompt)!;
    const rare = question.answers.find((answer) => answer.named === 0)!;
    const common = question.answers.find((answer) => answer.named > 0)!;

    const pendingPromise = receiveState(host, (state) => state.round?.view.kind === 'pointless' && state.round.view.answered.length === 1);
    expect((await players[0].client.emitWithAck('player:act', { type: 'answer', text: rare.labelNb })).ok).toBe(true);
    const pending = await pendingPromise;
    if (pending.round?.view.kind !== 'pointless') throw new Error('Expected survey question');
    expect(pending.round.view.reveal).toBeNull();
    expect(JSON.stringify(pending.round.view)).not.toContain(rare.labelNb);

    const revealPromise = receiveState(host, (state) => state.round?.view.kind === 'pointless' && state.round.view.reveal !== null);
    const responses = await Promise.all(players.slice(1).map(({ client }) => client.emitWithAck('player:act', { type: 'answer', text: common.labelNb })));
    expect(responses.every((response) => response.ok)).toBe(true);
    const revealed = (await revealPromise).round?.view;
    if (revealed?.kind !== 'pointless' || !revealed.reveal) throw new Error('Expected survey reveal');
    expect(Object.keys(revealed.reveal.answers)).toHaveLength(11);
    expect(revealed.reveal.answers[players[0].id]).toMatchObject({ label: rare.labelNb, score: 0, points: 101 });
    expect(revealed.scores[players[1].id]).toBeLessThan(101);

    const nextPromise = receiveState(host, (state) => state.round?.view.kind === 'pointless' && state.round.view.index === 1);
    host.emit('host:next');
    expect((await nextPromise).round?.view.kind).toBe('pointless');
  });
});