import { Grid3x3, GripVertical, Newspaper, PawPrint, Smartphone, Sparkles, Vibrate, X, type LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { ModeId } from '../../shared/types';
import { translateUiText } from '../i18n';
import { Button, MODE_ACCENTS, MODE_ICONS } from './ui';

interface Release {
  id: string;
  date: string;
  title: string;
  /** New games, shown as big cards. */
  games?: { id: ModeId; name: string; pitch: string }[];
  /** The other big news, one short line each. */
  highlights: { icon: LucideIcon; text: string }[];
}

/** Newest first, big news only. A new id makes the notes open by themselves again. New text needs Norwegian in build-translations. */
const RELEASES: Release[] = [
  {
    id: '2026-12-24',
    date: '24.12.2026',
    title: 'The Christmas update',
    games: [
      { id: 'clueLadder', name: 'Clue ladder', pitch: 'Which country, person or animal? Dare to answer on the first clue?' },
      { id: 'whereWhen', name: 'Where and when', pitch: 'Pin the event on the map and guess the year.' },
      { id: 'bidProve', name: 'Bid and prove', pitch: 'How many can you name? Bid high, then deliver.' },
    ],
    highlights: [
      { icon: Sparkles, text: 'Over 150 new topics, from volcanoes and castles to dog breeds and national anthems' },
      { icon: PawPrint, text: 'New animals, hats, scarves and backgrounds for your character' },
      { icon: Smartphone, text: 'Bigger maps on your phone, and no more scrolling to lock in' },
      { icon: Vibrate, text: 'Your phone buzzes when time is running out (Android only)' },
    ],
  },
  {
    id: '2026-12-22',
    date: '22.12.2026',
    title: 'Drag and drop',
    highlights: [
      { icon: GripVertical, text: 'Drag the cards into place in Ranking line and Timeline' },
      { icon: Grid3x3, text: 'Each country can only be used once in Grid' },
    ],
  },
];

const [latest, ...older] = RELEASES;

const SEEN_KEY = 'geobox-patch-notes';

function hasSeenLatest(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === latest.id;
  } catch {
    return true;
  }
}

function Highlights({ release }: { release: Release }) {
  return (
    <ul className="mt-3 flex flex-col gap-2.5">
      {release.highlights.map(({ icon: Icon, text }) => (
        <li key={text} className="flex gap-3 text-sm leading-snug text-white/80">
          <Icon className="h-5 w-5 shrink-0 text-teal" aria-hidden="true" />
          {translateUiText(text)}
        </li>
      ))}
    </ul>
  );
}

function GameCard({ game, index }: { game: NonNullable<Release['games']>[number]; index: number }) {
  const Icon = MODE_ICONS[game.id];
  const accent = MODE_ACCENTS[game.id];
  return (
    <motion.li
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ type: 'spring', bounce: 0.35, delay: 0.1 + index * 0.1 }}
      className="relative flex items-center gap-3 overflow-hidden rounded-2xl p-3"
      style={{ background: `color-mix(in srgb, ${accent} 20%, #1c2128)` }}
    >
      <Icon className="absolute -bottom-4 -right-3 h-20 w-20 opacity-10" style={{ color: accent }} aria-hidden="true" />
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-ink" style={{ background: accent }}>
        <Icon className="h-7 w-7" strokeWidth={2.3} aria-hidden="true" />
      </span>
      <div className="relative min-w-0">
        <div className="text-lg font-extrabold leading-tight" style={{ color: accent }}>{translateUiText(game.name)}</div>
        <p className="text-sm leading-snug text-white/80">{translateUiText(game.pitch)}</p>
      </div>
    </motion.li>
  );
}

export function PatchNotes() {
  const [open, setOpen] = useState(() => !hasSeenLatest());
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(SEEN_KEY, latest.id);
    } catch {
      // Without storage the notes simply open again next visit.
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return <>
    <button type="button" onClick={() => setOpen(true)} aria-label={translateUiText("What's new")} title={translateUiText("What's new")} className="fixed right-3 top-3 z-30 rounded-full bg-white/10 p-3 text-white/70 hover:text-white">
      <Newspaper className="h-5 w-5" aria-hidden="true" />
    </button>
    {open && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={close}>
        <div role="dialog" aria-modal="true" aria-labelledby="patch-notes-title" onClick={(event) => event.stopPropagation()} className="max-h-full w-full max-w-md overflow-y-auto rounded-3xl bg-ink p-5 text-left shadow-2xl ring-1 ring-white/15">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-teal">{translateUiText("What's new")} · {latest.date}</p>
              <h2 id="patch-notes-title" className="text-2xl sm:text-3xl font-extrabold leading-tight">{translateUiText(latest.title)}</h2>
            </div>
            <button type="button" autoFocus onClick={close} aria-label={translateUiText('Close')} className="-mr-2 -mt-1 rounded-full p-2 text-white/60 hover:text-white">
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
          {latest.games && <>
            <h3 className="mb-2 mt-4 font-extrabold text-amber">{translateUiText('New games')}</h3>
            <ul className="flex flex-col gap-2">
              {latest.games.map((game, i) => <GameCard key={game.id} game={game} index={i} />)}
            </ul>
          </>}
          <Highlights release={latest} />
          <Button onClick={close} className="mt-5 w-full py-3 text-lg">{translateUiText("Let's play")}</Button>
          {older.map((release) => (
            <section key={release.id} className="mt-5 border-t border-white/10 pt-4">
              <h3 className="font-extrabold">{translateUiText(release.title)} <span className="text-sm font-bold text-white/40">{release.date}</span></h3>
              <Highlights release={release} />
            </section>
          ))}
        </div>
      </div>
    )}
  </>;
}
