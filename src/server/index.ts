import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from '../shared/events';
import { GameServer } from './game';
import { installHostedAccess, readHostedAccess, requireHostAccess } from './access';

const PORT = Number(process.env.PORT ?? 3000);
const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
const production = process.env.NODE_ENV === 'production';
const launchedByApp = !production && process.env.GEOBOX_LAUNCHER === '1';
const hostedAccess = readHostedAccess(process.env);

function findLanAddress(): string | null {
  const candidates = Object.entries(networkInterfaces()).flatMap(([name, infos]) =>
    (infos ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => ({ name, address: i.address })),
  );
  // en0 is the Wi-Fi interface on most Macs.
  return (candidates.find((c) => c.name === 'en0') ?? candidates[0])?.address ?? null;
}

const app = express();
const httpServer = createServer(app);
// destroyUpgrade: false keeps Socket.IO from killing Vite's HMR websocket on the same port.
const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer, {
  destroyUpgrade: false,
  maxHttpBufferSize: 16 * 1024,
});
installHostedAccess(app, io, hostedAccess);
new GameServer(io, { hosted: hostedAccess !== null });

app.get('/api/launcher-status', (_req, res) => {
  res.json({ launchedByApp });
});

app.post('/api/shutdown', (req, res) => {
  const localAddress = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');
  const allowedOrigins = [`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`];
  if (!launchedByApp || !localAddress || !allowedOrigins.includes(req.get('origin') ?? '') || !allowedOrigins.includes(`http://${req.get('host')}`)) {
    res.sendStatus(403);
    return;
  }
  res.on('finish', () => {
    execFile('/bin/launchctl', ['remove', 'local.geobox.game'], () => process.exit(0));
  });
  res.sendStatus(200);
});

app.get('/api/join-info', requireHostAccess(hostedAccess), async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const lanAddress = findLanAddress();
  const joinUrl = hostedAccess ? `${hostedAccess.publicOrigin}/join` : `http://${lanAddress ?? '127.0.0.1'}:${PORT}/join`;
  const qrSvg = await QRCode.toString(joinUrl, { type: 'svg', margin: 1, color: { dark: '#0b1424', light: '#ffffff' } });
  res.json({ joinUrl, qrSvg, lanFound: hostedAccess !== null || lanAddress !== null, joinCode: hostedAccess?.joinCode });
});

// Deezer preview URLs expire, so look them up on demand and cache briefly.
const PREVIEW_CACHE_MS = 30 * 60 * 1000;
const previewCache = new Map<string, { url: string; expires: number }>();
app.get('/api/preview/:id', async (req, res) => {
  const id = req.params.id;
  if (!/^\d{1,15}$/.test(id)) {
    res.status(400).end();
    return;
  }
  const cached = previewCache.get(id);
  if (cached && cached.expires > Date.now()) {
    res.redirect(302, cached.url);
    return;
  }
  try {
    const track = (await (await fetch(`https://api.deezer.com/track/${id}`, { signal: AbortSignal.timeout(8000) })).json()) as { preview?: string };
    if (!track.preview?.startsWith('https://')) {
      res.status(404).end();
      return;
    }
    previewCache.set(id, { url: track.preview, expires: Date.now() + PREVIEW_CACHE_MS });
    res.redirect(302, track.preview);
  } catch {
    res.status(502).end();
  }
});

app.use('/flags', express.static(`${projectRoot}node_modules/flag-icons/flags/4x3`, { maxAge: '7d', immutable: true }));
app.use('/maps/world', express.static(`${projectRoot}node_modules/world-atlas`, { maxAge: '7d', immutable: true }));
app.use('/maps/usa', express.static(`${projectRoot}node_modules/us-atlas`, { maxAge: '7d', immutable: true }));
app.use('/images', express.static(`${projectRoot}data/images`, { maxAge: '7d' }));

app.get('/health', (_req, res) => res.json({ ok: true }));

if (production) {
  app.use(express.static(`${projectRoot}dist/client`));
  app.get(['/', '/host', '/join'], (_req, res) => res.sendFile(`${projectRoot}dist/client/index.html`));
} else {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    configFile: `${projectRoot}vite.config.ts`,
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

httpServer.listen(PORT, '0.0.0.0', () => {
  const lanAddress = findLanAddress();
  console.log(`\n  Geobox is running`);
  console.log(`  Host screen: ${hostedAccess?.publicOrigin ?? `http://127.0.0.1:${PORT}`}/host`);
  console.log(`  Phones join: ${hostedAccess?.publicOrigin ?? `http://${lanAddress ?? '<no network found>'}:${PORT}`}/join\n`);
});
