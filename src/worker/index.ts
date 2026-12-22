/**
 * Cloudflare entry point. Static files are served by Workers Static Assets; this Worker only
 * handles the API, lobby WebSockets and health check (see `run_worker_first` in wrangler.jsonc).
 */
import { WS_PATH } from '../shared/protocol';
import { generateLobbyCode, hashToken, LOBBY_CODE_PATTERN, randomHex } from '../room/tokens';
import { findPreview, PREVIEW_CACHE_SECONDS, renderJoinQr } from '../room/web';
import type { LobbyRoom } from './lobbyRoom';
import type { LobbyRegistry } from './registry';

export { LobbyRoom } from './lobbyRoom';
export { LobbyRegistry } from './registry';

export interface Env {
  ASSETS: Fetcher;
  LOBBY: DurableObjectNamespace<LobbyRoom>;
  REGISTRY: DurableObjectNamespace<LobbyRegistry>;
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

const isSameOrigin = (request: Request, url: URL) => request.headers.get('origin') === url.origin;

async function createLobby(request: Request, url: URL, env: Env): Promise<Response> {
  if (!isSameOrigin(request, url)) return json({ error: 'Invalid origin' }, 403);
  const registry = env.REGISTRY.getByName('registry');
  // Only a hash of the address is kept, and only for the rate-limit window.
  const reservation = await registry.reserve(await hashToken(request.headers.get('cf-connecting-ip') ?? 'unknown'));
  if (reservation === 'rate-limited') return json({ error: 'Too many lobbies created. Try again later.' }, 429);
  if (reservation === 'full') return json({ error: 'Too many lobbies are open. Try again later.' }, 503);
  const hostToken = randomHex(32);
  const hostTokenHash = await hashToken(hostToken);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateLobbyCode();
    if (!(await env.LOBBY.getByName(code).create(code, hostTokenHash))) continue;
    await registry.add(code);
    return json({ code, hostToken });
  }
  return json({ error: 'Too many lobbies are open. Try again later.' }, 503);
}

async function joinInfo(request: Request, url: URL, code: string, env: Env): Promise<Response> {
  if (!LOBBY_CODE_PATTERN.test(code)) return json({ error: 'Lobby not found' }, 404);
  const access = await env.LOBBY.getByName(code).checkHost(request.headers.get('x-host-token'));
  if (access === 'not-found') return json({ error: 'Lobby not found' }, 404);
  if (access === 'forbidden') return json({ error: 'Not the host' }, 403);
  const joinUrl = `${url.origin}/join/${code}`;
  return json({ code, joinUrl, lanFound: true, hosted: true, qrSvg: await renderJoinQr(joinUrl) });
}

async function preview(id: string, url: URL, ctx: ExecutionContext): Promise<Response> {
  // The Cache API is per data centre and only works on custom domains, but saves Deezer lookups there.
  const cacheKey = new Request(`${url.origin}/api/preview/${id}`);
  const cached = await caches.default.match(cacheKey);
  if (cached) return cached;
  const result = await findPreview(id);
  if (result.status !== 302) return new Response(null, { status: result.status, headers: { 'Cache-Control': 'no-store' } });
  const response = new Response(null, {
    status: 302,
    headers: { Location: result.url, 'Cache-Control': `public, max-age=${PREVIEW_CACHE_SECONDS}` },
  });
  ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
  return response;
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith(WS_PATH)) {
      if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'Expected a WebSocket' }, 426);
      if (!isSameOrigin(request, url)) return json({ error: 'Invalid origin' }, 403);
      const code = pathname.slice(WS_PATH.length).toUpperCase();
      // Unknown codes are answered by the lobby itself, so the client can tell the player.
      if (!LOBBY_CODE_PATTERN.test(code)) return json({ error: 'Lobby not found' }, 404);
      return env.LOBBY.getByName(code).fetch(request);
    }
    if (pathname === '/api/lobbies' && request.method === 'POST') return createLobby(request, url, env);

    if (request.method === 'GET' || request.method === 'HEAD') {
      const join = pathname.match(/^\/api\/lobbies\/([^/]+)\/join-info$/);
      if (join) return joinInfo(request, url, join[1].toUpperCase(), env);
      const track = pathname.match(/^\/api\/preview\/([^/]+)$/);
      if (track) return preview(track[1], url, ctx);
      if (pathname === '/api/launcher-status') return json({ launchedByApp: false });
      if (pathname === '/health') return json({ ok: true });
    }
    if (pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
