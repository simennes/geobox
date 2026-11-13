import { createHash, timingSafeEqual } from 'node:crypto';
import cookieSession from 'cookie-session';
import type { Express, Request, RequestHandler } from 'express';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Server } from 'socket.io';

export interface HostedAccess {
  publicOrigin: string;
  hostPassword: string;
  joinCode: string;
  sessionSecret: string;
}

export function readHostedAccess(environment: NodeJS.ProcessEnv): HostedAccess | null {
  const publicUrl = environment.GEOBOX_PUBLIC_URL ?? environment.RENDER_EXTERNAL_URL;
  if (!publicUrl && environment.NODE_ENV !== 'production') return null;
  if (!publicUrl) throw new Error('Set GEOBOX_PUBLIC_URL for production');
  const parsed = new URL(publicUrl);
  const local = ['127.0.0.1', 'localhost'].includes(parsed.hostname);
  if ((!local && parsed.protocol !== 'https:') || !['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error('GEOBOX_PUBLIC_URL must be an HTTPS origin (HTTP is allowed only on loopback for testing)');
  }
  const hostPassword = environment.GEOBOX_HOST_PASSWORD ?? '';
  const joinCode = environment.GEOBOX_JOIN_CODE ?? '';
  const sessionSecret = environment.GEOBOX_SESSION_SECRET ?? '';
  if (hostPassword.length < 16 || hostPassword.length > 256 || joinCode.length < 6 || joinCode.length > 256 || sessionSecret.length < 32) {
    throw new Error('Set GEOBOX_HOST_PASSWORD (16-256 characters), GEOBOX_JOIN_CODE (6-256) and GEOBOX_SESSION_SECRET (32+)');
  }
  return { publicOrigin: parsed.origin, hostPassword, joinCode, sessionSecret };
}

function matchesCredential(input: unknown, expected: string): boolean {
  if (typeof input !== 'string' || input.length > 256) return false;
  return timingSafeEqual(createHash('sha256').update(input).digest(), createHash('sha256').update(expected).digest());
}

function hasCurrentSession(request: Request): boolean {
  return typeof request.session?.expiresAt === 'number' && request.session.expiresAt > Date.now();
}

export function requireHostAccess(config: HostedAccess | null): RequestHandler {
  return (request, response, next) => {
    if (!config || (hasCurrentSession(request) && request.session?.host === true)) next();
    else response.status(403).json({ error: 'Host sign-in required' });
  };
}

export function installHostedAccess(app: Express, io: Server, config: HostedAccess | null): void {
  const sessionLifetime = 8 * 60 * 60 * 1000;
  if (config) {
    app.set('trust proxy', 1);
    const sessionMiddleware = cookieSession({
      name: 'geobox-access', keys: [config.sessionSecret], httpOnly: true,
      sameSite: 'strict', secure: config.publicOrigin.startsWith('https:'), maxAge: sessionLifetime,
    });
    app.use(sessionMiddleware);
    io.engine.use(sessionMiddleware);
  }
  app.get('/api/access', (request, response) => {
    response.set('Cache-Control', 'no-store');
    const current = hasCurrentSession(request);
    response.json({ hosted: config !== null, host: current && request.session?.host === true, member: current && request.session?.member === true });
  });
  if (!config) return;

  app.post('/api/access/logout', (request, response) => {
    if (request.get('origin') !== config.publicOrigin) {
      response.sendStatus(403);
      return;
    }
    request.session = null;
    response.set('Cache-Control', 'no-store').json({ ok: true });
  });
  const limitLoginAttempts = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, skipSuccessfulRequests: true });
  app.post('/api/access', limitLoginAttempts, express.json({ limit: '2kb' }), (request, response) => {
    response.set('Cache-Control', 'no-store');
    if (request.get('origin') !== config.publicOrigin) {
      response.status(403).json({ error: 'Invalid origin' });
      return;
    }
    const host = request.body?.role === 'host';
    if (!matchesCredential(request.body?.credential, host ? config.hostPassword : config.joinCode)) {
      response.status(401).json({ error: host ? 'Incorrect host password' : 'Incorrect join code' });
      return;
    }
    request.session = { host, member: true, expiresAt: Date.now() + sessionLifetime };
    response.json({ ok: true });
  });

  io.use((socket, next) => {
    const request = socket.request as Request;
    if (socket.handshake.headers.origin !== config.publicOrigin || !hasCurrentSession(request) || request.session?.member !== true) {
      next(new Error('Sign in to Geobox again'));
      return;
    }
    socket.data.isHost = request.session.host === true;
    const expiryTimer = setTimeout(() => socket.disconnect(true), request.session.expiresAt - Date.now());
    socket.once('disconnect', () => clearTimeout(expiryTimer));
    let windowStarted = Date.now();
    let eventCount = 0;
    socket.use((_event, nextEvent) => {
      if (Date.now() - windowStarted >= 1000) {
        windowStarted = Date.now();
        eventCount = 0;
      }
      if (++eventCount > 120) socket.disconnect(true);
      else nextEvent();
    });
    next();
  });
}