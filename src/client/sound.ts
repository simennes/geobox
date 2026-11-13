import { useEffect, useRef, useState } from 'react';
import type { PublicState, RoundView } from '../shared/types';

const MUTED_KEY = 'geobox:muted';
let context: AudioContext | null = null;
let muted = localStorage.getItem(MUTED_KEY) === '1';

function getContext(): AudioContext | null {
  if (muted) return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

function playNotes(notes: { freq: number; at: number; length: number; type?: OscillatorType; volume?: number }[]): void {
  const ctx = getContext();
  if (!ctx) return;
  for (const note of notes) {
    const start = ctx.currentTime + note.at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = note.type ?? 'triangle';
    osc.frequency.value = note.freq;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(note.volume ?? 0.2, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + note.length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + note.length + 0.05);
  }
}

export const playCorrectSound = () => playNotes([{ freq: 660, at: 0, length: 0.12 }, { freq: 990, at: 0.09, length: 0.25 }]);
export const playWrongSound = () => playNotes([{ freq: 220, at: 0, length: 0.18, type: 'sawtooth', volume: 0.12 }, { freq: 165, at: 0.15, length: 0.35, type: 'sawtooth', volume: 0.12 }]);
export const playTickSound = () => playNotes([{ freq: 1200, at: 0, length: 0.05, type: 'square', volume: 0.05 }]);
export const playRevealSound = () => playNotes([523, 659, 784].map((freq, i) => ({ freq, at: i * 0.08, length: 0.3 })));
export const playRoundEndSound = () => playNotes([392, 523, 659, 784].map((freq, i) => ({ freq, at: i * 0.1, length: 0.35 })));
export const playVictorySound = () =>
  playNotes([523, 523, 523, 659, 784, 659, 784, 1047].map((freq, i) => ({ freq, at: [0, 0.15, 0.3, 0.45, 0.75, 0.95, 1.1, 1.3][i], length: i === 7 ? 0.9 : 0.25 })));

export function useMuted(): [boolean, () => void] {
  const [value, setValue] = useState(muted);
  const toggle = () => {
    muted = !muted;
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
    setValue(muted);
  };
  return [value, toggle];
}

function findDeadline(view: RoundView | undefined): number | null {
  if (!view) return null;
  if ('turn' in view) return view.turn.paused ? null : view.turn.deadline;
  return 'deadline' in view ? view.deadline : null;
}

/** Plays sounds on the TV as the game state changes. */
export function useGameSounds(state: PublicState | null, clockOffset: number): void {
  const view = state?.round?.view;
  const lastEvent = view && 'turn' in view ? view.turn.lastEvent : null;
  const revealKey = view && 'reveal' in view && view.reveal ? `${state?.round?.number}-${'index' in view ? view.index : 0}` : null;
  const phase = state?.phase;
  const deadline = findDeadline(view);
  const seenEventSeq = useRef(lastEvent?.seq);

  useEffect(() => {
    if (!lastEvent || lastEvent.seq === seenEventSeq.current) return;
    seenEventSeq.current = lastEvent.seq;
    if (lastEvent.correct) playCorrectSound();
    else playWrongSound();
  }, [lastEvent?.seq]);

  useEffect(() => {
    if (revealKey) playRevealSound();
  }, [revealKey]);

  useEffect(() => {
    if (phase === 'results') playRoundEndSound();
    if (phase !== 'gameOver') return;
    // Matches the moment the winner's podium rises.
    const timer = setTimeout(playVictorySound, 1900);
    return () => clearTimeout(timer);
  }, [phase]);

  const lastTickSecond = useRef(Infinity);
  useEffect(() => {
    lastTickSecond.current = Infinity;
  }, [deadline]);
  useEffect(() => {
    if (deadline === null) return;
    const timer = setInterval(() => {
      const second = Math.ceil((deadline - (Date.now() + clockOffset)) / 1000);
      if (second < lastTickSecond.current && second >= 1 && second <= 5) playTickSound();
      lastTickSecond.current = second;
    }, 100);
    return () => clearInterval(timer);
  }, [deadline, clockOffset]);
}
