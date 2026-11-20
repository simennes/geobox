import { translateUiText } from '../i18n';
import { Crown, Flag } from 'lucide-react';
import { motion } from 'motion/react';
import type { Player } from '../../shared/types';
import { PlayerAvatar } from './ui';

const CHECKERS = 'repeating-conic-gradient(#fffaf3 0 25%, #1c2128 0 50%) 0 0 / 8px 8px';

interface ScoreTrackProps {
  players: Player[];
  targetScore: number;
  /** Score before the last round, so tokens race from there to their current score. */
  previousScores?: Record<string, number>;
  /** Seconds before the first token starts moving. */
  delay?: number;
  /** Bigger tokens for screens where the track is the main event. */
  large?: boolean;
  /** Outline this player's lane, e.g. whoever is picking. */
  highlightId?: string | null;
}

function tokenSizeFor(count: number, large: boolean): number {
  const base = count <= 4 ? 64 : count <= 6 ? 56 : count <= 9 ? 48 : 40;
  return large && count <= 6 ? base + 8 : base;
}

/** A drag race to the target score: one lane per player, the token with the name above it speeds towards the finish line. */
export function ScoreTrack({ players, targetScore, previousScores = {}, delay = 0, large = false, highlightId }: ScoreTrackProps) {
  const token = tokenSizeFor(players.length, large);
  const roomy = large && players.length <= 6;
  const labelHeight = roomy ? 22 : 18;
  const fraction = (score: number) => Math.min(1, Math.max(0, score / Math.max(1, targetScore)));
  const topScore = Math.max(0, ...players.map((p) => p.score));
  const rankOf = (p: Player) => 1 + players.filter((o) => o.score > p.score).length;
  const moveOrder = [...players].sort((a, b) => a.score - b.score).map((p) => p.id);
  const tickStep = targetScore <= 20 ? 5 : targetScore <= 60 ? 10 : 25;
  const ticks = Array.from({ length: Math.ceil(targetScore / tickStep) - 1 }, (_, i) => ((i + 1) * tickStep) / targetScore);

  return (
    <div className="flex w-full flex-col" style={{ gap: roomy ? 8 : 5 }}>
      <div className="flex items-end text-[11px] font-extrabold uppercase tracking-widest text-white/40">
        <span className="w-7 shrink-0" />
        <div className="relative h-4 flex-1">
          <span className="absolute left-0">{translateUiText('Start')}</span>
          {ticks.map((t) => (
            <span key={t} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `calc(${token / 2}px + ${t} * (100% - ${token}px))` }}>
              {Math.round(t * targetScore)}
            </span>
          ))}
          <Flag size={16} strokeWidth={2.5} className="absolute right-0 bottom-0 text-amber" />
        </div>
        <span className="shrink-0 text-right" style={{ width: large ? 52 : 40 }} />
      </div>
      {players.map((p) => {
        const to = fraction(p.score);
        const from = Math.min(to, fraction(previousScores[p.id] ?? p.score));
        const leader = p.score > 0 && p.score === topScore;
        const distance = to - from;
        const duration = distance > 0 ? Math.min(2.4, 0.5 + distance * 4) : 0;
        const hops = Math.max(1, Math.round(duration / 0.22));
        const start = delay + moveOrder.indexOf(p.id) * 0.25;
        const align = to < 0.2 ? 'left-0' : to > 0.8 ? 'right-0' : 'left-1/2 -translate-x-1/2';
        return (
          <div key={p.id} className="flex items-end" style={{ opacity: p.connected ? 1 : 0.45 }}>
            <span className={`w-7 shrink-0 pb-1 text-center font-extrabold tabular-nums ${leader ? 'text-amber' : 'text-white/40'}`} style={{ height: token, lineHeight: `${token}px`, fontSize: large ? 18 : 15 }}>
              {rankOf(p)}
            </span>
            <div className="relative min-w-0 flex-1" style={{ height: token + labelHeight }}>
              <div
                className="absolute inset-x-0 bottom-0 overflow-hidden rounded-full"
                style={{
                  height: token,
                  background: leader ? 'linear-gradient(90deg, rgba(246,211,74,0.10), rgba(246,211,74,0.22))' : 'rgba(255,255,255,0.06)',
                  boxShadow: highlightId === p.id ? `inset 0 0 0 2px ${p.color}` : leader ? 'inset 0 0 0 1.5px rgba(246,211,74,0.55)' : undefined,
                }}
              >
                <div className="absolute inset-x-4 top-1/2 border-t-2 border-dashed border-white/10" />
                {ticks.map((t) => (
                  <div key={t} className="absolute inset-y-1 w-px bg-white/10" style={{ left: `calc(${token / 2}px + ${t} * (100% - ${token}px))` }} />
                ))}
                <div className="absolute inset-y-0 right-0 w-3 opacity-80" style={{ background: CHECKERS }} />
                <div className="absolute inset-y-0 left-0" style={{ right: token }}>
                  <motion.div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ boxSizing: 'content-box', paddingRight: token, background: `linear-gradient(90deg, ${p.color}00, ${p.color}66)` }}
                    initial={{ width: `${from * 100}%` }}
                    animate={{ width: `${to * 100}%` }}
                    transition={{ duration, delay: start, ease: 'easeOut' }}
                  />
                </div>
              </div>
              <div className="absolute inset-y-0 left-0" style={{ right: token }}>
                <motion.div
                  className="absolute bottom-0 z-10"
                  initial={{ left: `${from * 100}%` }}
                  animate={{ left: `${to * 100}%` }}
                  transition={{ duration, delay: start, ease: 'easeOut' }}
                >
                  <div className={`absolute bottom-full mb-0.5 flex max-w-40 items-center gap-1 whitespace-nowrap font-extrabold leading-none ${align}`} style={{ color: p.color, fontSize: large ? 17 : 14, textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}>
                    {leader && <Crown size={large ? 16 : 13} strokeWidth={2.8} className="shrink-0 text-amber" fill="currentColor" />}
                    <span className="min-w-0 truncate">{p.name}</span>
                  </div>
                  <motion.div
                    animate={distance > 0 ? { y: [0, -token * 0.22, 0], rotate: [0, -6, 0] } : leader ? { scale: [1, 1.06, 1] } : undefined}
                    transition={distance > 0 ? { duration: duration / hops, repeat: hops - 1, delay: start, ease: 'easeOut' } : { duration: 1.6, repeat: Infinity }}
                    className="rounded-full p-[3px]"
                    style={{ background: p.color, boxShadow: leader ? `0 0 18px 4px rgba(246,211,74,0.55)` : '0 4px 10px rgba(0,0,0,0.45)' }}
                  >
                    <PlayerAvatar player={p} size={token - 6} />
                  </motion.div>
                </motion.div>
              </div>
            </div>
            <span className="shrink-0 text-right font-extrabold tabular-nums" style={{ width: large ? 52 : 40, height: token, lineHeight: `${token}px`, fontSize: large ? 26 : 20, color: leader ? '#f6d34a' : undefined }}>
              {p.score}
            </span>
          </div>
        );
      })}
    </div>
  );
}
