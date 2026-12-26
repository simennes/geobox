import { useEffect, useRef, useState } from 'react';
import type { MapViewport, PlayerAction } from '../shared/events';
import { WS_PATH } from '../shared/protocol';
import type { PublicState, RoundView } from '../shared/types';
import { setUiLanguage, translateUiText } from './i18n';
import { GameSocket } from './socket';

export const socket = new GameSocket();

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && socket.wake());
  window.addEventListener('online', () => socket.wake());
}

const HOST_TOKEN_PREFIX = 'geobox.hostToken:';

export function normalizeLobbyCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function loadHostToken(code: string): string | null {
  return localStorage.getItem(HOST_TOKEN_PREFIX + code);
}

export const playerIdentityKey = (code: string) => `geobox.player:${code}`;

export function forgetLobby(code: string): void {
  localStorage.removeItem(HOST_TOKEN_PREFIX + code);
  localStorage.removeItem(playerIdentityKey(code));
}

export function confirmDisband(): void {
  if (window.confirm(translateUiText('Disband the lobby? Everyone is sent back to the main page.'))) socket.emit('host:disband');
}

/** Creates a lobby and remembers this browser as its host. Returns the new lobby code. */
export async function createLobby(): Promise<string> {
  const response = await fetch('/api/lobbies', { method: 'POST' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? (response.status === 429 ? 'Too many lobbies created. Try again later.' : 'Could not create a lobby'));
  localStorage.setItem(HOST_TOKEN_PREFIX + result.code, result.hostToken);
  return result.code;
}

let currentLobby = '';

export function getLobbyCode(): string {
  return currentLobby;
}

export function connectToLobby(code: string, hostToken?: string | null): void {
  currentLobby = code;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket.configure(`${protocol}//${window.location.host}${WS_PATH}${encodeURIComponent(code)}`, hostToken);
  socket.connect();
}

export const GAME_LENGTHS = [
  { label: 'Quick', targetScore: 15 },
  { label: 'Normal', targetScore: 30 },
  { label: 'Long', targetScore: 50 },
];

/** True while an answer is shown and the round waits for the host to press Next. */
export function canAdvanceRound(view: RoundView): boolean {
  if ('reveal' in view) return view.reveal !== null;
  return 'turn' in view && view.turn.paused;
}

export function useGameState() {
  const [state, setState] = useState<PublicState | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [connected, setConnected] = useState(socket.connected);

  useEffect(() => {
    const onState = (next: PublicState) => {
      setUiLanguage(next.settings.language ?? 'en');
      setClockOffset(next.serverNow - Date.now());
      setState(next);
    };
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    socket.on('state', onState);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    // The socket may have connected between the first render and subscribing.
    setConnected(socket.connected);
    return () => {
      socket.off('state', onState);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  useOverdueSync(state);
  return { state, clockOffset, connected };
}

/** How long past a deadline the server may be before this device asks what happened, and how often it asks again. */
const OVERDUE_MS = 1_000;
const OVERDUE_RETRY_MS = 2_500;

/** Gets a round going again if its timer has run out but the server's timer is late or this connection is dead. */
export function useOverdueSync(state: PublicState | null): void {
  useEffect(() => {
    const deadline = findDeadline(state?.round?.view);
    if (!state || deadline === null) return;
    const check = () => {
      socket.wake();
      socket.emit('sync');
      timer = setTimeout(check, OVERDUE_RETRY_MS);
    };
    let timer = setTimeout(check, Math.max(OVERDUE_RETRY_MS, deadline - state.serverNow + OVERDUE_MS));
    return () => clearTimeout(timer);
  }, [state]);
}

/** Live text the active player is typing. Cleared when the turn moves on. */
export function useDraft(activePlayerId: string | null, turnKey: unknown): string {
  const [draft, setDraft] = useState({ playerId: '', text: '' });
  useEffect(() => {
    const onDraft = (next: { playerId: string; text: string }) => setDraft(next);
    socket.on('draft', onDraft);
    return () => {
      socket.off('draft', onDraft);
    };
  }, []);
  useEffect(() => setDraft({ playerId: '', text: '' }), [turnKey]);
  return draft.playerId === activePlayerId ? draft.text : '';
}

/** Zoom and selection of the active player's map. Cleared when the turn moves on. */
export function useLiveMapViewport(activePlayerId: string | null): MapViewport | null {
  const [live, setLive] = useState<{ playerId: string; view: MapViewport } | null>(null);
  useEffect(() => {
    const onMapView = (next: { playerId: string; view: MapViewport }) => setLive(next);
    socket.on('mapView', onMapView);
    return () => {
      socket.off('mapView', onMapView);
    };
  }, []);
  useEffect(() => setLive(null), [activePlayerId]);
  return live && live.playerId === activePlayerId ? live.view : null;
}

/** Milliseconds left until a server deadline, corrected for clock differences between devices. */
export function useRemainingMs(deadline: number | null | undefined, clockOffset: number): number {
  const compute = () => (deadline == null ? 0 : Math.max(0, deadline - (Date.now() + clockOffset)));
  const [remaining, setRemaining] = useState(compute);

  useEffect(() => {
    setRemaining(compute());
    if (deadline == null) return;
    const id = setInterval(() => setRemaining(compute()), 100);
    return () => clearInterval(id);
  }, [deadline, clockOffset]);

  return remaining;
}

export function findDeadline(view: RoundView | undefined): number | null {
  if (!view) return null;
  if ('turn' in view) return view.turn.paused ? null : view.turn.deadline;
  return 'deadline' in view ? view.deadline : null;
}

/** Calls onSecond with 5, 4, 3, 2 and 1 as a deadline gets close. */
export function useLastSeconds(deadline: number | null, clockOffset: number, onSecond: (second: number) => void): void {
  const callback = useRef(onSecond);
  callback.current = onSecond;
  useEffect(() => {
    if (deadline === null) return;
    let last = Infinity;
    const timer = setInterval(() => {
      const second = Math.ceil((deadline - (Date.now() + clockOffset)) / 1000);
      if (second < last && second >= 1 && second <= 5) callback.current(second);
      last = second;
    }, 100);
    return () => clearInterval(timer);
  }, [deadline, clockOffset]);
}

const ACTION_TIMEOUT_MS = 6_000;

/** Resolves to an error message, or null if the action counted. A lost connection must not leave the buttons locked. */
export function sendAction(action: PlayerAction): Promise<string | null> {
  return new Promise((resolve) =>
    socket.timeout(ACTION_TIMEOUT_MS).emit('player:act', action, (error, res) => resolve(error ? 'Could not reach the server. Try again.' : res.ok ? null : res.error)),
  );
}
