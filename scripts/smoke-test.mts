/**
 * End-to-end check against a running server: `npm run smoke -- http://127.0.0.1:8787`.
 * Plays every mode over real WebSockets (classic and Party Mode) and checks access control,
 * reconnection, recovery after an idle pause and server-side timers. Creates a few lobbies.
 */
import { readdirSync } from 'node:fs';
import WebSocket from 'ws';
import { chooseRandomAction, listActingPlayerIds } from '../src/game/bots';
import { MODES } from '../src/game/modes';
import { GameSocket } from '../src/client/socket';
import type { PublicState } from '../src/shared/types';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:8787').origin;
const IDLE_MS = Number(process.env.IDLE_MS ?? 20_000);
let failures = 0;
const sockets: GameSocket[] = [];

function check(ok: unknown, label: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures++;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Client {
  socket: GameSocket;
  state: () => PublicState;
  until: (matches: (state: PublicState) => boolean, ms?: number) => Promise<PublicState>;
}

async function connect(code: string, hostToken?: string, origin = base): Promise<Client> {
  const socket = new GameSocket({ createWebSocket: (url) => new WebSocket(url, { headers: { Origin: origin } }), reconnect: false });
  sockets.push(socket);
  let latest: PublicState | null = null;
  const waiting = new Set<() => void>();
  socket.on('state', (state) => {
    latest = state;
    for (const check of [...waiting]) check();
  });
  socket.configure(`${base.replace(/^http/, 'ws')}/ws/${code}`, hostToken);
  const until = (matches: (state: PublicState) => boolean, ms = 10_000) =>
    new Promise<PublicState>((resolve, reject) => {
      const attempt = () => {
        if (!latest || !matches(latest)) return;
        clearTimeout(timer);
        waiting.delete(attempt);
        resolve(latest);
      };
      const timer = setTimeout(() => {
        waiting.delete(attempt);
        reject(new Error(`Timed out waiting for state (phase ${latest?.phase})`));
      }, ms);
      waiting.add(attempt);
      attempt();
    });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
    socket.connect();
  });
  await until(() => true);
  return { socket, state: () => latest!, until };
}

const connectionError = (code: string, origin = base) =>
  connect(code, undefined, origin).then(
    () => null,
    (error: Error) => error.message,
  );

async function createLobby(): Promise<{ code: string; hostToken: string }> {
  const response = await fetch(`${base}/api/lobbies`, { method: 'POST', headers: { Origin: base } });
  if (!response.ok) throw new Error(`Could not create a lobby: ${response.status}`);
  return (await response.json()) as { code: string; hostToken: string };
}

const status = async (path: string, init?: RequestInit) => (await fetch(`${base}${path}`, { redirect: 'manual', ...init })).status;

async function checkStaticFiles(): Promise<void> {
  for (const path of ['/', '/host', '/host/ABC234', '/join', '/join/ABC234']) {
    const response = await fetch(`${base}${path}`);
    check(response.ok && (await response.text()).includes('<div id="root">'), `page ${path}`);
  }
  const image = readdirSync(new URL('../data/images/arms', import.meta.url))[0];
  for (const [path, type] of [['/flags/no.svg', 'svg'], ['/maps/world/countries-50m.json', 'json'], ['/maps/usa/states-10m.json', 'json'], [`/images/arms/${image}`, 'image'], ['/audio/anthems/no.mp3', 'audio'], ['/health', 'json']]) {
    const response = await fetch(`${base}${path}`);
    check(response.ok && response.headers.get('content-type')?.includes(type), `file ${path}`);
  }
  check((await status('/api/preview/3135556')) === 302, 'music preview redirects');
  check((await status('/api/preview/abc')) === 400, 'music preview rejects bad ids');
}

async function checkAccess(code: string, hostToken: string): Promise<void> {
  check((await status('/api/lobbies', { method: 'POST' })) === 403, 'lobby creation needs the site origin');
  check((await status(`/api/lobbies/${code}/join-info`)) === 403, 'join info needs the host token');
  const info = await (await fetch(`${base}/api/lobbies/${code}/join-info`, { headers: { 'X-Host-Token': hostToken } })).json() as { joinUrl: string; qrSvg: string };
  check(info.joinUrl.endsWith(`/join/${code}`) && info.qrSvg.includes('<svg'), `QR join link ${info.joinUrl}`);
  check((await connectionError('ZZZZZZ')) === 'Lobby not found', 'unknown lobby is reported');
  check((await connectionError(code, 'https://stranger.example')) !== null, 'other sites cannot connect');

  const stranger = await connect(code, 'wrong-token');
  check((await stranger.socket.emitWithAck('host:hello')).ok === false, 'wrong host token gets no host rights');
  check((await stranger.socket.emitWithAck('host:startGame')).ok === false, 'guests cannot start the game');

  for (const [label, message] of [['malformed message', 'not json'], ['oversized message', 'x'.repeat(20_000)], ['message before auth', '{"e":"host:startGame","a":[]}']]) {
    const raw = new WebSocket(`${base.replace(/^http/, 'ws')}/ws/${code}`, { headers: { Origin: base } });
    const closed = new Promise<boolean>((resolve) => {
      raw.on('close', () => resolve(true));
      raw.on('error', () => resolve(true));
      setTimeout(() => resolve(false), 5_000);
    });
    raw.on('open', () => raw.send(message));
    check(await closed, `${label} closes the socket`);
  }
}

async function playMode(host: Client, players: (Client & { id: string })[], modeId: string): Promise<void> {
  const disabledModes = MODES.map((m) => m.id).filter((id) => id !== modeId);
  const updated = await host.socket.emitWithAck('host:updateSettings', { disabledModes });
  if (!updated.ok) throw new Error(updated.error);
  const started = await host.socket.emitWithAck('host:startGame');
  if (!started.ok) throw new Error(started.error);
  const board = await host.until((s) => s.phase === 'board');
  host.socket.emit('host:pickTile', board.board[0].id);
  await host.until((s) => s.phase !== 'board');
  if (host.state().phase === 'intro') await host.socket.emitWithAck('host:skipIntro');
  await host.until((s) => s.phase === 'round');

  let moves = 0;
  for (let i = 0; i < 30 && host.state().phase === 'round'; i++) {
    const view = host.state().round?.view;
    if (!view) break;
    const actorId = listActingPlayerIds(view, players.map((p) => p.id))[0];
    const action = actorId && chooseRandomAction(view, Math.random);
    if (!action) break;
    if ((await players.find((p) => p.id === actorId)!.socket.emitWithAck('player:act', action)).ok) moves++;
    await sleep(20);
  }
  if (host.state().phase === 'round') host.socket.emit('host:endRound');
  const results = await host.until((s) => s.phase === 'results');
  check(results.lastResult?.entries.length === players.length, `${modeId}: round scored (${moves} moves)`);
  host.socket.emit('host:backToLobby');
  await host.until((s) => s.phase === 'lobby');
}

async function main(): Promise<void> {
  console.log(`Testing ${base}`);
  await checkStaticFiles();

  const { code, hostToken } = await createLobby();
  await checkAccess(code, hostToken);
  const host = await connect(code, hostToken);
  check((await host.socket.emitWithAck('host:hello')).ok, 'host is recognised');

  const players = await Promise.all(
    Array.from({ length: 8 }, async (_, i) => {
      const client = await connect(code);
      const joined = await client.socket.emitWithAck('player:join', { name: `Player ${i + 1}`, avatar: '' });
      if (!joined.ok) throw new Error(joined.error);
      return { ...client, id: joined.playerId, secret: joined.secret };
    }),
  );
  await host.until((s) => s.players.length === 8);
  check(true, '8 phones joined at once');

  const other = await createLobby();
  const otherHost = await connect(other.code, other.hostToken);
  check(otherHost.state().players.length === 0, 'lobbies are isolated');

  for (const partyMode of [false, true]) {
    const set = await host.socket.emitWithAck('host:updateSettings', { partyMode, language: 'nb', showTutorials: partyMode });
    check(set.ok, `${partyMode ? 'Party' : 'Classic'} Mode`);
    const playable = MODES.filter((mode) => !partyMode || mode.topics.some((topic) => mode.partyEligible?.(topic.id, players.length * 2, 'nb') ?? true));
    for (const mode of playable) {
      try {
        await playMode(host, players, mode.id);
      } catch (error) {
        check(false, `${mode.id}: ${(error as Error).message}`);
        host.socket.emit('host:backToLobby');
        await sleep(500);
      }
    }
  }

  const [first] = players;
  first.socket.disconnect();
  await host.until((s) => s.players.find((p) => p.id === first.id)?.connected === false);
  const back = await connect(code);
  check(!(await back.socket.emitWithAck('player:rejoin', { playerId: first.id, secret: 'wrong' })).ok, 'wrong reconnect secret is refused');
  check((await back.socket.emitWithAck('player:rejoin', { playerId: first.id, secret: first.secret })).ok, 'player reconnects');
  players[0] = { ...back, id: first.id, secret: first.secret };
  await host.until((s) => s.players.find((p) => p.id === first.id)?.connected === true);

  // Leave the lobby idle mid-round so Cloudflare can hibernate it, then continue.
  await host.socket.emitWithAck('host:updateSettings', { partyMode: true, disabledModes: MODES.map((m) => m.id).filter((id) => id !== 'ranking'), turnSeconds: 120, showTutorials: false });
  await host.socket.emitWithAck('host:startGame');
  const board = await host.until((s) => s.phase === 'board');
  host.socket.emit('host:pickTile', board.board[0].id);
  const before = await host.until((s) => s.phase === 'round');
  console.log(`     idle for ${IDLE_MS / 1000}s…`);
  await sleep(IDLE_MS);
  const view = before.round!.view;
  if (view.kind !== 'partyRanking') throw new Error('Expected a ranking round');
  const acted = await players[0].socket.emitWithAck('player:act', { type: 'place', slot: 0 });
  const after = await host.until((s) => s.round?.view.kind === 'partyRanking' && s.round.view.answered.length === 1);
  check(acted.ok && after.round?.view.kind === 'partyRanking' && after.round.view.current?.label === view.current?.label && after.players.length === 8, 'game intact after an idle pause');
  host.socket.emit('host:backToLobby');
  await host.until((s) => s.phase === 'lobby');

  // With no one answering, the server's own timer must end the question.
  await host.socket.emitWithAck('host:updateSettings', { turnSeconds: 5 });
  await host.socket.emitWithAck('host:startGame');
  const timed = await host.until((s) => s.phase === 'board');
  host.socket.emit('host:pickTile', timed.board[0].id);
  const playing = await host.until((s) => s.phase === 'round');
  const draft = await players[0].socket.emitWithAck('player:act', { type: 'place', slot: 0, draft: true });
  check(draft.ok && playing.round!.view.kind === 'partyRanking', 'an unconfirmed placement is accepted');
  const revealed = await host.until((s) => s.phase !== 'round' || (s.round?.view.kind === 'partyRanking' && s.round.view.reveal !== null), 15_000);
  const results = revealed.round?.view.kind === 'partyRanking' ? revealed.round.view.reveal?.answers : undefined;
  check(results?.[players[0].id]?.answered === true && results[players[1].id]?.answered === false, 'round timer fires on the server and locks in the unconfirmed placement');
}

try {
  await main();
} catch (error) {
  check(false, (error as Error).stack ?? String(error));
}
for (const socket of sockets) socket.disconnect();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
