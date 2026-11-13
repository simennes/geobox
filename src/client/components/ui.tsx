import {
  ArrowUpDown,
  Bomb,
  Bell,
  BookOpen,
  CaseSensitive,
  FlaskConical,
  Globe,
  Grid3x3,
  History,
  Image,
  Leaf,
  Link,
  ListChecks,
  ListOrdered,
  ListPlus,
  LocateFixed,
  MapPin,
  Music,
  Target,
  Thermometer,
  Trophy,
  Type,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { CategoryId, ModeId, Player } from '../../shared/types';
import { Avatar } from './Avatar';

export const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
  geography: Globe,
  history: History,
  science: FlaskConical,
  nature: Leaf,
  culture: BookOpen,
  music: Music,
  sport: Trophy,
  food: Utensils,
};

export const MODE_ICONS: Record<ModeId, LucideIcon> = {
  ranking: ListOrdered,
  timeline: History,
  nameIt: Type,
  pickUntilWrong: ListChecks,
  higherLower: ArrowUpDown,
  closestGuess: Target,
  listRace: ListPlus,
  letterChallenge: CaseSensitive,
  neighbourChain: Link,
  grid: Grid3x3,
  mapPin: MapPin,
  findOnMap: LocateFixed,
  minefield: Bomb,
  hotCold: Thermometer,
  bidProve: ListChecks,
  buzzer: Bell,
  blurReveal: Image,
  clueLadder: ListOrdered,
  introReveal: Music,
  top10: Trophy,
  matching: Link,
  whereWhen: MapPin,
  pointless: Target,
};

export const MODE_ACCENTS: Record<ModeId, string> = {
  ranking: '#2dd4bf',
  timeline: '#fbbf24',
  nameIt: '#38bdf8',
  pickUntilWrong: '#fb7185',
  higherLower: '#a78bfa',
  closestGuess: '#22d3ee',
  listRace: '#e879f9',
  letterChallenge: '#facc15',
  neighbourChain: '#60a5fa',
  grid: '#f472b6',
  mapPin: '#4ade80',
  findOnMap: '#34d399',
  minefield: '#ef4444',
  hotCold: '#f97316',
  bidProve: '#fbbf24',
  buzzer: '#fb7185',
  blurReveal: '#38bdf8',
  clueLadder: '#4ade80',
  introReveal: '#e879f9',
  top10: '#facc15',
  matching: '#2dd4bf',
  whereWhen: '#60a5fa',
  pointless: '#34d399',
};

export function Backdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-full bg-ink">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="graticule absolute inset-0" />
        <div className="glow -left-40 -top-40 h-[55vmax] w-[55vmax] bg-teal" />
        <div className="glow -bottom-48 -right-40 h-[50vmax] w-[50vmax] bg-sky" style={{ animationDelay: '-12s' }} />
      </div>
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

export function Logo({ className = 'text-6xl' }: { className?: string }) {
  return <h1 className={`title-gradient font-extrabold tracking-tight ${className}`}>Geobox</h1>;
}

export function Button({
  children,
  color = '#2dd4bf',
  variant = 'solid',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { color?: string; variant?: 'solid' | 'ghost' }) {
  return (
    <button
      {...props}
      className={`rounded-2xl px-6 py-3 font-bold transition active:scale-95 disabled:opacity-40 ${
        variant === 'solid' ? 'text-ink' : 'panel text-white'
      } ${className}`}
      style={variant === 'solid' ? { background: color, boxShadow: `0 6px 24px ${color}55` } : undefined}
    >
      {children}
    </button>
  );
}

export function Flag({ code, className = 'h-6' }: { code: string; className?: string }) {
  return (
    <img
      src={`/flags/${code}.svg`}
      alt=""
      draggable={false}
      className={`aspect-[4/3] rounded-[3px] object-cover shadow-[0_0_0_1px_rgba(255,255,255,0.15)] ${className}`}
    />
  );
}

export function PlayerDot({ player, size = 12 }: { player: Pick<Player, 'color'>; size?: number }) {
  return <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: player.color, boxShadow: `0 0 10px ${player.color}aa` }} />;
}

export function PlayerAvatar({ player, size = 24, className = '' }: { player: Pick<Player, 'avatar'>; size?: number; className?: string }) {
  return <Avatar avatar={player.avatar} size={size} className={className} />;
}

export function PlayerName({ player, className = '' }: { player: Player | undefined; className?: string }) {
  if (!player) return null;
  return (
    <span className={`inline-flex items-center gap-2 font-bold ${className}`}>
      <PlayerDot player={player} />
      <span style={{ color: player.color }}>{player.name}</span>
    </span>
  );
}

export function TimerRing({ remainingMs, totalMs, size = 64, color = '#2dd4bf' }: { remainingMs: number; totalMs: number; size?: number; color?: string }) {
  const stroke = Math.max(4, size / 12);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const fraction = totalMs > 0 ? Math.min(1, remainingMs / totalMs) : 0;
  const urgent = remainingMs <= 5000;
  const ringColor = urgent ? '#fb7185' : color;
  return (
    <motion.div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      animate={urgent && remainingMs > 0 ? { scale: [1, 1.08, 1] } : { scale: 1 }}
      transition={{ repeat: urgent ? Infinity : 0, duration: 1 }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="#ffffff1a" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringColor}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          style={{ transition: 'stroke-dashoffset 0.1s linear' }}
        />
      </svg>
      <span className="absolute font-extrabold tabular-nums" style={{ fontSize: size / 3 }}>
        {Math.ceil(remainingMs / 1000)}
      </span>
    </motion.div>
  );
}

export function Centered({ children }: { children: ReactNode }) {
  return <div className="flex h-dvh flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>;
}
