import { motion } from 'motion/react';
import type { Tile } from '../../shared/types';
import { CATEGORY_ICONS, MODE_ACCENTS, MODE_ICONS } from './ui';

export function TileCard({ tile, index, onPick, compact = false }: { tile: Tile; index: number; onPick?: () => void; compact?: boolean }) {
  const accent = MODE_ACCENTS[tile.modeId];
  const Icon = MODE_ICONS[tile.modeId];
  const CategoryIcon = CATEGORY_ICONS[tile.category ?? 'geography'];
  const pickable = !tile.used && !!onPick;
  return (
    <motion.button
      initial={{ opacity: 0, y: 20, rotateX: -30 }}
      animate={{ opacity: tile.used ? 0.18 : 1, y: 0, rotateX: 0 }}
      transition={{ delay: index * 0.05 }}
      whileHover={pickable ? { scale: 1.03 } : undefined}
      whileTap={pickable ? { scale: 0.94 } : undefined}
      disabled={!pickable}
      onClick={onPick}
      className={`relative flex min-w-0 flex-col justify-between gap-1 overflow-hidden text-left ${compact ? 'min-h-24 rounded-2xl p-2.5' : 'rounded-3xl p-6'}`}
      style={{ background: `color-mix(in srgb, ${accent} 22%, #2b323d)`, boxShadow: '0 1px 0 rgba(0,0,0,.2), 0 8px 24px rgba(0,0,0,.18)' }}
    >
      <CategoryIcon
        aria-hidden
        className={`pointer-events-none absolute opacity-[0.09] ${compact ? '-bottom-2 -right-2 h-16 w-16' : '-bottom-4 -right-4 h-[70%] w-auto'}`}
        style={{ color: accent }}
        strokeWidth={1.5}
      />
      <span className={`relative flex items-start gap-1.5 font-bold uppercase ${compact ? 'text-[9px] leading-tight tracking-wide' : 'text-[clamp(0.65rem,1vw,0.875rem)] tracking-widest'}`} style={{ color: accent }}>
        <Icon className="shrink-0" size={compact ? 12 : 20} strokeWidth={2.5} />
        {tile.modeName}
      </span>
      <span className={`relative font-extrabold leading-tight hyphens-auto ${compact ? 'text-[13px] [overflow-wrap:anywhere]' : 'text-[clamp(1rem,2.2vw,1.875rem)]'}`} lang="en">
        {tile.topicTitle}
      </span>
      {tile.double && !tile.used && (
        <span className={`absolute right-0 top-0 rounded-bl-xl bg-amber font-extrabold text-ink ${compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-3 py-1 text-sm'}`}>2×</span>
      )}
    </motion.button>
  );
}
