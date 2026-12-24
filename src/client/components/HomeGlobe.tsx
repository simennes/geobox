import { geoGraticule10, geoInterpolate, geoOrthographic, geoPath, type GeoProjection } from 'd3-geo';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AvatarId, HatId } from '../../shared/avatars';
import { translateUiText } from '../i18n';
import { useSourceFeatures, type MapFeature } from '../map';
import { Avatar } from './Avatar';
import { Flag } from './ui';

type LngLat = [number, number];

const STOPS: { place: string; country: string; code: string; at: LngLat }[] = [
  { place: 'Machu Picchu', country: 'Peru', code: 'pe', at: [-72.55, -13.16] },
  { place: 'Stonehenge', country: 'United Kingdom', code: 'gb', at: [-1.83, 51.18] },
  { place: 'Petra', country: 'Jordan', code: 'jo', at: [35.44, 30.33] },
  { place: 'Angkor Wat', country: 'Cambodia', code: 'kh', at: [103.87, 13.41] },
  { place: 'Uluru', country: 'Australia', code: 'au', at: [131.04, -25.35] },
  { place: 'Chichen Itza', country: 'Mexico', code: 'mx', at: [-88.57, 20.68] },
  { place: 'Nordkapp', country: 'Norway', code: 'no', at: [25.78, 71.17] },
];

/** Pretend players. `miss` is how far off each one guesses, in degrees; the misses rotate so the winner varies. */
const PLAYERS: { avatar: AvatarId; hat: HatId; color: string }[] = [
  { avatar: 'fox', hat: 'party', color: '#ff9f43' },
  { avatar: 'penguin', hat: 'beanie', color: '#62c6f5' },
  { avatar: 'frog', hat: 'crown', color: '#b8e35a' },
  { avatar: 'octopus', hat: 'viking', color: '#ee5fd2' },
];
const MISSES: LngLat[] = [
  [-24, 13],
  [20, 18],
  [5, -7],
  [-15, -24],
];

const TRAVEL_MS = 1800;
const GUESS_MS = 2600;
const LINE_MS = 600;
const REVEAL_MS = 3400;

type Phase = 'travel' | 'guess' | 'reveal';

const rotationFor = ([lng, lat]: LngLat): [number, number] => [-lng, -lat * 0.75];

function turnBetween(from: [number, number], to: [number, number], progress: number): [number, number] {
  const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
  const turn = ((to[0] - from[0] + 540) % 360) - 180;
  return [from[0] + turn * eased, from[1] + (to[1] - from[1]) * eased];
}

const findGuesses = (index: number): LngLat[] => {
  const [lng, lat] = STOPS[index].at;
  return PLAYERS.map((_, i) => {
    const [dLng, dLat] = MISSES[(i + index) % MISSES.length];
    return [lng + dLng, Math.min(80, lat + dLat)];
  });
};

function createProjection(width: number, height: number, rotate: [number, number]): GeoProjection {
  return geoOrthographic()
    .scale(Math.min(width, height) * 0.46)
    .translate([width / 2, height / 2])
    .rotate(rotate)
    .clipAngle(90);
}

function drawGlobe(canvas: HTMLCanvasElement, width: number, height: number, features: MapFeature[], rotate: [number, number], reveal: { index: number; progress: number } | null) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const projection = createProjection(width, height, rotate);
  const path = geoPath(projection, context);
  const radius = projection.scale();
  const [x, y] = [width / 2, height / 2];

  const glow = context.createRadialGradient(x, y, radius * 0.95, x, y, radius * 1.09);
  glow.addColorStop(0, 'rgba(98, 198, 245, 0.45)');
  glow.addColorStop(1, 'rgba(98, 198, 245, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  const ocean = context.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
  ocean.addColorStop(0, '#3d7aa8');
  ocean.addColorStop(1, '#1c3a57');
  context.fillStyle = ocean;
  context.beginPath();
  path({ type: 'Sphere' });
  context.fill();

  context.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  context.lineWidth = 1;
  context.beginPath();
  path(geoGraticule10());
  context.stroke();

  context.fillStyle = '#8fdcc2';
  context.strokeStyle = '#2f6b66';
  context.lineWidth = 0.8;
  context.beginPath();
  for (const { geometry } of features) path(geometry);
  context.fill();
  context.stroke();

  if (!reveal) return;
  const target = STOPS[reveal.index];
  const country = features.find((f) => f.id === target.code);
  if (country) {
    context.fillStyle = '#f6d37a';
    context.beginPath();
    path(country.geometry);
    context.fill();
  }
  context.lineWidth = 2.5;
  context.setLineDash([7, 6]);
  findGuesses(reveal.index).forEach((guess, i) => {
    context.strokeStyle = PLAYERS[i].color;
    context.beginPath();
    path({ type: 'LineString', coordinates: [guess, geoInterpolate(guess, target.at)(reveal.progress)] });
    context.stroke();
  });
  context.setLineDash([]);
}

/** A globe that plays Map pin with itself: turn to a place, collect guesses, show the answer, move on. */
export function HomeGlobe({ className = '' }: { className?: string }) {
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const features = useSourceFeatures('worldCoarse');
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [round, setRound] = useState<{ index: number; phase: Phase }>({ index: 0, phase: still ? 'reveal' : 'travel' });
  const { index, phase } = round;
  const stop = STOPS[index];

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!features || !size.width || !size.height) return;
    const draw = (rotate: [number, number], lineProgress: number | null) =>
      drawGlobe(canvas.current!, size.width, size.height, features, rotate, lineProgress === null ? null : { index, progress: lineProgress });
    const to = rotationFor(stop.at);
    if (still) {
      draw(to, 1);
      return;
    }
    const from = rotationFor(STOPS[(index + STOPS.length - 1) % STOPS.length].at);
    let frame = 0;
    let timer: number | undefined;
    const animate = (duration: number, step: (progress: number) => void, done?: () => void) => {
      const start = performance.now();
      const tick = () => {
        const progress = Math.min(1, (performance.now() - start) / duration);
        step(progress);
        if (progress < 1) frame = requestAnimationFrame(tick);
        else done?.();
      };
      tick();
    };
    if (phase === 'travel') {
      animate(TRAVEL_MS, (progress) => draw(turnBetween(from, to, progress), null), () => setRound({ index, phase: 'guess' }));
    } else if (phase === 'guess') {
      draw(to, null);
      timer = window.setTimeout(() => setRound({ index, phase: 'reveal' }), GUESS_MS);
    } else {
      animate(LINE_MS, (progress) => draw(to, progress));
      timer = window.setTimeout(() => setRound({ index: (index + 1) % STOPS.length, phase: 'travel' }), REVEAL_MS);
    }
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [features, size, index, phase, still]);

  const project = createProjection(size.width, size.height, rotationFor(stop.at));
  const place = (at: LngLat) => {
    const [left, top] = project(at) ?? [0, 0];
    return { left, top };
  };
  const avatarSize = Math.max(18, Math.min(size.width, size.height) * 0.085);
  const ready = !!features && size.width > 0;

  return (
    <div ref={container} aria-hidden="true" className={`pointer-events-none relative ${className}`}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      {ready && phase !== 'travel' && findGuesses(index).map((guess, i) => (
        <motion.div
          key={`${index}-${i}`}
          initial={still ? false : { y: -60, opacity: 0, scale: 0.5 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={{ type: 'spring', bounce: 0.5, duration: 0.6, delay: 0.15 + i * 0.4 }}
          className="absolute"
          style={place(guess)}
        >
          <div className="-translate-x-1/2 -translate-y-1/2 rounded-full bg-ink shadow-lg" style={{ boxShadow: `0 0 0 2.5px ${PLAYERS[i].color}, 0 6px 14px rgba(0,0,0,.45)` }}>
            <Avatar avatar={PLAYERS[i].avatar} color={PLAYERS[i].color} look={{ hat: PLAYERS[i].hat, eyes: 'none' }} size={avatarSize} className="block" />
          </div>
        </motion.div>
      ))}
      {ready && phase === 'reveal' && (
        <motion.div initial={still ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', bounce: 0.6 }} className="absolute" style={place(stop.at)}>
          <span className="block h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-ink bg-white" />
        </motion.div>
      )}
      {ready && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center">
          <motion.div
            key={`${index}-${phase === 'reveal'}`}
            initial={still ? false : { y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-extrabold shadow-xl lg:px-6 lg:py-3 lg:text-xl ${phase === 'reveal' ? 'bg-amber text-ink' : 'bg-white text-ink'}`}
          >
            {phase === 'reveal' && <Flag code={stop.code} className="h-4 lg:h-6" />}
            {phase === 'reveal' ? translateUiText(stop.country) : translateUiText(`Where is ${stop.place}?`)}
          </motion.div>
        </div>
      )}
    </div>
  );
}
