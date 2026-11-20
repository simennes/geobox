import { translateUiText } from '../i18n';
import type { ReactNode } from 'react';
import { findAvatar, type AvatarId, type EyewearId, type HatId, type PlayerLook } from '../../shared/avatars';

const INK = '#1c2128';
const WHITE = '#fffaf3';

function Eye({ x, y, r = 2.8 }: { x: number; y: number; r?: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill={INK} />
      <circle cx={x + r * 0.35} cy={y - r * 0.35} r={r * 0.35} fill="#fff" />
    </>
  );
}

function Cheeks({ y, spread = 12 }: { y: number; spread?: number }) {
  return (
    <>
      <circle cx={32 - spread} cy={y} r={3} fill="#ff8a8a" opacity={0.45} />
      <circle cx={32 + spread} cy={y} r={3} fill="#ff8a8a" opacity={0.45} />
    </>
  );
}

const DRAWINGS: Record<AvatarId, (color: string) => ReactNode> = {
  fox: (c) => (
    <>
      <path d="M12 30 L16 8 L30 22 Z M52 30 L48 8 L34 22 Z" fill={c} />
      <path d="M16 14 L18 24 L24 21 Z M48 14 L46 24 L40 21 Z" fill={INK} opacity={0.35} />
      <path d="M10 28 Q32 10 54 28 Q52 46 32 56 Q12 46 10 28 Z" fill={c} />
      <path d="M17 38 Q32 33 47 38 Q43 51 32 56 Q21 51 17 38 Z" fill={WHITE} />
      <Eye x={24} y={33} />
      <Eye x={40} y={33} />
      <circle cx={32} cy={46} r={3} fill={INK} />
    </>
  ),
  cat: (c) => (
    <>
      <path d="M13 32 L14 10 L30 21 Z M51 32 L50 10 L34 21 Z" fill={c} />
      <path d="M17 16 L18 25 L25 21 Z M47 16 L46 25 L39 21 Z" fill="#ff9bb0" opacity={0.7} />
      <circle cx={32} cy={36} r={19} fill={c} />
      <Eye x={25} y={34} />
      <Eye x={39} y={34} />
      <path d="M30 40 L34 40 L32 42.5 Z" fill="#e0607e" />
      <path d="M32 42.5 Q29 46 27 44 M32 42.5 Q35 46 37 44" stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <path d="M14 38 L22 39 M14 43 L22 42 M50 38 L42 39 M50 43 L42 42" stroke={INK} strokeWidth={1.1} opacity={0.5} strokeLinecap="round" />
    </>
  ),
  frog: (c) => (
    <>
      <circle cx={21} cy={23} r={9} fill={c} />
      <circle cx={43} cy={23} r={9} fill={c} />
      <ellipse cx={32} cy={39} rx={21} ry={16} fill={c} />
      <circle cx={21} cy={23} r={5.5} fill={WHITE} />
      <circle cx={43} cy={23} r={5.5} fill={WHITE} />
      <Eye x={21} y={24} r={2.8} />
      <Eye x={43} y={24} r={2.8} />
      <path d="M21 42 Q32 51 43 42" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Cheeks y={41} spread={15} />
    </>
  ),
  penguin: (c) => (
    <>
      <circle cx={32} cy={34} r={21} fill={c} />
      <path d="M32 25 Q22 16 17 29 Q15 45 32 52 Q49 45 47 29 Q42 16 32 25 Z" fill={WHITE} />
      <Eye x={26} y={33} />
      <Eye x={38} y={33} />
      <path d="M27.5 39 L36.5 39 L32 45 Z" fill="#f6b26b" />
      <Cheeks y={41} spread={11} />
    </>
  ),
  owl: (c) => (
    <>
      <path d="M14 26 L15 10 L26 20 Z M50 26 L49 10 L38 20 Z" fill={c} />
      <circle cx={32} cy={36} r={20} fill={c} />
      <circle cx={24} cy={32} r={8} fill={WHITE} />
      <circle cx={40} cy={32} r={8} fill={WHITE} />
      <Eye x={24} y={32} r={3.6} />
      <Eye x={40} y={32} r={3.6} />
      <path d="M29 39 L35 39 L32 45 Z" fill="#f6d37a" />
      <path d="M24 49 Q26 47 28 49 M30 50 Q32 48 34 50 M36 49 Q38 47 40 49" stroke={INK} strokeWidth={1.2} opacity={0.35} fill="none" />
    </>
  ),
  rabbit: (c) => (
    <>
      <ellipse cx={24} cy={16} rx={5.5} ry={13} fill={c} />
      <ellipse cx={40} cy={16} rx={5.5} ry={13} fill={c} />
      <ellipse cx={24} cy={17} rx={2.5} ry={9} fill="#ffd9e3" />
      <ellipse cx={40} cy={17} rx={2.5} ry={9} fill="#ffd9e3" />
      <circle cx={32} cy={39} r={17} fill={c} />
      <Eye x={26} y={37} />
      <Eye x={38} y={37} />
      <ellipse cx={32} cy={43} rx={2.4} ry={1.7} fill="#c45c7a" />
      <rect x={30} y={45} width={4} height={4} rx={1} fill={WHITE} />
      <Cheeks y={44} spread={10} />
    </>
  ),
  bear: (c) => (
    <>
      <circle cx={16} cy={20} r={7.5} fill={c} />
      <circle cx={48} cy={20} r={7.5} fill={c} />
      <circle cx={16} cy={20} r={3.5} fill={INK} opacity={0.3} />
      <circle cx={48} cy={20} r={3.5} fill={INK} opacity={0.3} />
      <circle cx={32} cy={36} r={20} fill={c} />
      <ellipse cx={32} cy={44} rx={9} ry={7} fill="#f1d6b8" />
      <Eye x={25} y={33} />
      <Eye x={39} y={33} />
      <ellipse cx={32} cy={41} rx={3.5} ry={2.5} fill={INK} />
      <path d="M32 43.5 L32 46 M29 47 Q32 49 35 47" stroke={INK} strokeWidth={1.3} fill="none" strokeLinecap="round" />
    </>
  ),
  panda: (c) => (
    <>
      <circle cx={16} cy={20} r={7.5} fill={INK} />
      <circle cx={48} cy={20} r={7.5} fill={INK} />
      <circle cx={32} cy={36} r={20} fill={c} />
      <ellipse cx={24} cy={34} rx={5} ry={6.5} transform="rotate(-25 24 34)" fill={INK} />
      <ellipse cx={40} cy={34} rx={5} ry={6.5} transform="rotate(25 40 34)" fill={INK} />
      <circle cx={24.5} cy={33.5} r={2} fill="#fff" />
      <circle cx={39.5} cy={33.5} r={2} fill="#fff" />
      <ellipse cx={32} cy={42} rx={3} ry={2} fill={INK} />
      <path d="M29 46 Q32 48 35 46" stroke={INK} strokeWidth={1.3} fill="none" strokeLinecap="round" />
    </>
  ),
  koala: (c) => (
    <>
      <circle cx={14} cy={26} r={10} fill={c} />
      <circle cx={50} cy={26} r={10} fill={c} />
      <circle cx={14} cy={27} r={6} fill="#dfe7f0" />
      <circle cx={50} cy={27} r={6} fill="#dfe7f0" />
      <circle cx={32} cy={37} r={18} fill={c} />
      <Eye x={25} y={34} r={2.5} />
      <Eye x={39} y={34} r={2.5} />
      <ellipse cx={32} cy={42} rx={5} ry={6.5} fill={INK} />
      <ellipse cx={30.5} cy={39.5} rx={1.4} ry={2} fill="#fff" opacity={0.4} />
    </>
  ),
  turtle: (c) => (
    <>
      <path d="M11 32 Q32 4 53 32 Z" fill="#4a9f94" />
      <path d="M24 30 L28 18 L36 18 L40 30 M28 18 L20 24 M36 18 L44 24" stroke={c} strokeWidth={1.5} fill="none" opacity={0.6} />
      <ellipse cx={32} cy={41} rx={17} ry={14} fill={c} />
      <Eye x={26} y={38} />
      <Eye x={38} y={38} />
      <path d="M27 45 Q32 49 37 45" stroke={INK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <Cheeks y={44} spread={11} />
    </>
  ),
  crab: (c) => (
    <>
      <path d="M8 26 Q6 14 16 13 L13 20 L19 21 Q20 29 12 30 Z M56 26 Q58 14 48 13 L51 20 L45 21 Q44 29 52 30 Z" fill={c} />
      <path d="M15 30 L20 36 M49 30 L44 36" stroke={c} strokeWidth={3} strokeLinecap="round" />
      <path d="M26 32 L24 21 M38 32 L40 21" stroke={c} strokeWidth={2.5} strokeLinecap="round" />
      <ellipse cx={32} cy={42} rx={19} ry={13} fill={c} />
      <circle cx={24} cy={20} r={4.5} fill={WHITE} />
      <circle cx={40} cy={20} r={4.5} fill={WHITE} />
      <Eye x={24} y={20} r={2.3} />
      <Eye x={40} y={20} r={2.3} />
      <path d="M26 44 Q32 49 38 44" stroke={INK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <Cheeks y={42} spread={11} />
    </>
  ),
  octopus: (c) => (
    <>
      <path d="M13 38 Q12 11 32 11 Q52 11 51 38 Z" fill={c} />
      <path d="M13 36 Q12 50 18 50 Q22 50 22 42 Q22 52 28 52 Q32 52 32 44 Q32 52 36 52 Q42 52 42 42 Q42 50 46 50 Q52 50 51 36 Z" fill={c} />
      <Eye x={25} y={29} r={3.2} />
      <Eye x={39} y={29} r={3.2} />
      <path d="M28 37 Q32 40 36 37" stroke={INK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <Cheeks y={35} spread={12} />
      <circle cx={40} cy={18} r={2} fill="#fff" opacity={0.35} />
      <circle cx={45} cy={22} r={1.3} fill="#fff" opacity={0.35} />
    </>
  ),
};

/** Where accessories sit on each animal: hat brim y, eye centre y, half the distance between the eyes and a lens radius. */
const ANCHORS: Record<AvatarId, { hat: number; eyeY: number; dx: number; r: number }> = {
  fox: { hat: 20, eyeY: 33, dx: 8, r: 5.5 },
  cat: { hat: 18, eyeY: 34, dx: 7, r: 5 },
  frog: { hat: 17, eyeY: 24, dx: 11, r: 6.5 },
  penguin: { hat: 14, eyeY: 33, dx: 6, r: 4.6 },
  owl: { hat: 17, eyeY: 32, dx: 8, r: 7.5 },
  rabbit: { hat: 23, eyeY: 37, dx: 6, r: 4.6 },
  bear: { hat: 17, eyeY: 33, dx: 7, r: 5 },
  panda: { hat: 17, eyeY: 34, dx: 8, r: 6 },
  koala: { hat: 20, eyeY: 34, dx: 7, r: 5 },
  turtle: { hat: 19, eyeY: 38, dx: 6, r: 4.6 },
  crab: { hat: 16, eyeY: 20, dx: 8, r: 5 },
  octopus: { hat: 13, eyeY: 29, dx: 7, r: 5 },
};

/** Hats are drawn with the brim centre at the origin, growing upwards. */
const HAT_DRAWINGS: Record<Exclude<HatId, 'none'>, ReactNode> = {
  party: (
    <g transform="rotate(-14)">
      <path d="M-9 0 L0 -21 L9 0 Z" fill="#ff5fa2" />
      <path d="M-6 -7 L6 -7 M-3.2 -14 L3.2 -14" stroke="#ffe066" strokeWidth={2.4} />
      <circle cx={0} cy={-21} r={3} fill="#ffe066" />
    </g>
  ),
  crown: (
    <>
      <path d="M-12 1 L-13 -11 L-6 -5 L0 -14 L6 -5 L13 -11 L12 1 Z" fill="#ffd23f" stroke="#c99a00" strokeWidth={1.2} strokeLinejoin="round" />
      <circle cx={0} cy={-3} r={2} fill="#e8434f" />
      <circle cx={-7} cy={-2.5} r={1.5} fill="#5b8cff" />
      <circle cx={7} cy={-2.5} r={1.5} fill="#4fcf7f" />
    </>
  ),
  cap: (
    <>
      <path d="M4 -1 Q18 -2 23 2 Q15 4.5 4 2.5 Z" fill="#c8283a" />
      <path d="M-13 1 Q-13 -14 0 -14 Q13 -14 13 1 Z" fill="#e8434f" />
      <path d="M0 -14 L0 0" stroke="#c8283a" strokeWidth={1} />
      <circle cx={0} cy={-14} r={1.8} fill="#c8283a" />
    </>
  ),
  viking: (
    <>
      <path d="M-11 -5 Q-22 -8 -20 -22 Q-16 -12 -8 -11 Z M11 -5 Q22 -8 20 -22 Q16 -12 8 -11 Z" fill="#f3ead2" stroke="#b9ab86" strokeWidth={0.8} />
      <path d="M-13 1 Q-13 -15 0 -15 Q13 -15 13 1 Z" fill="#c9d1db" />
      <rect x={-13.5} y={-3} width={27} height={4.5} rx={2} fill="#a0703c" />
      <path d="M0 -15 L0 -3" stroke="#a0703c" strokeWidth={2.4} />
      <circle cx={-7} cy={-0.8} r={0.9} fill="#f3ead2" />
      <circle cx={7} cy={-0.8} r={0.9} fill="#f3ead2" />
    </>
  ),
  tophat: (
    <>
      <rect x={-9} y={-19} width={18} height={19} rx={1.5} fill="#22262e" />
      <rect x={-9} y={-6} width={18} height={4} fill="#e8434f" />
      <ellipse cx={0} cy={0} rx={15} ry={2.8} fill="#22262e" />
    </>
  ),
  wizard: (
    <>
      <path d="M-11 0 L1 -24 Q4 -26 6 -22 L3 -19 L11 0 Z" fill="#5b3fa8" />
      <ellipse cx={0} cy={0} rx={15} ry={2.8} fill="#4a3290" />
      <path d="M-2 -9 l1 2 2 .3 -1.5 1.4 .4 2 -1.9 -1 -1.9 1 .4 -2 -1.5 -1.4 2 -.3 Z" fill="#ffe066" />
      <circle cx={4} cy={-5} r={1.1} fill="#ffe066" />
      <circle cx={0} cy={-16} r={0.9} fill="#ffe066" />
    </>
  ),
  beanie: (
    <>
      <path d="M-13 1 Q-13 -15 0 -15 Q13 -15 13 1 Z" fill="#3fa3e0" />
      <rect x={-14} y={-4} width={28} height={6} rx={2.5} fill="#2b7fb5" />
      <path d="M-9 -4 L-9 2 M-4.5 -4 L-4.5 2 M0 -4 L0 2 M4.5 -4 L4.5 2 M9 -4 L9 2" stroke="#3fa3e0" strokeWidth={1} />
      <circle cx={0} cy={-16} r={4} fill="#fffaf3" />
    </>
  ),
  flower: (
    <g transform="translate(9 -1)">
      <path d="M-2 3 Q-9 3 -10 -2 Q-4 -2 -2 3 Z" fill="#4fcf7f" />
      {[0, 72, 144, 216, 288].map((angle) => (
        <circle key={angle} cx={0} cy={-4.2} r={3.4} fill="#ff8fb8" transform={`rotate(${angle})`} />
      ))}
      <circle cx={0} cy={0} r={2.8} fill="#ffd23f" />
    </g>
  ),
  headphones: (
    <>
      <path d="M-18 11 Q-19 -13 0 -13 Q19 -13 18 11" fill="none" stroke="#2b2f38" strokeWidth={3.2} strokeLinecap="round" />
      <rect x={-23} y={5} width={8} height={14} rx={3.5} fill="#e8434f" stroke="#2b2f38" strokeWidth={1.2} />
      <rect x={15} y={5} width={8} height={14} rx={3.5} fill="#e8434f" stroke="#2b2f38" strokeWidth={1.2} />
    </>
  ),
};

/** With a hat on, the animal shrinks towards the bottom of the badge to make headroom. */
const HAT_SHRINK = 0.84;

const HEART = 'M0 0.85 C-1.25 0 -1.1 -0.9 -0.5 -0.9 C-0.2 -0.9 0 -0.65 0 -0.45 C0 -0.65 0.2 -0.9 0.5 -0.9 C1.1 -0.9 1.25 0 0 0.85 Z';

function Eyewear({ kind, eyeY: y, dx, r }: { kind: Exclude<EyewearId, 'none'> } & (typeof ANCHORS)[AvatarId]) {
  const left = 32 - dx;
  const right = 32 + dx;
  const bridge = <path d={`M${left + r * 0.9} ${y - 0.5} Q32 ${y - 2.5} ${right - r * 0.9} ${y - 0.5}`} stroke={INK} strokeWidth={1.4} fill="none" />;
  switch (kind) {
    case 'glasses':
      return (
        <>
          {[left, right].map((x) => <circle key={x} cx={x} cy={y} r={r} fill="#fff" fillOpacity={0.18} stroke={INK} strokeWidth={1.6} />)}
          {bridge}
        </>
      );
    case 'sunglasses':
      return (
        <>
          {[left, right].map((x) => <rect key={x} x={x - r * 1.05} y={y - r * 0.8} width={r * 2.1} height={r * 1.6} rx={r * 0.6} fill="#14171c" />)}
          {[left, right].map((x) => <path key={x} d={`M${x - r * 0.55} ${y - r * 0.2} L${x - r * 0.1} ${y - r * 0.55}`} stroke="#fff" strokeOpacity={0.55} strokeWidth={1.2} strokeLinecap="round" />)}
          {bridge}
        </>
      );
    case 'hearts':
      return (
        <>
          {[left, right].map((x) => (
            <path key={x} d={HEART} transform={`translate(${x} ${y}) scale(${r * 1.25})`} fill="#ff4f8b" fillOpacity={0.9} stroke="#b0124f" strokeWidth={1.2 / (r * 1.25)} />
          ))}
          {bridge}
        </>
      );
    case 'monocle':
      return (
        <>
          <path d={`M${right + r * 0.7} ${y + r * 0.7} Q${right + r + 4} ${y + 10} ${right + 1} ${y + 17}`} stroke="#e0b84a" strokeWidth={0.9} fill="none" />
          <circle cx={right} cy={y} r={r} fill="#fff" fillOpacity={0.2} stroke="#e0b84a" strokeWidth={1.8} />
        </>
      );
  }
}

/** A round illustrated animal badge, tinted with the player's colour and wearing their hat and eyewear. */
export function Avatar({ avatar, color, look, size = 24, className = '' }: { avatar: string; color?: string; look?: Partial<PlayerLook>; size?: number; className?: string }) {
  const found = findAvatar(avatar);
  if (!found) return <span className={`inline-block shrink-0 rounded-full bg-white/20 ${className}`} style={{ width: size, height: size }} />;
  const tint = color ?? found.color;
  const anchor = ANCHORS[found.id];
  const hat = look?.hat && look.hat !== 'none' ? HAT_DRAWINGS[look.hat] : null;
  const eyes = look?.eyes && look.eyes !== 'none' && ['glasses', 'sunglasses', 'hearts', 'monocle'].includes(look.eyes) ? look.eyes : null;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`shrink-0 ${className}`} role="img" aria-label={translateUiText(found.name)}>
      <circle cx={32} cy={32} r={32} style={{ fill: `color-mix(in srgb, ${tint} 22%, #2b323d)` }} />
      <g transform={hat ? `translate(32 60) scale(${HAT_SHRINK}) translate(-32 -60)` : undefined}>
        {DRAWINGS[found.id](tint)}
        {eyes && <Eyewear kind={eyes} {...anchor} />}
      </g>
      {hat && <g transform={`translate(32 ${60 - (60 - anchor.hat) * HAT_SHRINK}) scale(${0.92 * HAT_SHRINK})`}>{hat}</g>}
    </svg>
  );
}
