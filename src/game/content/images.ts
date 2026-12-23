import audioCredits from '../../../data/audio/credits.json';
import credits from '../../../data/images/credits.json';

type CreditEntry = { file: string; artist: string; license: string; source: string };
const CREDITS: Record<string, CreditEntry> = credits;
const AUDIO_CREDITS: Record<string, CreditEntry> = audioCredits;

export interface MediaRef {
  url: string;
  credit: string;
}
export type ImageRef = MediaRef;

const describeCredit = (c: CreditEntry) => `${c.artist.length > 60 ? `${c.artist.slice(0, 57)}...` : c.artist} · ${c.license} · Wikimedia Commons`;

/** Images live in data/images/<folder>/<id>.<ext> and are served under /images. */
export function findImage(folder: string, id: string): MediaRef | null {
  const path = Object.keys(CREDITS).find((p) => p.startsWith(`${folder}/${id}.`));
  return path ? { url: `/images/${path}`, credit: describeCredit(CREDITS[path]) } : null;
}

/** Anthem clips live in data/audio/anthems/<country code>.mp3 and are served under /audio. */
export function findAnthem(countryCode: string): MediaRef | null {
  const path = `anthems/${countryCode}.mp3`;
  return AUDIO_CREDITS[path] ? { url: `/audio/${path}`, credit: describeCredit(AUDIO_CREDITS[path]) } : null;
}
