import { translateUiText } from '../i18n';
import { useId, type ReactNode } from 'react';
import { findAvatar, normalizeLook, type AvatarId, type BackgroundId, type ExtraId, type EyewearId, type HatId, type PlayerLook } from '../../shared/avatars';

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
  moose: (c) => (
    <>
      <path d="M24 23 Q17 23 13 19 Q5 19 4 8 Q8 9 9 13 Q9 7 12 5 Q15 8 15 13 Q17 9 20 9 Q21 15 27 19 Z M40 23 Q47 23 51 19 Q59 19 60 8 Q56 9 55 13 Q55 7 52 5 Q49 8 49 13 Q47 9 44 9 Q43 15 37 19 Z" fill="#ecdcb6" />
      <ellipse cx={15} cy={28} rx={6} ry={3.4} transform="rotate(20 15 28)" fill={c} />
      <ellipse cx={49} cy={28} rx={6} ry={3.4} transform="rotate(-20 49 28)" fill={c} />
      <path d="M19 30 Q19 18 32 18 Q45 18 45 30 L46 46 Q45 57 32 57 Q19 57 18 46 Z" fill={c} />
      <ellipse cx={32} cy={48} rx={12.5} ry={8.5} fill={WHITE} opacity={0.55} />
      <Eye x={26} y={31} />
      <Eye x={38} y={31} />
      <ellipse cx={27.5} cy={46} rx={1.7} ry={2.2} fill={INK} />
      <ellipse cx={36.5} cy={46} rx={1.7} ry={2.2} fill={INK} />
      <path d="M27 52 Q32 55 37 52" stroke={INK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
    </>
  ),
  dog: (c) => (
    <>
      <circle cx={32} cy={36} r={19} fill={c} />
      <path d="M18 20 Q7 20 8 36 Q9 46 15 45 Q20 40 21 24 Z M46 20 Q57 20 56 36 Q55 46 49 45 Q44 40 43 24 Z" fill={c} />
      <path d="M18 20 Q7 20 8 36 Q9 46 15 45 Q20 40 21 24 Z M46 20 Q57 20 56 36 Q55 46 49 45 Q44 40 43 24 Z" fill={INK} opacity={0.4} />
      <ellipse cx={32} cy={45} rx={9.5} ry={7.5} fill={WHITE} />
      <Eye x={25} y={33} />
      <Eye x={39} y={33} />
      <path d="M30 48 L34 48 L34 52 Q32 55 30 52 Z" fill="#ff7f93" />
      <ellipse cx={32} cy={41.5} rx={3.8} ry={2.7} fill={INK} />
      <path d="M32 44 L32 47 M27.5 46.5 Q30 49 32 47 Q34 49 36.5 46.5" stroke={INK} strokeWidth={1.3} fill="none" strokeLinecap="round" />
    </>
  ),
  lion: (c) => (
    <>
      {Array.from({ length: 12 }, (_, i) => (
        <circle key={i} cx={32 + 18 * Math.cos((i * Math.PI) / 6)} cy={35 + 18 * Math.sin((i * Math.PI) / 6)} r={6.5} fill="#a8561f" />
      ))}
      <circle cx={18} cy={21} r={5} fill={c} />
      <circle cx={46} cy={21} r={5} fill={c} />
      <circle cx={32} cy={35} r={16.5} fill={c} />
      <Eye x={25.5} y={32} />
      <Eye x={38.5} y={32} />
      <ellipse cx={28} cy={42.5} rx={4.6} ry={3.8} fill={WHITE} />
      <ellipse cx={36} cy={42.5} rx={4.6} ry={3.8} fill={WHITE} />
      <path d="M28.5 37.5 L35.5 37.5 L32 41.5 Z" fill={INK} />
      <path d="M29.5 46 Q32 48.5 34.5 46" stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
    </>
  ),
  pig: (c) => (
    <>
      <path d="M13 29 Q8 13 15 11 Q24 13 27 21 Z M51 29 Q56 13 49 11 Q40 13 37 21 Z" fill={c} />
      <path d="M15 24 Q13 16 16 15 Q21 17 22 21 Z M49 24 Q51 16 48 15 Q43 17 42 21 Z" fill={INK} opacity={0.22} />
      <circle cx={32} cy={36} r={20} fill={c} />
      <Eye x={24} y={32} />
      <Eye x={40} y={32} />
      <ellipse cx={32} cy={41} rx={8} ry={6} fill="#fff" opacity={0.45} />
      <ellipse cx={29} cy={41} rx={1.6} ry={2.3} fill={INK} opacity={0.75} />
      <ellipse cx={35} cy={41} rx={1.6} ry={2.3} fill={INK} opacity={0.75} />
      <path d="M28 50 Q32 52.5 36 50" stroke={INK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      <Cheeks y={42} spread={14} />
    </>
  ),
  monkey: (c) => (
    <>
      <circle cx={12} cy={34} r={7.5} fill={c} />
      <circle cx={52} cy={34} r={7.5} fill={c} />
      <circle cx={12} cy={34} r={4} fill="#f6dcbc" />
      <circle cx={52} cy={34} r={4} fill="#f6dcbc" />
      <circle cx={32} cy={35} r={20} fill={c} />
      <path d="M32 27 Q24 20 19 28 Q17 35 22 39 Q18 52 32 53 Q46 52 42 39 Q47 35 45 28 Q40 20 32 27 Z" fill="#f6dcbc" />
      <Eye x={25.5} y={32} />
      <Eye x={38.5} y={32} />
      <path d="M30 40 L30.2 40 M34 40 L34.2 40" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      <path d="M25 45 Q32 51 39 45" stroke={INK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
    </>
  ),
  elephant: (c) => (
    <>
      <ellipse cx={13} cy={32} rx={11} ry={14} fill={c} />
      <ellipse cx={51} cy={32} rx={11} ry={14} fill={c} />
      <ellipse cx={13} cy={33} rx={6.5} ry={9.5} fill="#ffc9d6" opacity={0.75} />
      <ellipse cx={51} cy={33} rx={6.5} ry={9.5} fill="#ffc9d6" opacity={0.75} />
      <path d="M16 32 Q16 15 32 15 Q48 15 48 32 Q48 44 38 46 L26 46 Q16 44 16 32 Z" fill={c} />
      <path d="M22 42 Q20 49 25 51 L26 43 Z M42 42 Q44 49 39 51 L38 43 Z" fill={WHITE} />
      <path d="M26 38 L27 53 Q28 59 34 58 Q39 57 38 53 Q35 55 35.5 51 L38 38 Z" fill={c} />
      <path d="M28 43 L36 43 M28.4 47 L35.4 47 M28.8 51 L34.8 51" stroke={INK} strokeWidth={1.1} opacity={0.35} strokeLinecap="round" />
      <Eye x={25} y={31} />
      <Eye x={39} y={31} />
    </>
  ),
  unicorn: (c) => (
    <>
      <path d="M15 26 L16 11 L26 20 Z M49 26 L48 11 L38 20 Z" fill={c} />
      <path d="M28.5 20 L32 2 L35.5 20 Z" fill="#ffd97a" />
      <path d="M29.6 14.5 L34 12.5 M30.6 9.5 L33 8.3" stroke="#d99a2b" strokeWidth={1.2} />
      <path d="M17 32 Q17 17 32 17 Q47 17 47 32 L45 47 Q43 57 32 57 Q21 57 19 47 Z" fill={c} />
      <ellipse cx={32} cy={48} rx={11.5} ry={8} fill={WHITE} opacity={0.7} />
      <path d="M33 17 Q20 14 14 25 Q9 35 13 46 Q17 40 19 34 Q24 30 26 24 Q30 23 33 17 Z" fill="#ff7ab8" />
      <path d="M29 18 Q19 19 16 28 Q13 35 14 41" stroke="#7fe0e8" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Eye x={26} y={35} />
      <Eye x={39} y={35} />
      <circle cx={28} cy={46} r={1.4} fill={INK} opacity={0.7} />
      <circle cx={36} cy={46} r={1.4} fill={INK} opacity={0.7} />
      <path d="M28 51 Q32 54 36 51" stroke={INK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
    </>
  ),
  dragon: (c) => (
    <>
      <path d="M20 22 Q12 17 13 6 Q21 9 26 19 Z M44 22 Q52 17 51 6 Q43 9 38 19 Z" fill="#ffd97a" />
      <path d="M14 36 L3 30 L8 38 L4 44 L15 43 Z M50 36 L61 30 L56 38 L60 44 L49 43 Z" fill={c} />
      <path d="M14 36 L3 30 L8 38 L4 44 L15 43 Z M50 36 L61 30 L56 38 L60 44 L49 43 Z" fill={INK} opacity={0.3} />
      <path d="M13 34 Q13 16 32 16 Q51 16 51 34 Q51 56 32 56 Q13 56 13 34 Z" fill={c} />
      <path d="M28.5 17 L32 10 L35.5 17 L34 24 L30 24 Z" fill={INK} opacity={0.3} />
      <ellipse cx={32} cy={46} rx={13} ry={8.5} fill="#fff" opacity={0.35} />
      <Eye x={24} y={32} r={3.2} />
      <Eye x={40} y={32} r={3.2} />
      <circle cx={27} cy={42.5} r={1.6} fill={INK} opacity={0.7} />
      <circle cx={37} cy={42.5} r={1.6} fill={INK} opacity={0.7} />
      <path d="M23 47 Q32 54 41 47" stroke={INK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <path d="M25.5 48.6 L27.5 53 L29.5 50.4 Z M34.5 50.4 L36.5 53 L38.5 48.6 Z" fill="#fff" />
    </>
  ),
};

/** Where accessories sit on each animal: hat brim y, eye centre y, half the distance between the eyes, a lens radius and the upper lip y. */
const ANCHORS: Record<AvatarId, { hat: number; eyeY: number; dx: number; r: number; lip: number }> = {
  fox: { hat: 20, eyeY: 33, dx: 8, r: 5.5, lip: 48.5 },
  cat: { hat: 18, eyeY: 34, dx: 7, r: 5, lip: 43 },
  frog: { hat: 17, eyeY: 24, dx: 11, r: 6.5, lip: 41 },
  penguin: { hat: 14, eyeY: 33, dx: 6, r: 4.6, lip: 45.5 },
  owl: { hat: 17, eyeY: 32, dx: 8, r: 7.5, lip: 45 },
  rabbit: { hat: 23, eyeY: 37, dx: 6, r: 4.6, lip: 45 },
  bear: { hat: 17, eyeY: 33, dx: 7, r: 5, lip: 43.8 },
  panda: { hat: 17, eyeY: 34, dx: 8, r: 6, lip: 44.5 },
  koala: { hat: 20, eyeY: 34, dx: 7, r: 5, lip: 48 },
  turtle: { hat: 19, eyeY: 38, dx: 6, r: 4.6, lip: 44 },
  crab: { hat: 16, eyeY: 20, dx: 8, r: 5, lip: 43 },
  octopus: { hat: 13, eyeY: 29, dx: 7, r: 5, lip: 36 },
  moose: { hat: 20, eyeY: 31, dx: 6, r: 4.8, lip: 50 },
  dog: { hat: 19, eyeY: 33, dx: 7, r: 5, lip: 45.5 },
  lion: { hat: 18, eyeY: 32, dx: 6.5, r: 5, lip: 43 },
  pig: { hat: 18, eyeY: 32, dx: 8, r: 5.2, lip: 48 },
  monkey: { hat: 17, eyeY: 32, dx: 6.5, r: 5, lip: 43 },
  elephant: { hat: 17, eyeY: 31, dx: 7, r: 5, lip: 41 },
  unicorn: { hat: 19, eyeY: 35, dx: 6.5, r: 4.8, lip: 49.5 },
  dragon: { hat: 18, eyeY: 32, dx: 8, r: 5.5, lip: 45.5 },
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
  santa: (
    <>
      <path d="M-13 0 Q-11 -17 3 -18 Q16 -17 19 -4 Q13 -9 9 -8 Q13 -4 13 0 Z" fill="#e8434f" />
      <path d="M9 -8 Q11 -12 8 -15" stroke="#b92a37" strokeWidth={1.2} fill="none" strokeLinecap="round" />
      <circle cx={19} cy={-2.5} r={4} fill="#fffaf3" />
      <rect x={-15} y={-3.5} width={30} height={6.5} rx={3.2} fill="#fffaf3" />
    </>
  ),
  cowboy: (
    <>
      <path d="M-10 0 Q-11 -15 -5 -16 Q0 -12 5 -16 Q11 -15 10 0 Z" fill="#a0673a" />
      <path d="M-22 -5 Q-14 1 0 1 Q14 1 22 -5 Q20 5 0 5 Q-20 5 -22 -5 Z" fill="#86522b" />
      <path d="M-10.4 -4 Q0 -1 10.4 -4 L10.2 -1 Q0 2 -10.2 -1 Z" fill="#3b2415" />
      <path d="M0 -4.6 l.8 1.5 1.7 .2 -1.2 1.2 .3 1.7 -1.6 -.8 -1.6 .8 .3 -1.7 -1.2 -1.2 1.7 -.2 Z" fill="#ffd23f" />
    </>
  ),
  pirate: (
    <>
      <path d="M-19 1 Q-17 -8 -9 -11 Q0 -21 9 -11 Q17 -8 19 1 Q0 -5 -19 1 Z" fill="#22262e" stroke="#ffd23f" strokeWidth={1.3} strokeLinejoin="round" />
      <path d="M-4.5 -4.6 L4.5 -9.5 M4.5 -4.6 L-4.5 -9.5" stroke="#fffaf3" strokeWidth={1.4} strokeLinecap="round" />
      <circle cx={0} cy={-9} r={3.4} fill="#fffaf3" />
      <rect x={-1.7} y={-7} width={3.4} height={2.6} rx={0.8} fill="#fffaf3" />
      <circle cx={-1.3} cy={-9.2} r={0.9} fill="#22262e" />
      <circle cx={1.3} cy={-9.2} r={0.9} fill="#22262e" />
    </>
  ),
  chef: (
    <>
      <circle cx={-8} cy={-13} r={6.5} fill="#fffaf3" />
      <circle cx={8} cy={-13} r={6.5} fill="#fffaf3" />
      <circle cx={0} cy={-16} r={7.5} fill="#fffaf3" />
      <path d="M-10.5 -12 L10.5 -12 L10 1 L-10 1 Z" fill="#fffaf3" />
      <path d="M-10.2 -4 L10.2 -4 M-4 -7 L-4 -12 M4 -7 L4 -12" stroke="#c9c2b6" strokeWidth={1.1} strokeLinecap="round" />
    </>
  ),
  graduate: (
    <>
      <path d="M-10 -8 L10 -8 L11 0 Q0 4 -11 0 Z" fill="#2f3542" />
      <path d="M0 -16 L20 -9 L0 -2 L-20 -9 Z" fill="#22262e" stroke="#4a5264" strokeWidth={0.9} strokeLinejoin="round" />
      <path d="M0 -9 L15 -6.5 L15 2" stroke="#ffd23f" strokeWidth={1.3} fill="none" strokeLinecap="round" />
      <path d="M13.2 1 L16.8 1 L17.4 7 L12.6 7 Z" fill="#ffd23f" />
    </>
  ),
  sombrero: (
    <>
      <path d="M-9 0 Q-8 -17 0 -17 Q8 -17 9 0 Z" fill="#f0c25a" />
      <ellipse cx={0} cy={0.5} rx={24} ry={5} fill="#e0a83c" />
      <path d="M-22 0.5 Q0 8 22 0.5" stroke="#e8434f" strokeWidth={1.7} fill="none" strokeDasharray="3 2" />
      <path d="M-9.2 -3 Q0 0 9.2 -3 L8.8 -7 Q0 -4 -8.8 -7 Z" fill="#2f9e6e" />
    </>
  ),
  explorer: (
    <>
      <path d="M-13 0 Q-13 -15 0 -15 Q13 -15 13 0 Z" fill="#e2cf9c" />
      <path d="M-6 -1 Q-6 -12 0 -15 Q6 -12 6 -1" stroke="#c0a868" strokeWidth={1} fill="none" />
      <path d="M-19 3 Q-14 -3 0 -3 Q14 -3 19 3 Q0 0 -19 3 Z" fill="#cdb57a" />
      <path d="M-12.9 -3 Q0 -7 12.9 -3 L13 0 Q0 -4 -13 0 Z" fill="#7a5a30" />
      <circle cx={0} cy={-15} r={1.7} fill="#c0a868" />
    </>
  ),
  halo: (
    <>
      <ellipse cx={0} cy={-10} rx={13} ry={4} fill="none" stroke="#ffe066" strokeWidth={5} opacity={0.3} />
      <ellipse cx={0} cy={-10} rx={13} ry={4} fill="none" stroke="#ffe066" strokeWidth={2.6} />
    </>
  ),
};

/** With a hat on, the animal shrinks towards the bottom of the badge to make headroom. */
const HAT_SHRINK = 0.84;

const STAR = 'M0 -1 L0.29 -0.4 L0.95 -0.31 L0.47 0.15 L0.59 0.81 L0 0.5 L-0.59 0.81 L-0.47 0.15 L-0.95 -0.31 L-0.29 -0.4 Z';
const HEART = 'M0 0.85 C-1.25 0 -1.1 -0.9 -0.5 -0.9 C-0.2 -0.9 0 -0.65 0 -0.45 C0 -0.65 0.2 -0.9 0.5 -0.9 C1.1 -0.9 1.25 0 0 0.85 Z';

function Eyewear({ kind, eyeY: y, dx, r }: { kind: Exclude<EyewearId, 'none'>; eyeY: number; dx: number; r: number }) {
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
    case 'stars':
      return (
        <>
          {[left, right].map((x) => (
            <path key={x} d={STAR} transform={`translate(${x} ${y}) scale(${r * 1.45})`} fill="#ffd23f" fillOpacity={0.92} stroke="#b9820b" strokeWidth={1.2 / (r * 1.45)} strokeLinejoin="round" />
          ))}
          {bridge}
        </>
      );
    case 'threeD':
      return (
        <>
          <rect x={left - r * 1.2} y={y - r * 0.95} width={right - left + r * 2.4} height={r * 1.9} rx={1.6} fill="#fffaf3" />
          <rect x={left - r * 0.85} y={y - r * 0.6} width={r * 1.7} height={r * 1.2} rx={0.8} fill="#e8434f" />
          <rect x={right - r * 0.85} y={y - r * 0.6} width={r * 1.7} height={r * 1.2} rx={0.8} fill="#2aa7e0" />
        </>
      );
    case 'goggles':
      return (
        <>
          <path d={`M${left - r * 1.2} ${y} L15.5 ${y - 1} M${right + r * 1.2} ${y} L48.5 ${y - 1}`} stroke="#22262e" strokeWidth={3} />
          <rect x={left - r * 1.3} y={y - r} width={right - left + r * 2.6} height={r * 2} rx={r * 0.9} fill="#ff9f43" stroke="#fffaf3" strokeWidth={1.8} />
          <path d={`M${left - r * 0.5} ${y + r * 0.4} L${left + r * 0.4} ${y - r * 0.5} M${left + r * 0.3} ${y + r * 0.5} L${left + r * 0.9} ${y - r * 0.1}`} stroke="#fff" strokeOpacity={0.75} strokeWidth={1.5} strokeLinecap="round" />
        </>
      );
    case 'eyepatch':
      return (
        <>
          <path d={`M${left - r - 3} ${y - r - 5} L${right + r + 3} ${y + 1}`} stroke="#14171c" strokeWidth={1.5} strokeLinecap="round" />
          <path d={`M${left - r} ${y - r * 0.8} Q${left} ${y - r * 1.2} ${left + r} ${y - r * 0.6} Q${left + r} ${y + r} ${left} ${y + r * 1.1} Q${left - r} ${y + r} ${left - r} ${y - r * 0.8} Z`} fill="#14171c" />
        </>
      );
  }
}

const GARLAND = [[13, 49], [19, 54], [26, 57], [33, 58], [40, 57], [46, 53.5], [51, 48.5]];

function Extra({ kind, lip }: { kind: Exclude<ExtraId, 'none'>; lip: number }) {
  switch (kind) {
    case 'moustache':
      return <path d={`M32 ${lip - 1} Q27 ${lip - 4} 23 ${lip} Q21 ${lip + 2} 18 ${lip - 0.5} Q19 ${lip + 6} 25 ${lip + 4.5} Q30 ${lip + 4} 32 ${lip + 1} Q34 ${lip + 4} 39 ${lip + 4.5} Q45 ${lip + 6} 46 ${lip - 0.5} Q43 ${lip + 2} 41 ${lip} Q37 ${lip - 4} 32 ${lip - 1} Z`} fill="#4a2f1d" stroke="#fffaf3" strokeOpacity={0.35} strokeWidth={0.6} />;
    case 'beard':
      return (
        <>
          <path d={`M15 ${lip - 5} Q19 ${lip - 1} 25 ${lip - 1} Q32 ${lip - 4} 39 ${lip - 1} Q45 ${lip - 1} 49 ${lip - 5} Q51 ${lip + 9} 41 ${lip + 13} Q37 ${lip + 17} 32 ${lip + 18} Q27 ${lip + 17} 23 ${lip + 13} Q13 ${lip + 9} 15 ${lip - 5} Z`} fill="#fffaf3" />
          <path d={`M27.5 ${lip + 2} Q32 ${lip + 5.5} 36.5 ${lip + 2} Z`} fill="#b84a5a" />
          <path d={`M23 ${lip + 6} Q24 ${lip + 9} 27 ${lip + 11} M41 ${lip + 6} Q40 ${lip + 9} 37 ${lip + 11}`} stroke="#cfc6b8" strokeWidth={1.1} fill="none" strokeLinecap="round" />
        </>
      );
    case 'bowtie':
      return (
        <>
          <path d="M31 55 L19 49.5 Q17.5 55 19 60.5 Z M33 55 L45 49.5 Q46.5 55 45 60.5 Z" fill="#e8434f" stroke="#8f1f2b" strokeWidth={0.9} strokeLinejoin="round" />
          <rect x={29} y={52} width={6} height={6} rx={1.8} fill="#b92a37" />
        </>
      );
    case 'scarf':
      return (
        <>
          <path d="M39 53 L46 52 L49 64 L41 64 Z" fill="#2458a8" />
          <path d="M11 46 Q32 60 53 46 L55 52 Q32 67 9 52 Z" fill="#e8434f" />
          <path d="M20 51 L18.5 57.5 M44 51 L45.5 57.5 M30 54 L29.5 60.5 M35 54 L35.5 60.5" stroke="#fffaf3" strokeWidth={2} />
        </>
      );
    case 'medal':
      return (
        <>
          <path d="M18 47 L30 55 M46 47 L34 55" stroke="#e8434f" strokeWidth={3.6} />
          <circle cx={32} cy={56} r={6.2} fill="#ffd23f" stroke="#b9820b" strokeWidth={1.2} />
          <path d={STAR} transform="translate(32 56.2) scale(3.6)" fill="#fff3b8" />
        </>
      );
    case 'lei':
      return (
        <>
          {GARLAND.map(([x, y], i) => (
            <g key={x}>
              <circle cx={x} cy={y} r={4.3} fill={['#ff7ab8', '#ffd23f', '#fffaf3'][i % 3]} />
              <circle cx={x} cy={y} r={1.5} fill={['#ffd23f', '#e8434f', '#ff9f43'][i % 3]} />
            </g>
          ))}
        </>
      );
  }
}

const SPECKS = [[9, 20], [16, 9], [27, 5], [41, 7], [52, 13], [58, 25], [5, 34], [59, 40], [8, 47], [54, 52]];

/** Patterns fill the 64×64 badge behind the animal; `c` is the player's colour. */
const BACKGROUND_DRAWINGS: Record<Exclude<BackgroundId, 'none'>, (c: string) => ReactNode> = {
  rays: (c) => (
    <g fill={c} opacity={0.42}>
      {Array.from({ length: 8 }, (_, i) => <path key={i} d="M32 36 L25 -16 L39 -16 Z" transform={`rotate(${i * 45} 32 36)`} />)}
    </g>
  ),
  stripes: (c) => <path d="M-8 18 L18 -8 M-8 36 L36 -8 M-8 54 L54 -8 M-8 72 L72 -8 M10 72 L72 10 M28 72 L72 28 M46 72 L72 46" stroke={c} strokeWidth={5} opacity={0.38} />,
  dots: (c) => (
    <g fill={c} opacity={0.5}>
      {[4, 15, 26, 37, 48, 59].flatMap((y, row) => [0, 11, 22, 33, 44, 55, 66].map((x) => <circle key={`${x}-${y}`} cx={x - (row % 2) * 5.5} cy={y} r={2.3} />))}
    </g>
  ),
  globe: () => (
    <>
      <rect width={64} height={64} fill="#2f7fb8" />
      <path d="M3 14 Q14 2 27 5 Q29 12 20 16 Q21 23 12 27 Q4 25 0 30 Z M42 3 Q56 6 62 20 Q56 27 50 22 Q43 19 45 12 Z M54 34 L64 32 L64 50 Q55 48 54 34 Z M0 40 Q9 40 11 50 Q8 58 4 54 Z" fill="#5fbf7a" />
      <path d="M32 0 V64 M0 32 H64 M32 0 Q8 32 32 64 M32 0 Q56 32 32 64 M4 15 H60 M4 49 H60" stroke="#fff" strokeOpacity={0.28} strokeWidth={0.8} fill="none" />
    </>
  ),
  mountains: () => (
    <>
      <rect width={64} height={64} fill="#f4a878" />
      <circle cx={49} cy={16} r={6} fill="#ffe9a8" />
      <path d="M-4 48 L13 14 L30 48 Z M28 48 L48 22 L70 48 Z" fill="#6a5a8c" />
      <path d="M13 14 L7.5 25 L11 23.5 L13.5 27 L16 23.5 L18.5 25 Z M48 22 L42.5 29 L46 28.5 L48.5 31 L51 28.5 L54 29 Z" fill="#fffaf3" />
      <rect y={45} width={64} height={20} fill="#3f6b5c" />
    </>
  ),
  waves: () => (
    <>
      <rect width={64} height={64} fill="#8ed8f0" />
      {[18, 30, 42, 54].map((y, i) => (
        <path key={y} d={`M${-6 - (i % 2) * 8} ${y} q8 -8 16 0 t16 0 t16 0 t16 0 t16 0 V64 H-14 Z`} fill={['#5bb8e0', '#3d9bcd', '#2a7fb5', '#1d6497'][i]} />
      ))}
    </>
  ),
  stars: () => (
    <>
      <rect width={64} height={64} fill="#1b1f4b" />
      <path d="M55 12 A8 8 0 1 1 45 7 A6.5 6.5 0 0 0 55 12 Z" fill="#ffe9a8" />
      {SPECKS.filter((_, i) => i !== 3 && i !== 4).map(([x, y], i) => <path key={x} d={STAR} transform={`translate(${x} ${y}) scale(${i % 2 ? 1.6 : 2.6})`} fill="#fff3b8" />)}
    </>
  ),
  snow: () => (
    <>
      <rect width={64} height={64} fill="#5d8fc4" />
      {[...SPECKS, [34, 12], [21, 17], [46, 21], [14, 31], [52, 34]].map(([x, y], i) => <circle key={`${x}-${y}`} cx={x} cy={y} r={i % 3 ? 1.4 : 2.2} fill="#fff" />)}
      <path d="M0 50 Q16 43 32 49 Q48 55 64 47 V64 H0 Z" fill="#fffaf3" />
    </>
  ),
  confetti: () => (
    <>
      <rect width={64} height={64} fill="#3a2f5c" />
      {[...SPECKS, [34, 13], [20, 18], [47, 22], [13, 29], [52, 33]].map(([x, y], i) => (
        <rect key={`${x}-${y}`} x={x - 1.4} y={y - 2.4} width={2.8} height={4.8} rx={0.8} transform={`rotate(${i * 47} ${x} ${y})`} fill={['#ff7a6b', '#ffd23f', '#4fcf7f', '#62c6f5', '#ee5fd2'][i % 5]} />
      ))}
    </>
  ),
};

/** A round illustrated animal badge, tinted with the player's colour and wearing their look. */
export function Avatar({ avatar, color, look, size = 24, className = '' }: { avatar: string; color?: string; look?: Partial<PlayerLook>; size?: number; className?: string }) {
  const clipId = useId();
  const found = findAvatar(avatar);
  if (!found) return <span className={`inline-block shrink-0 rounded-full bg-white/20 ${className}`} style={{ width: size, height: size }} />;
  const tint = color ?? found.color;
  const { hat: hatY, eyeY, dx, r, lip } = ANCHORS[found.id];
  const { hat, eyes, extra, background } = normalizeLook(look);
  const hasHat = hat !== 'none';
  const shrink = hasHat ? `translate(32 60) scale(${HAT_SHRINK}) translate(-32 -60)` : undefined;
  const onFace = extra === 'moustache' || extra === 'beard';
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`shrink-0 ${className}`} role="img" aria-label={translateUiText(found.name)}>
      <clipPath id={clipId}><circle cx={32} cy={32} r={32} /></clipPath>
      <circle cx={32} cy={32} r={32} style={{ fill: `color-mix(in srgb, ${tint} 22%, #2b323d)` }} />
      {background !== 'none' && (
        <>
          <g clipPath={`url(#${clipId})`}>{BACKGROUND_DRAWINGS[background](tint)}</g>
          <circle cx={32} cy={32} r={30.8} fill="none" stroke={tint} strokeWidth={2.4} />
        </>
      )}
      <g transform={shrink}>
        {DRAWINGS[found.id](tint)}
        {eyes !== 'none' && <Eyewear kind={eyes} eyeY={eyeY} dx={dx} r={r} />}
      </g>
      {extra !== 'none' && <g clipPath={`url(#${clipId})`}><g transform={onFace ? shrink : undefined}><Extra kind={extra} lip={lip} /></g></g>}
      {hasHat && <g transform={`translate(32 ${60 - (60 - hatY) * HAT_SHRINK}) scale(${0.92 * HAT_SHRINK})`}>{HAT_DRAWINGS[hat]}</g>}
    </svg>
  );
}
