import { translateUiText } from '../i18n';
import { Flag } from 'lucide-react';
import { motion } from 'motion/react';
import type { Player } from '../../shared/types';
import { PlayerAvatar } from './ui';

const MAX_SQUARES = 60;
const STEP_SECONDS = 0.22;
const SQUARE_COLORS = ['#8fdcc2', '#8ec5ff', '#ff8a6b', '#f6d37a'];

interface ScoreTrackProps {
  players: Player[];
  targetScore: number;
  /** Score before the last round, so tokens hop from there to their current score. */
  previousScores?: Record<string, number>;
  /** Seconds before the first token starts moving. */
  delay?: number;
  maxColumns?: number;
}

interface Cell {
  col: number;
  row: number;
}

/** Snakes back and forth from the bottom-left start up to the finish. */
function layOutSquares(count: number, cols: number, rows: number): Cell[] {
  return Array.from({ length: count }, (_, i) => {
    const line = Math.floor(i / cols);
    const col = line % 2 === 0 ? i % cols : cols - 1 - (i % cols);
    return { col, row: rows - 1 - line };
  });
}

/** Board-game track: one square per point (or per few points in long games), tokens hop forward as scores grow. */
export function ScoreTrack({ players, targetScore, previousScores = {}, delay = 0, maxColumns = 10 }: ScoreTrackProps) {
  const pointsPerSquare = Math.max(1, Math.ceil(targetScore / MAX_SQUARES));
  const squareCount = Math.ceil(targetScore / pointsPerSquare) + 1;
  const cols = Math.min(maxColumns, Math.ceil(Math.sqrt(squareCount * 2.5)));
  const rows = Math.ceil(squareCount / cols);
  const cells = layOutSquares(squareCount, cols, rows);
  const squareOf = (score: number) => Math.min(squareCount - 1, Math.max(0, Math.floor(score / pointsPerSquare)));
  const centreOf = (square: number) => ({ left: `${((cells[square].col + 0.5) / cols) * 100}%`, top: `${((cells[square].row + 0.5) / rows) * 100}%` });
  const path = cells.map((c) => `${c.col + 0.5},${c.row + 0.5}`).join(' ');

  const movers = [...players].sort((a, b) => a.score - b.score);
  const tokensOnSquare = new Map<number, string[]>();
  for (const p of movers) tokensOnSquare.set(squareOf(p.score), [...(tokensOnSquare.get(squareOf(p.score)) ?? []), p.id]);

  return (
    <div className="relative w-full" style={{ aspectRatio: `${cols} / ${rows}` }}>
      <svg viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <polyline points={path} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {cells.map((cell, square) => {
        const isFinish = square === squareCount - 1;
        const isMilestone = square > 0 && !isFinish && square % 5 === 0;
        const color = SQUARE_COLORS[Math.floor(square / 5) % SQUARE_COLORS.length];
        return (
          <div
            key={square}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-xl text-xs font-extrabold"
            style={{
              ...centreOf(square),
              width: `${(0.78 / cols) * 100}%`,
              height: `${(0.78 / rows) * 100}%`,
              background: isFinish ? '#f6d37a' : isMilestone ? `${color}40` : 'rgba(255,255,255,0.07)',
              boxShadow: isMilestone ? `inset 0 0 0 2px ${color}` : undefined,
              color: isFinish ? '#1c2128' : isMilestone ? color : 'rgba(255,255,255,0.25)',
            }}
          >
            {square === 0 ? translateUiText('Start') : isFinish ? <Flag size={20} strokeWidth={2.5} /> : isMilestone ? square * pointsPerSquare : null}
          </div>
        );
      })}
      {movers.map((p, order) => {
        const to = squareOf(p.score);
        const from = Math.min(to, squareOf(previousScores[p.id] ?? p.score));
        const hops = Array.from({ length: to - from + 1 }, (_, i) => centreOf(from + i));
        const stack = tokensOnSquare.get(to)!;
        const offset = (stack.indexOf(p.id) - (stack.length - 1) / 2) * 10;
        return (
          <motion.div
            key={p.id}
            className="absolute z-10"
            initial={hops[0]}
            animate={{ left: hops.map((h) => h.left), top: hops.map((h) => h.top) }}
            transition={{ duration: Math.max(0.01, (hops.length - 1) * STEP_SECONDS), delay: delay + order * 0.3, ease: 'linear' }}
          >
            <div style={{ transform: `translate(calc(-50% + ${offset}px), calc(-50% - ${offset / 2}px))` }}>
              <div className="rounded-full p-0.5 shadow-lg" style={{ background: p.color, opacity: p.connected ? 1 : 0.5 }}>
                <PlayerAvatar player={p} size={32} />
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
