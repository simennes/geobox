import type { ReactNode } from 'react';
import type { ModeId } from '../../shared/types';
import { FIND_AREA_ART, FIND_WORLD_ART, WORLD_ART } from './mapArt';
import { MODE_ICONS } from './ui';

const W = 'currentColor';
const line = { fill: 'none', stroke: W, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Pin({ x, y, s = 1, fill = W, hole }: { x: number; y: number; s?: number; fill?: string; hole: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0C-8-10-11-14-11-20a11 11 0 0 1 22 0c0 6-3 10-11 20Z" fill={fill} />
      <circle cy={-20} r={4.2} fill={hole} />
    </g>
  );
}

/** Area highlighted per Find on map topic; the others show a few countries around the world. */
const FIND_AREAS: Record<string, keyof typeof FIND_AREA_ART> = { europe: 'europe', europeanCapitals: 'europe', africa: 'africa', asia: 'asia', americas: 'americas', usStates: 'usa' };

/** One drawing per mode on a 96×64 canvas; `tone` is the colour behind it, used for cut-outs. */
export function ModeArt({ modeId, topicId, tone, className }: { modeId: ModeId; topicId?: string; tone: string; className?: string }) {
  const art: Partial<Record<ModeId, ReactNode>> = {
    mapPin: <><path d={WORLD_ART} fill={W} opacity={0.32} /><Pin x={50} y={50} s={1.4} hole={tone} /></>,
    findOnMap: <><path d={FIND_WORLD_ART} fill={W} opacity={0.32} /><path d={FIND_AREA_ART[FIND_AREAS[topicId ?? ''] ?? 'world']} fill={W} /></>,
    whereWhen: <><path d={WORLD_ART} fill={W} opacity={0.28} /><Pin x={30} y={53} s={1.35} hole={tone} /><circle cx={66} cy={35} r={17} fill={W} /><path d="M66 25v10l7 5" fill="none" stroke={tone} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" /></>,
    ranking: <>{[14, 26, 38, 50].map((h, i) => <rect key={i} x={12 + i * 19} y={58 - h} width={15} height={h} rx={3.5} fill={W} opacity={0.4 + i * 0.2} />)}</>,
    timeline: <><path d="M6 34h84" {...line} strokeWidth={4} />{[18, 40, 62, 82].map((x, i) => <g key={x}><circle cx={x} cy={34} r={6} fill={i === 2 ? W : tone} stroke={W} strokeWidth={3.5} /><rect x={x - 9} y={i % 2 ? 46 : 10} width={18} height={11} rx={3} fill={W} opacity={i === 2 ? 1 : 0.45} /></g>)}</>,
    listRace: <>{[10, 25, 40].map((y, i) => <g key={y}><circle cx={14} cy={y + 5} r={4} fill={W} /><rect x={24} y={y} width={[34, 26, 18][i]} height={10} rx={5} fill={W} opacity={0.5} /></g>)}<circle cx={72} cy={38} r={16} fill={W} /><rect x={68} y={14} width={8} height={6} rx={2} fill={W} /><path d="M72 28v10h7" fill="none" stroke={tone} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" /></>,
    letterChallenge: <>{['A', 'B', 'C'].map((c, i) => <g key={c}><rect x={7 + i * 28} y={17 + (i % 2) * 4} width={25} height={28} rx={6} fill={W} opacity={1 - i * 0.2} /><text x={19.5 + i * 28} y={38 + (i % 2) * 4} textAnchor="middle" fontSize={19} fontWeight={700} fill={tone}>{c}</text></g>)}</>,
    grid: <>{[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={21 + c * 18.5} y={5 + r * 18.5} width={16} height={16} rx={4} fill={W} opacity={[1, 3, 4, 8].includes(r * 3 + c) ? 1 : 0.32} />))}</>,
    top10: <>{['1', '2', '10'].map((n, i) => <g key={n}><rect x={14} y={4 + i * 20} width={20} height={16} rx={4} fill={W} opacity={i ? 0.75 : 1} /><text x={24} y={16 + i * 20} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={tone}>{n}</text><rect x={40} y={8 + i * 20} width={[42, 33, 22][i]} height={8} rx={4} fill={W} opacity={i ? 0.45 : 1} /></g>)}</>,
    nameIt: <><path d="M28 3h40a9 9 0 0 1 9 9v18a9 9 0 0 1-9 9H54l-6 7-6-7H28a9 9 0 0 1-9-9V12a9 9 0 0 1 9-9Z" fill={W} /><text x={48} y={31} textAnchor="middle" fontSize={28} fontWeight={700} fill={tone}>?</text><rect x={19} y={51} width={58} height={11} rx={5.5} fill={W} opacity={0.4} /><path d="M27 54v5" {...line} strokeWidth={2} /></>,
    closestGuess: <><circle cx={44} cy={35} r={26} fill={W} opacity={0.28} /><circle cx={44} cy={35} r={17} fill={W} opacity={0.45} /><circle cx={44} cy={35} r={8} fill={W} /><path d="M45 34L73 11" stroke={tone} strokeWidth={8} strokeLinecap="round" /><path d="M45 34L73 11" {...line} strokeWidth={3.5} /><path d="M69 14l1-9 8-4-1 8 8 2-7 6-9-1" fill={W} stroke={tone} strokeWidth={1.5} strokeLinejoin="round" /></>,
    clueLadder: <>{[0, 1, 2, 3].map((i) => <rect key={i} x={10} y={48 - i * 13} width={26 + i * 7} height={9} rx={4.5} fill={W} opacity={0.35 + i * 0.12} />)}<path d="M73 13a14 14 0 0 1 8 25.500c-2 1.5-2.5 3-2.5 5.500h-11c0-2.5-.5-4-2.5-5.500A14 14 0 0 1 73 13Z" fill={W} /><rect x={67.5} y={47} width={11} height={4} rx={2} fill={W} /><rect x={69.5} y={53} width={7} height={4} rx={2} fill={W} /></>,
    minefield: <><circle cx={44} cy={38} r={20} fill={W} /><rect x={51} y={12} width={12} height={10} rx={2} transform="rotate(38 57 17)" fill={W} /><path d="M62 13c5-8 12-6 15-1" {...line} /><path d="M81 6l3-4M84 13l6 1M79 19l2 5" {...line} /><path d="M32 36c1-6 5-9 10-10" fill="none" stroke={tone} strokeWidth={4} strokeLinecap="round" /></>,
    pickUntilWrong: <>{[0, 1, 2, 3, 4, 5].map((i) => { const x = 10 + (i % 3) * 27; const y = 7 + Math.floor(i / 3) * 27; const wrong = i === 4; return <g key={i}><rect x={x} y={y} width={23} height={23} rx={6} fill={W} opacity={i > 4 ? 0.3 : i < 4 ? 0.55 : 1} />{i < 4 && <path d={`M${x + 6} ${y + 12}l4 4 7-8`} fill="none" stroke={tone} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />}{wrong && <path d={`M${x + 7} ${y + 7}l9 9m0-9l-9 9`} stroke={tone} strokeWidth={4} strokeLinecap="round" />}</g>; })}</>,
    bidProve: <><g transform="rotate(-38 46 26)"><rect x={30} y={13} width={32} height={20} rx={4} fill={W} /><rect x={25} y={10} width={7} height={26} rx={3} fill={W} /><rect x={60} y={10} width={7} height={26} rx={3} fill={W} /><rect x={43} y={33} width={6.5} height={30} rx={3} fill={W} opacity={0.65} /></g><rect x={8} y={52} width={34} height={8} rx={4} fill={W} opacity={0.5} /></>,
  };
  const Icon = MODE_ICONS[modeId];
  if (!art[modeId]) return <Icon className={className} aria-hidden="true" />;
  return <svg viewBox="0 0 96 64" className={className} aria-hidden>{art[modeId]}</svg>;
}
