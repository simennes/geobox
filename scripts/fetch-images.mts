// Downloads photos and coats of arms from Wikimedia Commons into data/images, with credits, and looks up where the photographed places are.
// Only missing images are fetched. Run with: npx tsx scripts/fetch-images.mts [folder ...]
import { readFile, writeFile } from 'node:fs/promises';
import { COUNTRIES } from '../src/game/content/countries';
import { LANDMARKS, NORWEGIAN_LANDMARK_PHOTOS } from '../src/game/content/landmarks';
import { PEOPLE } from '../src/game/content/people';
import { ANIMAL_PHOTOS, DISHES, DOG_BREEDS, SITES } from '../src/game/content/sites';
import { downloadImages, fetchJson, IMAGES_DIR, listPagesByRequestedTitle, listWikipediaLeadImageFiles, type MediaCredit } from './commons.mts';

const COUNTRY_CODES = new Set(COUNTRIES.map((c) => c.code));
const CREDITS_FILE = new URL('credits.json', IMAGES_DIR);
const COORDINATES_FILE = new URL('../src/content/site-coordinates.json', import.meta.url);

const COAT_OF_ARMS_QUERY = `
SELECT ?iso (SAMPLE(?img) AS ?image) WHERE {
  ?c wdt:P297 ?iso ; wdt:P94 ?img .
} GROUP BY ?iso`;

const parseFilePath = (url: string) => decodeURIComponent(url.split('/Special:FilePath/')[1]).replace(/_/g, ' ');

async function listCoatOfArmsFiles(): Promise<Map<string, string>> {
  const data = await fetchJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(COAT_OF_ARMS_QUERY)}`);
  const files = new Map<string, string>();
  for (const row of data.results.bindings) {
    const iso = row.iso.value.toLowerCase();
    if (COUNTRY_CODES.has(iso)) files.set(iso, parseFilePath(row.image.value));
  }
  return files;
}

async function writeCoordinates(): Promise<void> {
  const sites = Object.values(SITES).flat();
  const coordinates: Record<string, [number, number]> = {};
  for (let i = 0; i < sites.length; i += 40) {
    const batch = sites.slice(i, i + 40);
    const titles = batch.map((site) => site.wikiTitle).join('|');
    const data = await fetchJson(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=coordinates&colimit=max&titles=${encodeURIComponent(titles)}`,
    );
    const pages = listPagesByRequestedTitle(data.query);
    for (const site of batch) {
      const point = pages.get(site.wikiTitle)?.coordinates?.[0];
      if (point) coordinates[site.id] = [Number(point.lat.toFixed(4)), Number(point.lon.toFixed(4))];
      else console.warn(`no coordinates for ${site.wikiTitle}`);
    }
  }
  await writeFile(COORDINATES_FILE, `${JSON.stringify(coordinates, null, 1)}\n`);
  console.log(`wrote coordinates for ${Object.keys(coordinates).length} places`);
}

const FOLDERS: Record<string, { width: number; listFiles: () => Promise<Map<string, string>> }> = {
  arms: { width: 200, listFiles: listCoatOfArmsFiles },
  landmarks: { width: 640, listFiles: () => listWikipediaLeadImageFiles([...LANDMARKS, ...NORWEGIAN_LANDMARK_PHOTOS]) },
  people: { width: 480, listFiles: () => listWikipediaLeadImageFiles(PEOPLE) },
  heritage: { width: 500, listFiles: () => listWikipediaLeadImageFiles(SITES.heritage) },
  castles: { width: 500, listFiles: () => listWikipediaLeadImageFiles(SITES.castles) },
  parks: { width: 500, listFiles: () => listWikipediaLeadImageFiles(SITES.parks) },
  dogs: { width: 500, listFiles: () => listWikipediaLeadImageFiles(DOG_BREEDS) },
  animals: { width: 500, listFiles: () => listWikipediaLeadImageFiles(ANIMAL_PHOTOS) },
  dishes: { width: 500, listFiles: () => listWikipediaLeadImageFiles(DISHES) },
};

const credits: Record<string, MediaCredit> = JSON.parse(await readFile(CREDITS_FILE, 'utf8'));
const requested = process.argv.slice(2);
for (const folder of requested.length > 0 ? requested : Object.keys(FOLDERS)) {
  await downloadImages(folder, FOLDERS[folder].width, await FOLDERS[folder].listFiles(), credits);
}
const sorted = Object.fromEntries(Object.entries(credits).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(CREDITS_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`wrote credits for ${Object.keys(sorted).length} images`);
await writeCoordinates();
