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
const savedCatalogKeys = new Set(Object.keys(catalog));
const songs = JSON.parse(await readFile(path.join(root, 'src/content/songs.json'), 'utf8')) as { title: string; artist: string }[];
const properNames = new Set([
  ...PEOPLE.flatMap((person) => [person.name, ...person.altNames]),
  ...songs.flatMap((song) => [song.title, cleanSongTitle(song.title), song.artist, ...listArtists(song.artist), `${cleanSongTitle(song.title)} – ${song.artist}`]),
]);
const sources = new Set<string>();
const displayKeys = new Set(['name', 'title', 'label', 'prompt', 'question', 'description', 'metricLabel', 'lowLabel', 'highLabel', 'unit', 'explanation', 'text', 'answerLabel', 'detail', 'error']);
const contentDisplayKeys = new Set(['prompt', 'question', 'description', 'lowLabel', 'highLabel', 'unit', 'explanation', 'error']);
const displayArrays = new Set(['clues', 'rows', 'columns']);
const textAttributes = new Set(['placeholder', 'title', 'aria-label', 'alt', 'question', 'label', 'caption']);
const renderedIdentifiers = new Set(['label', 'title', 'question', 'error', 'notice', 'sessionNotice', 'caption']);

function addSource(text: string, includeProperNames = false): void {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (/[A-Za-z]/.test(normalized.replace(/\{\{value\d+\}\}/g, '')) && !normalized.startsWith('http') && (includeProperNames || !properNames.has(normalized))) sources.add(normalized);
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
  function collectLiteral(node: any, includeProperNames = false): void {
    if (node?.type === 'StringLiteral') addSource(node.value, includeProperNames);
    if (node?.type === 'TemplateLiteral') addSource(node.quasis.map((part: any, index: number) => part.value.cooked + (index < node.expressions.length ? `{{value${index}}}` : '')).join(''), includeProperNames);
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
        collectLiteral(node.value, true);
        if (prepareUi && node.value.value) {
          modified.overwrite(node.value.start, node.value.end, `{translateUiText(${JSON.stringify(node.value.value)})}`);
          changed = true;
        }
      } else if (node.value?.expression && node.value.expression.type !== 'CallExpression') {
        collectLiteral(node.value.expression, true);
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
    if (node.type === 'CallExpression' && node.callee?.name === 'translateUiText') collectLiteral(node.arguments[0], true);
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
  addSource(mode.name, true);
  addSource(mode.description, true);
  for (const topic of mode.topics) {
    addSource(topic.title, true);
    for (let seed = 1; seed <= (['letterChallenge', 'grid'].includes(mode.id) ? 50 : 1); seed++) {
      const round = mode.start(topic.id, { playerIds: ['translation-preview'], rng: createSeededRng(seed), now: 0, turnSeconds: 30 });
      collectDisplayText(mode.view(round));
    }
  }
}

Object.assign(catalog, {
  Geobox: 'Geobox', Fox: 'Rev',
  'Language / Språk': 'Språk', English: 'English', Norsk: 'Norsk',
  Settings: 'Innstillinger', 'Start game': 'Start spillet', Next: 'Neste', Go: 'Svar',
  Play: 'Spill', Higher: 'Høyere', Replay: 'Spill av på nytt', You: 'Du',
  'Abandon game': 'Avbryt spillet',
  Quick: 'Kort', Normal: 'Vanlig', Long: 'Lang', 'Your name': 'Navnet ditt', Name: 'Navn',
  'Pick your animal': 'Velg dyret ditt', 'Join as': 'Bli med som',
  'Players (': 'Spillere (', Players: 'Spillere', 'First to': 'Først til',
  'Geography, flags, facts and history. First to': 'Geografi, flagg, fakta og historie. Førstemann til',
  'points wins.': 'poeng vinner.', 'Points to win': 'Poeng for å vinne',
  'Seconds per turn': 'Sekunder per tur / spørsmål', 'Points by place': 'Poeng etter plassering',
  Categories: 'Kategorier', Geography: 'Geografi', History: 'Historie', Science: 'Vitenskap',
  Nature: 'Natur', Culture: 'Kultur', Music: 'Musikk', Sport: 'Sport', 'Food and drink': 'Mat og drikke',
  'Name it': 'Hva er det?', 'Ranking line': 'Rangering', Timeline: 'Tidslinje',
  'US states by letter': 'Amerikanske stater etter bokstav',
  'Capitals by letter': 'Hovedsteder etter bokstav',
  'New board': 'Nytt brett', 'Sport and power': 'Sport og makt', Power: 'Makt', power: 'makt',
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
  World: 'Verden', Capitals: 'Hovedsteder', 'Whose capital?': 'Hvilket land har denne hovedstaden?',
  'Hard flags': 'Vanskelige flagg', 'Hard famous faces': 'Vanskelige kjente fjes',
  'Flags of Oceania': 'Oseanias flagg', 'Landmark cities': 'Byer med kjente landemerker',
  'US state capitals': 'Delstatshovedsteder i USA', 'Internet domains': 'Internett-domener',
  'Artists and entertainers': 'Kunstnere og underholdere', Explorers: 'Oppdagelsesreisende',
  'Country area': 'Landareal', 'Median age': 'Medianalder', 'Lake areas': 'Innsjøers areal',
  'Island areas': 'Øyers areal', 'City populations': 'Folketall i byer',
  'Norwegian municipality populations': 'Folketall i norske kommuner',
  'US states by population': 'Amerikanske delstater etter folketall',
  'Building heights': 'Bygningshøyder', 'Waterfall heights': 'Fossers høyde',
  'Desert areas': 'Ørkeners areal', 'Animal weights': 'Dyrenes vekt',
  'Planet and moon diameters': 'Planeters og måners diameter',
  'Ocean and sea areas': 'Havområders areal', 'Stadium capacities': 'Stadionkapasitet',
  'Scientific discoveries': 'Vitenskapelige oppdagelser', 'Norwegian history': 'Norsk historie',
  'Independence years': 'Årstall for selvstendighet', 'Bands formed': 'Når ble bandet dannet?',
  'Scientists and thinkers born': 'Forskere og tenkeres fødselsår',
  'Elements discovered': 'Oppdagelsen av grunnstoffer',
  'Pick until wrong': 'Velg til du svarer feil', 'French-speaking countries': 'Fransktalende land',
  'Countries that drive on the left': 'Land med venstrekjøring',
  'US states': 'Amerikanske delstater', 'Norwegian counties': 'Norske fylker',
  'European capitals': 'Europeiske hovedsteder', 'African capitals': 'Afrikanske hovedsteder',
  'Asian capitals': 'Asiatiske hovedsteder', 'South American capitals': 'Søramerikanske hovedsteder',
  'Five-letter countries': 'Land med fem bokstaver', 'Double letters': 'Dobbeltbokstaver',
  'Capital with the same initial': 'Hovedstad med samme forbokstav som landet',
  General: 'Blandet', 'Clubs and alliances': 'Organisasjoner og allianser', 'By the numbers': 'Land i tall',
  'Land and borders': 'Landområder og grenser', 'US cities': 'Amerikanske byer',
  'Norwegian towns': 'Norske byer', 'Norwegian islands': 'Norske øyer',
  Populations: 'Folketall', 'Extremes and areas': 'Ytterpunkter og arealer',
  'Prices and deals': 'Priser og handler',
  'What year? Bands formed': 'Hvilket år ble bandet dannet?',
  'What year? Football clubs founded': 'Hvilket år ble fotballklubben stiftet?',
  'Take turns placing items on a shared line. A wrong spot knocks you out.': 'Plasser elementer på riktig sted i en felles rangering etter tur. Feil plassering slår deg ut.',
  'Take turns placing events on a shared timeline. A wrong spot knocks you out.': 'Plasser hendelser på riktig sted i en felles tidslinje etter tur. Feil plassering slår deg ut.',
  'Take turns picking right answers from the grid. A wrong pick knocks you out.': 'Velg riktige svar fra rutenettet etter tur. Ett feil valg slår deg ut.',
  'Everyone answers five shared questions. Each correct answer earns one point.': 'Alle svarer på de samme fem spørsmålene. Hvert riktige svar gir ett poeng.',
  'Is the next one higher or lower? A wrong guess knocks you out.': 'Er neste verdi høyere eller lavere? Feil svar slår deg ut.',
  'Everyone guesses a number at once. Closest wins.': 'Alle gjetter et tall samtidig. Den som kommer nærmest, vinner.',
  'Name a country that borders the last one. A wrong or repeated answer knocks you out.': 'Nevn et land som grenser til det forrige. Feil eller gjentatt svar slår deg ut.',
  'Take turns naming answers that fit. A miss or repeat knocks you out.': 'Nevn svar som passer etter tur. Feil eller gjentatt svar slår deg ut.',
  'Take turns naming answers that match the letter rule. A miss or repeat knocks you out.': 'Nevn svar som følger bokstavregelen etter tur. Feil eller gjentatt svar slår deg ut.',
  'Claim a square with a country that fits both its row and column. A miss knocks you out.': 'Fyll en rute med et land som passer både raden og kolonnen. Feil svar slår deg ut.',
  'Everyone drops a pin at once. Closest pin wins.': 'Alle plasserer en kartnål samtidig. Den nærmeste vinner.',
  'Take turns tapping the place on the map. A wrong tap knocks you out.': 'Finn stedet på kartet etter tur. Feil trykk slår deg ut.',
  'Take turns tapping countries that fit. Tap a mine and you are out.': 'Trykk på land som passer etter tur. Treffer du en mine, er du ute.',
  'In NATO': 'Medlem av NATO', 'In the EU': 'Medlem av EU', 'In the Commonwealth': 'Medlem av Samveldet',
  'In the Schengen Area': 'Med i Schengen-området', 'Uses the euro': 'Bruker euro',
  'In OPEC': 'Medlem av OPEC', 'In the G20': 'Medlem av G20',
  'Has nuclear weapons': 'Har atomvåpen', 'Drives on the left': 'Har venstrekjøring',
  'English is official': 'Engelsk er offisielt språk', 'French is official': 'Fransk er offisielt språk',
  'Spanish is official': 'Spansk er offisielt språk', 'Arabic is official': 'Arabisk er offisielt språk',
  'Portuguese is official': 'Portugisisk er offisielt språk',
  Landlocked: 'Uten kystlinje', 'Has a coastline': 'Har kystlinje', 'No land borders': 'Ingen landegrenser',
  '5+ neighbours': 'Minst fem naboland', Monarchy: 'Monarki',
  'Area over 1 million km²': 'Areal over 1 million km²', 'Area under 30 000 km²': 'Areal under 30 000 km²',
  'Population over 50 million': 'Over 50 millioner innbyggere', 'Population under 5 million': 'Under 5 millioner innbyggere',
  'GDP per person over $30 000': 'BNP per innbygger over 30 000 dollar',
  'GDP per person under $3 000': 'BNP per innbygger under 3 000 dollar',
  'Starts with {{value0}}': 'Begynner med {{value0}}',
  'Name ends in "-ia"': 'Navnet slutter på «-ia»',
  'Name has 6 letters or fewer': 'Navnet har høyst seks bokstaver',
  'Name has two or more words': 'Navnet består av minst to ord',
  'Life expectancy over 80': 'Forventet levealder over 80 år', 'Life expectancy under 65': 'Forventet levealder under 65 år',
  'Median age over 40': 'Medianalder over 40 år', 'Men average over 178 cm': 'Menns gjennomsnittshøyde over 178 cm',
  'Over half covered by forest': 'Over halvparten dekket av skog', 'Over 200 people per km²': 'Over 200 innbyggere per km²',
  'Has hosted the World Cup': 'Har arrangert fotball-VM', 'Has won Eurovision': 'Har vunnet Eurovision',
  'Has hosted the Summer Olympics': 'Har arrangert sommer-OL',
  Caribbean: 'Karibia', 'Central America': 'Mellom-Amerika',
  'North America': 'Nord-Amerika', 'South America': 'Sør-Amerika',
  'New game': 'Nytt spill', 'Round results': 'Runderesultater', 'End round': 'Avslutt runden',
  'correct answers': 'riktige svar', 'correct placements': 'riktige plasseringer',
  'correct picks': 'riktige valg', 'correct guesses': 'riktige gjetninger', points: 'poeng',
  'correct pairs': 'riktige par',
  'Closest guess wins': 'Nærmest vinner',
  'Where and when?': 'Hvor og når?', 'The more obscure, the better': 'Jo mindre kjent, jo bedre',
  'Fill the grid · {{value0}} {{value1}} each': 'Fyll rutenettet · {{value0}} turer hver',
  'Fill the grid · {{value0}} turns each': 'Fyll rutenettet · {{value0}} turer hver',
  'Fill the grid · 1 turn each': 'Fyll rutenettet · 1 tur hver',
  'links added': 'land i kjeden', 'squares claimed': 'ruter fylt',
  'places found': 'steder funnet', 'safe taps': 'trygge trykk',
  '1st': '1.', '2nd': '2.', '3rd': '3.', '{{value0}}th': '{{value0}}.',
});
const musicLabels: Record<string, string> = {
  '1950s and 60s': '1950- og 1960-tallet', '1970s': '1970-tallet', '1980s': '1980-tallet',
  '1990s': '1990-tallet', '2000s': '2000-tallet', '2010s': '2010-tallet', '2020s': '2020-tallet',
  'all decades': 'alle tiår', pop: 'pop', rock: 'rock', 'dance and electronic': 'dance og elektronisk musikk',
  'hip hop': 'hiphop', 'soul and R&B': 'soul og R&B', 'Norwegian artists': 'norske artister',
  'Swedish artists': 'svenske artister', 'British artists': 'britiske artister', 'American artists': 'amerikanske artister',
};
for (const [source, translated] of Object.entries(musicLabels)) {
  catalog[`Name the artist: ${source}`] = `Hvem er artisten? ${translated}`;
  catalog[`Name the song: ${source}`] = `Hva heter sangen? ${translated}`;
  catalog[`Song years: ${source}`] = `Sangens utgivelsesår: ${translated}`;
}
for (const letter of ['A', 'B', 'C', 'G', 'M', 'N', 'S', 'T']) catalog[`Starts with ${letter}`] = `Begynner med ${letter}`;
Object.assign(catalog, Object.fromEntries(Object.entries(NORWEGIAN_NAMES).map(([name, aliases]) => [name, aliases[0]])));
for (const country of COUNTRIES) if (country.nameNb) catalog[country.name] = country.nameNb;
Object.assign(catalog, { Netherlands: 'Nederland', 'DR Congo': 'Den demokratiske republikken Kongo', Palestine: 'Palestina', Nauru: 'Nauru' });

const checking = process.argv.includes('--check');
const missing = [...sources].filter((source) => checking ? !savedCatalogKeys.has(source) : !(source in catalog)).sort();
console.log(`Translation catalog: ${sources.size} source strings, ${missing.length} missing`);
if (checking) {
  if (missing.length) throw new Error(`Missing saved translations:\n${missing.join('\n')}`);
  process.exit(0);
}

await writeFile(catalogPath, JSON.stringify(Object.fromEntries(Object.entries(catalog).sort(([first], [second]) => first.localeCompare(second))), null, 2) + '\n');
if (missing.length && !process.argv.includes('--machine-translate')) {
  throw new Error(`Reviewed translations saved. Add translations for these strings before publishing:\n${missing.join('\n')}`);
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