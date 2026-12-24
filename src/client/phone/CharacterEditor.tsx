import { Dices, Glasses, GraduationCap, Image, PaintBucket, PawPrint, Ribbon, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { AVATARS, BACKGROUNDS, EXTRAS, EYEWEAR, findAvatar, HATS, normalizeLook, PALETTE, type PlayerLook } from '../../shared/avatars';
import { Avatar } from '../components/Avatar';
import { TapTick } from '../components/TapTick';
import { translateUiText } from '../i18n';

const DESIGN_KEY = 'geobox.look';

export interface Design extends PlayerLook {
  avatar: string;
  color: string;
}

const randomItem = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];

export function loadDesign(): Design {
  let saved: Partial<Design> = {};
  try {
    saved = JSON.parse(localStorage.getItem(DESIGN_KEY) ?? '{}') ?? {};
  } catch {
    // A broken saved design is replaced by a new one.
  }
  return { avatar: findAvatar(saved.avatar ?? '')?.id ?? randomItem(AVATARS).id, color: saved.color ?? '', ...normalizeLook(saved) };
}

export function saveDesign(design: Design): void {
  localStorage.setItem(DESIGN_KEY, JSON.stringify(design));
}

type Tab = 'avatar' | 'color' | 'hat' | 'eyes' | 'extra' | 'background';
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'avatar', label: 'Animal', icon: PawPrint },
  { id: 'color', label: 'Colour', icon: PaintBucket },
  { id: 'hat', label: 'Hat', icon: GraduationCap },
  { id: 'eyes', label: 'Glasses', icon: Glasses },
  { id: 'extra', label: 'Extras', icon: Ribbon },
  { id: 'background', label: 'Scene', icon: Image },
];
const OPTIONS = { avatar: AVATARS, hat: HATS, eyes: EYEWEAR, extra: EXTRAS, background: BACKGROUNDS };

export function CharacterPreview({ design, size }: { design: Design; size: number }) {
  return (
    <motion.div key={JSON.stringify(design)} initial={{ scale: 0.88, rotate: -5 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', bounce: 0.6 }} className="shrink-0">
      <Avatar avatar={design.avatar} color={design.color} look={design} size={size} />
    </motion.div>
  );
}

export function SurpriseButton({ takenColors, onChange }: { takenColors: Set<string>; onChange: (design: Design) => void }) {
  const surprise = () => {
    const freeColors = PALETTE.filter((c) => !takenColors.has(c.hex));
    onChange({
      avatar: randomItem(AVATARS).id,
      color: randomItem(freeColors.length ? freeColors : PALETTE).hex,
      hat: randomItem(HATS).id,
      eyes: randomItem(EYEWEAR).id,
      extra: randomItem(EXTRAS).id,
      background: randomItem(BACKGROUNDS).id,
    });
  };
  return (
    <button type="button" onClick={surprise} className="relative flex w-full items-center justify-center gap-2 rounded-2xl bg-white/10 px-3 py-2.5 font-bold active:bg-white/20">
      <Dices size={20} aria-hidden="true" />
      {translateUiText('Surprise me')}
      <TapTick />
    </button>
  );
}

/** Tabs and options; the options scroll on their own so the name and buttons around them stay in view. */
export function CharacterPicker({ design, takenColors, onChange }: { design: Design; takenColors: Set<string>; onChange: (design: Design) => void }) {
  const [tab, setTab] = useState<Tab>('avatar');
  const options = useRef<HTMLDivElement>(null);
  useEffect(() => {
    options.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [tab]);

  const optionClass = 'relative flex aspect-square items-center justify-center rounded-2xl p-1.5 transition-transform active:scale-90 disabled:opacity-20';
  const optionStyle = (selected: boolean) => ({
    background: selected ? `color-mix(in srgb, ${design.color} 35%, transparent)` : 'rgba(255,255,255,.05)',
    boxShadow: selected ? `inset 0 0 0 3px ${design.color}` : undefined,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="grid shrink-0 grid-cols-6 gap-1 rounded-2xl bg-white/5 p-1" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`flex min-w-0 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-bold ${tab === id ? 'text-ink' : 'text-white/60'}`}
            style={tab === id ? { background: design.color } : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            {translateUiText(label)}
          </button>
        ))}
      </div>
      <div key={tab} ref={options} role="tabpanel" className={`grid min-h-0 flex-1 content-start gap-2 overflow-y-auto overscroll-contain sm:grid-cols-6 ${tab === 'color' ? 'grid-cols-6' : 'grid-cols-4'}`}>
        {tab === 'color'
          ? PALETTE.map((c) => (
              <button key={c.id} type="button" disabled={takenColors.has(c.hex)} aria-label={translateUiText(c.name)} aria-pressed={c.hex === design.color} onClick={() => onChange({ ...design, color: c.hex })} className={optionClass} style={optionStyle(c.hex === design.color)}>
                <span className="h-4/5 w-4/5 rounded-full" style={{ background: c.hex }} />
                <TapTick />
              </button>
            ))
          : OPTIONS[tab].map((o) => (
              <button key={o.id} type="button" aria-label={translateUiText(o.name)} aria-pressed={o.id === design[tab]} onClick={() => onChange({ ...design, [tab]: o.id })} className={optionClass} style={optionStyle(o.id === design[tab])}>
                <Avatar avatar={design.avatar} color={design.color} look={design} {...(tab === 'avatar' ? { avatar: o.id } : { look: { ...design, [tab]: o.id } })} size={64} className="h-full w-full" />
                <TapTick />
              </button>
            ))}
      </div>
    </div>
  );
}
