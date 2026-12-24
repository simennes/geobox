import { translateUiText } from '../i18n';
import { TapTick } from './TapTick';
import {
  ArrowDownWideNarrow,
  Bell,
  Bomb,
  BookOpen,
  CalendarClock,
  CaseSensitive,
  FlaskConical,
  Gavel,
  Globe,
  Grid3x3,
  Hourglass,
  Image,
  Leaf,
  Lightbulb,
  Link,
  ListOrdered,
  ListX,
  Map,
  MapPin,
  MapPinned,
  MessageCircleQuestionMark,
  Music,
  Percent,
  Target,
  Thermometer,
  Timer,
  Utensils,
  Volleyball,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { CategoryId, ModeId, Player } from '../../shared/types';
import { Avatar } from './Avatar';

export const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
  geography: Globe,
  history: Hourglass,
  science: FlaskConical,
  nature: Leaf,
  culture: BookOpen,
  music: Music,
  sport: Volleyball,
  food: Utensils,
};

export const MODE_ICONS: Record<ModeId, LucideIcon> = {
  ranking: ArrowDownWideNarrow,
  timeline: CalendarClock,
  nameIt: MessageCircleQuestionMark,
  pickUntilWrong: ListX,
  closestGuess: Target,
  listRace: Timer,
  letterChallenge: CaseSensitive,
  grid: Grid3x3,
  mapPin: MapPin,
  findOnMap: Map,
  minefield: Bomb,
  hotCold: Thermometer,
  bidProve: Gavel,
  buzzer: Bell,
  blurReveal: Image,
  clueLadder: Lightbulb,
  introReveal: Music,
  top10: ListOrdered,
  matching: Link,
  whereWhen: MapPinned,
  pointless: Percent,
};

/** Colour always means category; `solid` goes behind white text, `bright` is for text and lines on dark. */
export const CATEGORY_COLORS: Record<CategoryId, { solid: string; bright: string }> = {
  geography: { solid: '#1a6fb8', bright: '#6fb4ee' },
  history: { solid: '#8a5a2b', bright: '#d9a66e' },
  science: { solid: '#6a4bcf', bright: '#b09bf5' },
  nature: { solid: '#2b7d43', bright: '#74cc8c' },
  culture: { solid: '#a8388a', bright: '#ec8ed3' },
  music: { solid: '#c22f64', bright: '#f98fb2' },
  sport: { solid: '#bd4a17', bright: '#f59a6c' },
  food: { solid: '#8f6a00', bright: '#e2bd4e' },
};

export function Backdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-full bg-ink">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="graticule absolute inset-0" />
      </div>
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}

export function Logo({ className = 'text-6xl' }: { className?: string }) {
  return <h1 className={`title-gradient font-extrabold tracking-tight ${className}`}>{translateUiText("Geobox")}</h1>;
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
      <TapTick />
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

export function PlayerAvatar({ player, size = 24, className = '' }: { player: Pick<Player, 'avatar'> & Partial<Pick<Player, 'color' | 'look'>>; size?: number; className?: string }) {
  return <Avatar avatar={player.avatar} color={player.color} look={player.look} size={size} className={className} />;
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
