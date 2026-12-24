import { Newspaper, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { translateUiText } from '../i18n';

/** Newest first. A new id makes the notes open by themselves again. New text needs Norwegian in build-translations. */
const RELEASES = [
  {
    id: '2026-12-23',
    date: '23.12.2026',
    notes: [
      'New game: Clue ladder. Guess the country, person or animal from clues that get easier and easier.',
      'New game: Where and when. Place the event on the map and guess the year.',
      'New game: Bid and prove. Bid on how many you can name, then prove it.',
      'New topics: castles, World Heritage, volcanoes, national parks, dishes, dog breeds, car brands and national anthems.',
      'Lots of new statistics, including Norwegian names, cabins, moose and cars.',
      'Impossible answers get an explanation, and you can try again until the time runs out.',
      'Your phone vibrates when you answer, place a pin or are about to run out of time. iPhones only vibrate when you tap a button.',
      'Timeline and Ranking line show more clearly which end is which.',
      'Less scrolling on the phone: bigger maps, and the buttons stay on the screen.',
    ],
  },
  {
    id: '2026-12-22',
    date: '22.12.2026',
    notes: [
      'Ranking line and Timeline: drag the card to where it belongs.',
      'When time runs out, your map pin or dragged card counts where you left it.',
      'Grid: each country can only be used once.',
      'Higher or lower and Neighbour chain are gone. Pointless is taking a break.',
    ],
  },
];

const SEEN_KEY = 'geobox-patch-notes';

function hasSeenLatest(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === RELEASES[0].id;
  } catch {
    return true;
  }
}

export function PatchNotes() {
  const [open, setOpen] = useState(() => !hasSeenLatest());
  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(SEEN_KEY, RELEASES[0].id);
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
        <div role="dialog" aria-modal="true" aria-labelledby="patch-notes-title" onClick={(event) => event.stopPropagation()} className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-ink p-5 text-left shadow-2xl ring-1 ring-white/15">
          <div className="flex items-center justify-between gap-3">
            <h2 id="patch-notes-title" className="text-2xl font-extrabold">{translateUiText("What's new")}</h2>
            <button type="button" autoFocus onClick={close} aria-label={translateUiText('Close')} className="rounded-full p-2 text-white/60 hover:text-white">
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
          {RELEASES.map((release) => (
            <section key={release.id} className="mt-3">
              <h3 className="text-sm font-bold text-teal">{release.date}</h3>
              <ul className="mt-2 flex list-disc flex-col gap-2 pl-5 text-white/80">
                {release.notes.map((note) => <li key={note}>{translateUiText(note)}</li>)}
              </ul>
            </section>
          ))}
        </div>
      </div>
    )}
  </>;
}
