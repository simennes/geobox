/**
 * Puts the files the Node server serves from elsewhere into the Vite build, so Cloudflare
 * can serve them at the same paths. Run after `vite build`.
 */
import { cp, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}dist/client`;

await cp(`${root}node_modules/flag-icons/flags/4x3`, `${out}/flags`, { recursive: true });
await cp(`${root}data/images`, `${out}/images`, { recursive: true });
await cp(`${root}data/audio`, `${out}/audio`, { recursive: true });
for (const [source, target] of [['world-atlas', 'maps/world'], ['us-atlas', 'maps/usa']]) {
  for (const file of await readdir(`${root}node_modules/${source}`)) {
    if (file.endsWith('.json') && file !== 'package.json') await cp(`${root}node_modules/${source}/${file}`, `${out}/${target}/${file}`);
  }
}

// Same caching as the Node server; hashed build files never change.
await writeFile(
  `${out}/_headers`,
  `/*
  X-Content-Type-Options: nosniff
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/flags/*
  Cache-Control: public, max-age=604800, immutable
/maps/*
  Cache-Control: public, max-age=604800, immutable
/images/*
  Cache-Control: public, max-age=604800
/audio/*
  Cache-Control: public, max-age=604800
`,
);
console.log('Copied flags, maps, images and audio into dist/client');
