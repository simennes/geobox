import credits from '../../../data/images/credits.json';

type CreditEntry = { file: string; artist: string; license: string; source: string };
const CREDITS: Record<string, CreditEntry> = credits;

export interface ImageRef {
  url: string;
  credit: string;
}

const describeCredit = (c: CreditEntry) => `${c.artist.length > 60 ? `${c.artist.slice(0, 57)}...` : c.artist} · ${c.license} · Wikimedia Commons`;

/** Images live in data/images/<folder>/<id>.<ext> and are served under /images. */
export function findImage(folder: string, id: string): ImageRef | null {
  const path = Object.keys(CREDITS).find((p) => p.startsWith(`${folder}/${id}.`));
  return path ? { url: `/images/${path}`, credit: describeCredit(CREDITS[path]) } : null;
}
