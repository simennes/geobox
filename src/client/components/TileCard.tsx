import { motion } from 'motion/react';
import type { Tile } from '../../shared/types';
import { ModeArt } from './ModeArt';
import { CATEGORY_COLORS, CATEGORY_ICONS } from './ui';

export function TileCard({ tile, index, onPick, compact = false }: { tile: Tile; index: number; onPick?: () => void; compact?: boolean }) {
  const category = tile.category ?? 'geography';
  const color = CATEGORY_COLORS[category].solid;
  const CategoryIcon = CATEGORY_ICONS[category];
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
      className={`relative flex min-w-0 flex-col overflow-hidden text-left text-white ${compact ? 'min-h-32 gap-1.5 rounded-2xl p-2.5' : 'gap-3 rounded-3xl p-5'}`}
      style={{ background: color }}
    >
      <CategoryIcon aria-hidden className={`absolute opacity-65 ${compact ? 'right-2 top-2' : 'right-4 top-4'}`} size={compact ? 13 : 22} />
      <span className={`relative w-full flex-1 ${compact ? 'min-h-11' : 'min-h-12'}`}>
        <ModeArt modeId={tile.modeId} topicId={tile.topicId} tone={color} className={`absolute inset-0 m-auto h-full max-w-full ${compact ? 'max-h-12' : 'max-h-28'}`} />
      </span>
      <span className="w-full">
        <span className={`block font-medium text-white/85 ${compact ? 'text-[10px] leading-tight' : 'text-[clamp(0.75rem,1vw,1rem)]'}`}>{tile.modeName}</span>
        <span className={`block font-semibold leading-tight hyphens-auto ${compact ? 'text-[13px] [overflow-wrap:anywhere]' : 'text-[clamp(1rem,1.8vw,1.625rem)]'}`}>{tile.topicTitle}</span>
      </span>
    </motion.button>
  );
}
