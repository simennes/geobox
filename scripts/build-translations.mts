import { parse } from '@babel/parser';
import MagicString from 'magic-string';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COUNTRIES } from '../src/game/content/countries';
import { MODES } from '../src/game/modes';
import { createSeededRng } from '../src/game/util';
import { PEOPLE } from '../src/game/content/people';
import { cleanSongTitle, listArtists } from '../src/game/content/songs';
import { NORWEGIAN_NAMES } from '../src/game/content/norwegian';

const root = fileURLToPath(new URL('../', import.meta.url));
const catalogPath = path.join(root, 'src/shared/nb.json');
const catalog: Record<string, string> = JSON.parse(await readFile(catalogPath, 'utf8'));
const songs = JSON.parse(await readFile(path.join(root, 'src/content/songs.json'), 'utf8')) as { title: string; artist: string }[];
const properNames = new Set([
  ...PEOPLE.flatMap((person) => [person.name, ...person.altNames]),
  ...songs.flatMap((song) => [song.title, cleanSongTitle(song.title), song.artist, ...listArtists(song.artist), `${cleanSongTitle(song.title)} – ${song.artist}`]),
]);
const sources = new Set<string>();
const displayKeys = new Set(['name', 'title', 'label', 'prompt', 'question', 'description', 'lowLabel', 'highLabel', 'unit', 'explanation', 'text', 'answerLabel', 'detail', 'error']);
const contentDisplayKeys = new Set(['prompt', 'question', 'description', 'lowLabel', 'highLabel', 'unit', 'explanation', 'error']);
const displayArrays = new Set(['clues']);
const textAttributes = new Set(['placeholder', 'title', 'aria-label', 'alt']);
const renderedIdentifiers = new Set(['label', 'title', 'question', 'error', 'notice', 'sessionNotice', 'caption']);

function addSource(text: string): void {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (/[A-Za-z]/.test(normalized.replace(/\{\{value\d+\}\}/g, '')) && !normalized.startsWith('http') && !properNames.has(normalized)) sources.add(normalized);
}

function collectDisplayText(value: unknown, key = ''): void {
  if (typeof value === 'string') {
    if (contentDisplayKeys.has(key) || displayArrays.has(key)) addSource(value);
  } else if (Array.isArray(value)) {
    if (key !== 'names') for (const item of value) collectDisplayText(item, key);
  } else if (value && typeof value === 'object') {
    for (const [field, item] of Object.entries(value)) collectDisplayText(item, field);
  }
}

async function listSourceFiles(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  const groups = await Promise.all(entries.map((entry) => entry.isDirectory() ? listSourceFiles(path.join(folder, entry.name)) : Promise.resolve(/\.tsx?$/.test(entry.name) && !entry.name.endsWith('.test.ts') ? [path.join(folder, entry.name)] : [])));
  return groups.flat();
}

function cleanJsxText(text: string): string {
  return text.split(/\r?\n/).map((line, index, lines) => {
    let cleaned = line.replace(/\t/g, ' ');
    if (index > 0) cleaned = cleaned.trimStart();
    if (index < lines.length - 1) cleaned = cleaned.trimEnd();
    return cleaned;
  }).filter(Boolean).join(' ');
}

for (const filename of await listSourceFiles(path.join(root, 'src'))) {
  const original = await readFile(filename, 'utf8');
  const syntax = parse(original, { sourceType: 'module', plugins: ['typescript', 'jsx'] });
  const modified = new MagicString(original);
  let changed = false;
  const prepareUi = process.argv.includes('--prepare-ui') && filename.endsWith('.tsx');
  function collectLiteral(node: any): void {
    if (node?.type === 'StringLiteral') addSource(node.value);
    if (node?.type === 'TemplateLiteral') addSource(node.quasis.map((part: any, index: number) => part.value.cooked + (index < node.expressions.length ? `{{value${index}}}` : '')).join(''));
  }
  function wrapRendered(node: any): void {
    if (!node) return;
    if (node.type === 'StringLiteral' || node.type === 'TemplateLiteral' || (node.type === 'Identifier' && renderedIdentifiers.has(node.name))) {
      collectLiteral(node);
      if (prepareUi) {
        modified.prependLeft(node.start, 'translateUiText(');
        modified.appendRight(node.end, ')');
        changed = true;
      }
    } else if (node.type === 'ConditionalExpression') {
      wrapRendered(node.consequent);
      wrapRendered(node.alternate);
    } else if (node.type === 'LogicalExpression') wrapRendered(node.right);
  }
  function visit(node: any, parent?: any): void {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'JSXText' && /\S/.test(node.value)) {
      const text = cleanJsxText(node.value);
      addSource(text);
      if (prepareUi && /[A-Za-z]/.test(text)) {
        modified.overwrite(node.start, node.end, `{translateUiText(${JSON.stringify(text)})}`);
        changed = true;
      }
    }
    if (node.type === 'JSXExpressionContainer' && parent?.type !== 'JSXAttribute') wrapRendered(node.expression);
    if (node.type === 'JSXAttribute' && textAttributes.has(node.name?.name)) {
      if (node.value?.type === 'StringLiteral') {
        collectLiteral(node.value);
        if (prepareUi && node.value.value) {
          modified.overwrite(node.value.start, node.value.end, `{translateUiText(${JSON.stringify(node.value.value)})}`);
          changed = true;
        }
      } else if (node.value?.expression && node.value.expression.type !== 'CallExpression') {
        if (prepareUi) {
          modified.prependLeft(node.value.expression.start, 'translateUiText(');
          modified.appendRight(node.value.expression.end, ')');
          changed = true;
        }
      }
    }
    if (node.type === 'ObjectProperty' && displayKeys.has(node.key?.name ?? node.key?.value)) collectLiteral(node.value);
    if (node.type === 'NewExpression' && node.callee?.name === 'RuleError') collectLiteral(node.arguments[0]);
    if (node.type === 'AssignmentPattern' && node.left?.name === 'placeholder') collectLiteral(node.right);
    if (node.type === 'CallExpression' && node.callee?.name === 'translateUiText') collectLiteral(node.arguments[0]);
    if (node.type === 'CallExpression' && ['confirm', 'alert'].includes(node.callee?.property?.name)) {
      collectLiteral(node.arguments[0]);
      if (prepareUi && node.arguments[0]?.type === 'StringLiteral') {
        modified.prependLeft(node.arguments[0].start, 'translateUiText(');
        modified.appendRight(node.arguments[0].end, ')');
        changed = true;
      }
    }
    for (const [key, child] of Object.entries(node)) {
      if (['loc', 'start', 'end', 'comments', 'tokens'].includes(key)) continue;
      if (Array.isArray(child)) for (const item of child) visit(item, node);
      else if (child && typeof child === 'object') visit(child, node);
    }
  }
  visit(syntax);
  if (changed) {
    let importPath = path.relative(path.dirname(filename), path.join(root, 'src/client/i18n')).replaceAll(path.sep, '/');
    if (!importPath.startsWith('.')) importPath = './' + importPath;
    modified.prepend(`import { translateUiText } from '${importPath}';\n`);
    await writeFile(filename, modified.toString());
    console.log('Localized UI:', path.relative(root, filename));
  }
}

for (const entry of await readdir(path.join(root, 'src/game/content'))) {
  if (entry.endsWith('.ts')) collectDisplayText(await import(pathToFileURL(path.join(root, 'src/game/content', entry)).href));
}
for (const mode of MODES) {
  addSource(mode.name);
  addSource(mode.description);
  for (const topic of mode.topics) {
    addSource(topic.title);
    for (let seed = 1; seed <= (mode.id === 'letterChallenge' ? 50 : 1); seed++) {
      const round = mode.start(topic.id, { playerIds: ['translation-preview'], rng: createSeededRng(seed), now: 0, turnSeconds: 30 });
      collectDisplayText(mode.view(round));
    }
  }
}

Object.assign(catalog, {
  Geobox: 'Geobox', Fox: 'Rev',
  'Language / Språk': 'Språk', English: 'English', Norsk: 'Norsk',
  Settings: 'Innstillinger', 'Start game': 'Start spillet', Next: 'Neste', Go: 'Svar',
  Quick: 'Kort', Normal: 'Vanlig', Long: 'Lang', 'Your name': 'Navnet ditt', Name: 'Navn',
  'Pick your animal': 'Velg dyret ditt', 'Join as': 'Bli med som',
  'Players (': 'Spillere (', Players: 'Spillere', 'First to': 'Først til',
  'Geography, flags, facts and history. First to': 'Geografi, flagg, fakta og historie. Førstemann til',
  'points wins.': 'poeng vinner.', 'Points to win': 'Poeng for å vinne',
  'Seconds per turn': 'Sekunder per tur / spørsmål', 'Points by place': 'Poeng etter plassering',
  Categories: 'Kategorier', Geography: 'Geografi', History: 'Historie', Science: 'Vitenskap',
  Nature: 'Natur', Culture: 'Kultur', Music: 'Musikk', Sport: 'Sport', 'Food and drink': 'Mat og drikke',
  'Name it': 'Hva er det?', 'Ranking line': 'Rangering', Timeline: 'Tidslinje',
  'List race': 'Listerunde', 'Letter challenge': 'Bokstavlek', 'Neighbour chain': 'Naboland',
  'Closest guess': 'Nærmest vinner', 'Map pin': 'Kartnål', 'Find on map': 'Finn på kartet',
  Minefield: 'Minefelt', 'Higher or lower': 'Høyere eller lavere',
  'Locked in. Waiting for the others.': 'Svaret er låst. Venter på de andre.',
  'Correct!': 'Riktig!', Correct: 'Riktig', Wrong: 'Feil', 'No answer': 'Ikke svart',
  "Time's up": 'Tiden er ute',
  '"{{value0}}" is wrong': '"{{value0}}" er feil',
  'What is this song called?': 'Hva heter denne sangen?',
  'Who is playing?': 'Hvem er artisten?',
  'Type your answer': 'Skriv svaret ditt', 'Your turn': 'Din tur', Question: 'Spørsmål',
  'Join code:': 'Spillkode:', 'Host phone': 'Spillleder', 'Make host': 'Gjør til spillleder',
  Remove: 'Fjern', 'Scan the QR code to join.': 'Skann QR-koden for å bli med.',
  'Sound on': 'Lyd på', 'Sound off': 'Lyd av', Reconnecting: 'Kobler til igjen',
});
Object.assign(catalog, Object.fromEntries(Object.entries(NORWEGIAN_NAMES).map(([name, aliases]) => [name, aliases[0]])));
for (const country of COUNTRIES) if (country.nameNb) catalog[country.name] = country.nameNb;
Object.assign(catalog, { Netherlands: 'Nederland', 'DR Congo': 'Den demokratiske republikken Kongo', Palestine: 'Palestina', Nauru: 'Nauru' });

const missing = [...sources].filter((source) => !(source in catalog)).sort();
console.log(`Translation catalog: ${sources.size} source strings, ${missing.length} missing`);
if (process.argv.includes('--check')) {
  if (missing.length) throw new Error(`Missing translations: ${missing.slice(0, 20).join('; ')}`);
  process.exit(0);
}

while (missing.length) {
  const batch: string[] = [];
  while (missing.length && batch.join('\n').length + missing[0].length < 2800 && batch.length < 35) batch.push(missing.shift()!);
  if (!batch.length) batch.push(missing.shift()!);
  const url = new URL('https://translate.googleapis.com/translate_a/single');
  for (const [key, value] of Object.entries({ client: 'gtx', sl: 'en', tl: 'no', dt: 't', q: batch.join('\n') })) url.searchParams.set(key, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Translation service returned ${response.status}; completed translations are saved`);
  const data = await response.json() as [Array<[string, string]>];
  const translated = data[0].map((segment) => segment[0]).join('').split('\n');
  if (translated.length !== batch.length) throw new Error(`Translation line count mismatch: ${translated.length}/${batch.length}`);
  batch.forEach((source, index) => {
    const restored = translated[index].replace(/\{\{\s*(?:verdi|value)\s*(\d+)\s*\}\}/gi, '{{value$1}}');
    const expectedVariables = source.match(/\{\{value\d+\}\}/g) ?? [];
    if (expectedVariables.some((variable) => !restored.includes(variable))) throw new Error(`Translation changed a placeholder: ${source}`);
    catalog[source] = restored;
  });
  await writeFile(catalogPath, JSON.stringify(Object.fromEntries(Object.entries(catalog).sort(([first], [second]) => first.localeCompare(second))), null, 2) + '\n');
  console.log(`Saved ${batch.length} translations; ${missing.length} remaining`);
}
await writeFile(catalogPath, JSON.stringify(Object.fromEntries(Object.entries(catalog).sort(([first], [second]) => first.localeCompare(second))), null, 2) + '\n');