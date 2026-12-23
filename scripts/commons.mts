// Helpers for downloading freely licensed files from Wikimedia Commons, with credits.
import { mkdir, writeFile } from 'node:fs/promises';

export const IMAGES_DIR = new URL('../data/images/', import.meta.url);
const USER_AGENT = 'geobox-content-builder/0.1 (party game, offline data build)';

export interface MediaCredit {
  file: string;
  artist: string;
  license: string;
  source: string;
}

export async function fetchWithRetry(url: string, headers: Record<string, string> = {}, attempt = 0): Promise<Response> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers } });
  if ((res.status !== 429 && res.status < 500) || attempt >= 5) return res;
  const waitSeconds = Number(res.headers.get('retry-after')) || 5 * 2 ** attempt;
  await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
  return fetchWithRetry(url, headers, attempt + 1);
}

export async function fetchJson(url: string): Promise<any> {
  const res = await fetchWithRetry(url, { Accept: 'application/json' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const stripHtml = (html: string) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

export function describeCredit(file: string, info: any): MediaCredit {
  const meta = info.extmetadata ?? {};
  return {
    file,
    artist: stripHtml(meta.Artist?.value ?? 'Unknown'),
    license: stripHtml(meta.LicenseShortName?.value ?? 'Unknown'),
    source: info.descriptionurl,
  };
}

/** Pages of a MediaWiki query by the title that was asked for, following normalisation and redirects. */
export function listPagesByRequestedTitle(query: any): Map<string, any> {
  const originalTitles = new Map<string, string>([...(query.normalized ?? []), ...(query.redirects ?? [])].map((r: any) => [r.to, r.from]));
  return new Map(
    Object.values<any>(query.pages).map((page) => {
      let title = page.title;
      while (originalTitles.has(title)) title = originalTitles.get(title)!;
      return [title, page];
    }),
  );
}

export async function listWikipediaLeadImageFiles(items: { id: string; wikiTitle: string }[]): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (let i = 0; i < items.length; i += 40) {
    const batch = items.slice(i, i + 40);
    const titles = batch.map((l) => l.wikiTitle).join('|');
    const data = await fetchJson(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=name&pilicense=free&titles=${encodeURIComponent(titles)}`,
    );
    const pages = listPagesByRequestedTitle(data.query);
    for (const item of batch) {
      const file = pages.get(item.wikiTitle)?.pageimage?.replace(/_/g, ' ');
      if (file) files.set(item.id, file);
      else console.warn(`no free image for ${item.wikiTitle}`);
    }
  }
  return files;
}

/** Downloads the images that have no credit yet; delete a credit to fetch its image again. */
export async function downloadImages(folder: string, width: number, files: Map<string, string>, credits: Record<string, MediaCredit>): Promise<void> {
  await mkdir(new URL(`${folder}/`, IMAGES_DIR), { recursive: true });
  const existing = Object.keys(credits);
  const entries = [...files].filter(([id]) => !existing.some((path) => path.startsWith(`${folder}/${id}.`)));
  for (let i = 0; i < entries.length; i += 40) {
    const batch = entries.slice(i, i + 40);
    const titles = batch.map(([, file]) => `File:${file}`).join('|');
    const data = await fetchJson(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=${width}&titles=${encodeURIComponent(titles)}`,
    );
    const pages = listPagesByRequestedTitle(data.query);
    for (const [id, file] of batch) {
      const info = pages.get(`File:${file}`)?.imageinfo?.[0];
      if (!info?.thumburl) {
        console.warn(`no image info for ${file}`);
        continue;
      }
      const ext = new URL(info.thumburl).pathname.split('.').pop()!.toLowerCase();
      const path = `${folder}/${id}.${ext}`;
      const res = await fetchWithRetry(info.thumburl);
      if (!res.ok) {
        console.warn(`${res.status} ${info.thumburl}`);
        continue;
      }
      await writeFile(new URL(path, IMAGES_DIR), Buffer.from(await res.arrayBuffer()));
      credits[path] = describeCredit(file, info);
      console.log(`saved ${path}`);
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
}
