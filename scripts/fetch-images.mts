// Downloads coat of arms, landmark and portrait images from Wikimedia Commons into data/images, with credits.
// Run with: npx tsx scripts/fetch-images.mts
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { COUNTRIES } from '../src/game/content/countries';
import { LANDMARKS, NORWEGIAN_LANDMARK_PHOTOS } from '../src/game/content/landmarks';
import { PEOPLE } from '../src/game/content/people';

const IMAGES_DIR = new URL('../data/images/', import.meta.url);
const USER_AGENT = 'geobox-content-builder/0.1 (party game, offline data build)';
const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));

const COAT_OF_ARMS_QUERY = `
SELECT ?iso (SAMPLE(?img) AS ?image) WHERE {
  ?c wdt:P297 ?iso ; wdt:P94 ?img .
} GROUP BY ?iso`;

export interface ImageCredit {
  file: string;
  artist: string;
  license: string;
  source: string;
}

async function fetchWithRetry(url: string, headers: Record<string, string>, attempt = 0): Promise<Response> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers } });
  if (res.status !== 429 || attempt >= 5) return res;
  await new Promise((resolve) => setTimeout(resolve, 5000 * 2 ** attempt));
  return fetchWithRetry(url, headers, attempt + 1);
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetchWithRetry(url, { Accept: 'application/json' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

const stripHtml = (html: string) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

async function listCoatOfArmsFiles(): Promise<Map<string, string>> {
  const data = await fetchJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(COAT_OF_ARMS_QUERY)}`);
  const files = new Map<string, string>();
  for (const row of data.results.bindings) {
    const file = decodeURIComponent(row.image.value.split('/Special:FilePath/')[1]).replace(/_/g, ' ');
    const iso = row.iso.value.toLowerCase();
    if (COUNTRY_CODES.has(iso)) files.set(iso, file);
  }
  return files;
}

async function listWikipediaLeadImageFiles(items: { id: string; wikiTitle: string }[]): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (let i = 0; i < items.length; i += 40) {
    const batch = items.slice(i, i + 40);
    const titles = batch.map((l) => l.wikiTitle).join('|');
    const data = await fetchJson(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=name&pilicense=free&titles=${encodeURIComponent(titles)}`,
    );
    const redirects = new Map<string, string>([...(data.query.normalized ?? []), ...(data.query.redirects ?? [])].map((r: any) => [r.to, r.from]));
    const imageByTitle = new Map<string, string>();
    for (const page of Object.values<any>(data.query.pages)) {
      let title = page.title;
      while (redirects.has(title)) title = redirects.get(title)!;
      if (page.pageimage) imageByTitle.set(title, page.pageimage.replace(/_/g, ' '));
    }
    for (const landmark of batch) {
      const file = imageByTitle.get(landmark.wikiTitle);
      if (file) files.set(landmark.id, file);
      else console.warn(`no free image for ${landmark.wikiTitle}`);
    }
  }
  return files;
}

async function downloadImages(folder: string, width: number, files: Map<string, string>, credits: Record<string, ImageCredit>): Promise<void> {
  await rm(new URL(`${folder}/`, IMAGES_DIR), { recursive: true, force: true });
  await mkdir(new URL(`${folder}/`, IMAGES_DIR), { recursive: true });
  const entries = [...files];
  for (let i = 0; i < entries.length; i += 40) {
    const batch = entries.slice(i, i + 40);
    const titles = batch.map(([, file]) => `File:${file}`).join('|');
    const data = await fetchJson(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=${width}&titles=${encodeURIComponent(titles)}`,
    );
    const infoByTitle = new Map<string, any>();
    const originalTitles = new Map<string, string>([...(data.query.normalized ?? []), ...(data.query.redirects ?? [])].map((n: any) => [n.to, n.from]));
    for (const page of Object.values<any>(data.query.pages)) {
      let title = page.title;
      while (originalTitles.has(title)) title = originalTitles.get(title)!;
      infoByTitle.set(title, page.imageinfo?.[0]);
    }
    for (const [id, file] of batch) {
      const info = infoByTitle.get(`File:${file}`);
      if (!info?.thumburl) {
        console.warn(`no image info for ${file}`);
        continue;
      }
      const meta = info.extmetadata ?? {};
      const ext = new URL(info.thumburl).pathname.split('.').pop()!.toLowerCase();
      const path = `${folder}/${id}.${ext}`;
      const res = await fetchWithRetry(info.thumburl, {});
      if (!res.ok) {
        console.warn(`${res.status} ${info.thumburl}`);
        continue;
      }
      await writeFile(new URL(path, IMAGES_DIR), Buffer.from(await res.arrayBuffer()));
      credits[path] = {
        file,
        artist: stripHtml(meta.Artist?.value ?? 'Unknown'),
        license: stripHtml(meta.LicenseShortName?.value ?? 'Unknown'),
        source: info.descriptionurl,
      };
      console.log(`saved ${path}`);
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
}

const credits: Record<string, ImageCredit> = {};
await downloadImages('arms', 200, await listCoatOfArmsFiles(), credits);
await downloadImages('landmarks', 640, await listWikipediaLeadImageFiles([...LANDMARKS, ...NORWEGIAN_LANDMARK_PHOTOS]), credits);
await downloadImages('people', 480, await listWikipediaLeadImageFiles(PEOPLE), credits);
const sorted = Object.fromEntries(Object.entries(credits).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(new URL('credits.json', IMAGES_DIR), JSON.stringify(sorted, null, 2) + '\n');
console.log(`wrote credits for ${Object.keys(sorted).length} images`);
