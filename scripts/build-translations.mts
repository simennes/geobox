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
import { MEASURE_LISTS, TIMELINE_LISTS } from '../src/game/content/lists';
import { MODE_INTRO_TIPS } from '../src/shared/modeIntro';
import { listStatClues, PRODUCT_NAMES } from '../src/game/content/mysteries';
import { ANIMAL_FACTS, FAMOUS_COUNTRY_FACTS, OTHER_COUNTRY_FACTS, PEOPLE_FACTS } from '../src/game/content/mysteryFacts';
import { WHERE_WHEN_TOPICS } from '../src/game/content/whereWhen';
import { CLUE_TRANSLATIONS } from './clueTranslations.mts';
import { NEW_TOPIC_TRANSLATIONS } from './newTopicTranslations.mts';
import { ANIMAL_FACTS_NB, COUNTRY_FACTS_NB, PEOPLE_FACTS_NB } from './mysteryTranslations.mts';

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

/** Generated clues and questions differ only in a number or a name, so one translated template covers them all. */
const GENERATED_TEMPLATES: Record<string, string> = {
  '"{{value0}}" was not recognised. Check the spelling': '"{{value0}}" ble ikke gjenkjent. Sjekk stavemåten',
  '{{value0}} was already named': '{{value0}} er allerede nevnt',
  '{{value0}} is not on the list': '{{value0}} er ikke på listen',
  '{{value0}} is not in North and Central America': '{{value0}} ligger ikke i Nord- eller Mellom-Amerika',
  '{{value0}} is not in the EU': '{{value0}} er ikke med i EU',
  '{{value0}} is not in NATO': '{{value0}} er ikke med i NATO',
  '{{value0}} is not in Schengen': '{{value0}} er ikke med i Schengen',
  '{{value0}} is not in the Commonwealth': '{{value0}} er ikke med i Samveldet',
  '{{value0}} is not a monarchy': '{{value0}} er ikke et monarki',
  '{{value0}} does not use the euro': '{{value0}} bruker ikke euro',
  '{{value0}} has a coastline': '{{value0}} har kyst',
  '{{value0}} does not have French as an official language': '{{value0}} har ikke fransk som offisielt språk',
  '{{value0}} does not have Spanish as an official language': '{{value0}} har ikke spansk som offisielt språk',
  '{{value0}} does not have Arabic as an official language': '{{value0}} har ikke arabisk som offisielt språk',
  '{{value0}} does not start with {{value1}}': '{{value0}} begynner ikke på {{value1}}',
  '{{value0}} does not start with the same letter as its country': '{{value0}} begynner ikke på samme bokstav som landet',
  '{{value0}} does not start and end with the same letter': '{{value0}} begynner og slutter ikke på samme bokstav',
  '{{value0}} does not end in -ia': '{{value0}} slutter ikke på -ia',
  '{{value0}} does not end in -stan or -land': '{{value0}} slutter ikke på -stan eller -land',
  '{{value0}} has {{value1}} letters, not {{value2}}': '{{value0}} har {{value1}} bokstaver, ikke {{value2}}',
  '{{value0}} has no double letter': '{{value0}} har ingen dobbel bokstav',
  '{{value0}} has no Z, X or Q': '{{value0}} har verken Z, X eller Q',
  '{{value0}} is only one word': '{{value0}} er bare ett ord',
  '{{value0}} is not in Europe': '{{value0}} ligger ikke i Europa',
  '{{value0}} is not in Africa': '{{value0}} ligger ikke i Afrika',
  '{{value0}} is not in Asia': '{{value0}} ligger ikke i Asia',
  '{{value0}} is not in South America': '{{value0}} ligger ikke i Sør-Amerika',
  '{{value0}} is not in Oceania': '{{value0}} ligger ikke i Oseania',
  'About {{value0}}% of new cars here are electric': 'Rundt {{value0}} % av nye biler her er elbiler',
  'About {{value0}}% of its electricity is nuclear': 'Rundt {{value0}} % av strømmen her er kjernekraft',
  'Forest covers about {{value0}}% of it': 'Skog dekker rundt {{value0}} % av landet',
  'People here live to about {{value0}} on average': 'Folk her blir i snitt rundt {{value0}} år',
  'Half the people here are younger than {{value0}}': 'Halvparten av folket her er yngre enn {{value0}} år',
  'Half the people here are older than {{value0}}': 'Halvparten av folket her er eldre enn {{value0}} år',
  'Its lowest point is {{value0}} metres below sea level': 'Det laveste punktet ligger {{value0}} meter under havet',
  'It has {{value0}} official languages': 'Landet har {{value0}} offisielle språk',
  'It is about {{value0}} times the size of Norway': 'Landet er omtrent {{value0}} ganger så stort som Norge',
  'Norway is about {{value0}} times its size': 'Norge er omtrent {{value0}} ganger så stort som landet',
  'Its highest point is {{value0}} metres above sea level': 'Det høyeste punktet ligger {{value0}} meter over havet',
  'About {{value0}} million people live here': 'Det bor rundt {{value0}} millioner mennesker her',
  'It borders {{value0}} countries, and it lies in the Northern Hemisphere': 'Landet grenser til {{value0}} land og ligger på den nordlige halvkule',
  'It borders {{value0}} countries, and it lies in the Southern Hemisphere': 'Landet grenser til {{value0}} land og ligger på den sørlige halvkule',
  'It borders {{value0}} countries, and the Equator runs through it': 'Landet grenser til {{value0}} land, og ekvator går gjennom det',
  'One of its neighbours is {{value0}}': 'Et av nabolandene er {{value0}}',
  'Its capital starts with {{value0}}': 'Navnet på hovedstaden begynner på {{value0}}',
  'This country is in {{value0}} and looks like this on the map': 'Landet ligger i {{value0}} og ser slik ut på kartet',
  'This country is in {{value0}}': 'Landet ligger i {{value0}}',
  'Born in {{value0}}': 'Født i {{value0}}',
  'Lived from {{value0}} to {{value1}} BC': 'Levde fra {{value0}} til {{value1}} f.Kr.',
  'Lived from {{value0}} to {{value1}}': 'Levde fra {{value0}} til {{value1}}',
  'Initials: {{value0}}': 'Initialer: {{value0}}',
  'It can weigh {{value0}}, reach {{value1}} km/h and live for about {{value2}} years': 'Den kan veie {{value0}}, nå {{value1}} km/t og leve i rundt {{value2}} år',
  'It can weigh {{value0}} and live for about {{value1}} years': 'Den kan veie {{value0}} og leve i rundt {{value1}} år',
  '{{value0}} found here: {{value1}}': '{{value0}} som finnes her: {{value1}}',
  '{{value0}}: what does a Big Mac cost, in Norwegian kroner?': '{{value0}}: Hva koster en Big Mac, i norske kroner?',
  '{{value0}}: how many years do people live on average?': '{{value0}}: Hvor mange år lever folk i snitt?',
  '{{value0}}: half the people are younger than what age?': '{{value0}}: Halvparten av folket er yngre enn hvilken alder?',
  '{{value0}}: how many hours does a worker work in a year?': '{{value0}}: Hvor mange timer jobber en arbeidstaker i året?',
  '{{value0}}: what percentage of the members of parliament are women?': '{{value0}}: Hvor mange prosent av de folkevalgte i parlamentet er kvinner?',
  '{{value0}}: how tall is the average man, in centimetres?': '{{value0}}: Hvor høy er en gjennomsnittlig mann, i centimeter?',
  '{{value0}}: how many kilos of meat are there per person in a year?': '{{value0}}: Hvor mange kilo kjøtt går det per person i året?',
  '{{value0}}: how many kilos of fish and seafood are there per person in a year?': '{{value0}}: Hvor mange kilo fisk og sjømat går det per person i året?',
  '{{value0}}: how many kilos of milk are there per person in a year?': '{{value0}}: Hvor mange kilo melk går det per person i året?',
  '{{value0}}: what percentage of new cars are electric?': '{{value0}}: Hvor mange prosent av nye biler er elbiler?',
  '{{value0}}: what percentage of the electricity is nuclear?': '{{value0}}: Hvor mange prosent av strømmen er kjernekraft?',
  '{{value0}}: what percentage of the electricity is renewable?': '{{value0}}: Hvor mange prosent av strømmen er fornybar?',
  '{{value0}}: what percentage of the land is forest?': '{{value0}}: Hvor mange prosent av landet er skog?',
  '{{value0}}: how many metres above sea level is the highest point?': '{{value0}}: Hvor mange meter over havet er det høyeste punktet?',
  '{{value0}}: how many cabins are there in the municipality?': '{{value0}}: Hvor mange hytter er det i kommunen?',
  '{{value0}}: how many moose were shot in the 2025 hunt?': '{{value0}}: Hvor mange elger ble skutt under jakta i 2025?',
  'How many {{value0}} cars are registered in Norway?': 'Hvor mange biler av merket {{value0}} er registrert i Norge?',
  'How many people in Norway have the surname {{value0}}?': 'Hvor mange i Norge har etternavnet {{value0}}?',
  'How many women in Norway have the first name {{value0}}?': 'Hvor mange kvinner i Norge har fornavnet {{value0}}?',
  'How many men in Norway have the first name {{value0}}?': 'Hvor mange menn i Norge har fornavnet {{value0}}?',
  'How many girls born in Norway in 2025 were named {{value0}}?': 'Hvor mange jenter født i Norge i 2025 fikk navnet {{value0}}?',
  'How many boys born in Norway in 2025 were named {{value0}}?': 'Hvor mange gutter født i Norge i 2025 fikk navnet {{value0}}?',
};
const generatedPatterns = Object.keys(GENERATED_TEMPLATES).map((template) => new RegExp(`^${template.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\{value\d+\}\}/g, '.+')}$`));

const isGenerated = (text: string) => generatedPatterns.some((pattern) => pattern.test(text));

/** Pairs each English fact with the Norwegian one in the same place; `skip` is the number of columns before the facts. */
function pairFacts(english: string, norwegian: string, skip: number, norwegianSkip: number): [string, string][] {
  const split = (lines: string) => lines.trim().split('\n').map((line) => line.split('|').map((part) => part.trim()));
  const [englishLines, norwegianLines] = [split(english), split(norwegian)];
  if (englishLines.length !== norwegianLines.length) throw new Error(`Fact line counts differ: ${englishLines.length}/${norwegianLines.length}`);
  return englishLines.flatMap((line, i) => {
    const [facts, translated] = [line.slice(skip), norwegianLines[i].slice(norwegianSkip)];
    if (facts.length !== translated.length || (norwegianSkip && line[0] !== norwegianLines[i][0])) throw new Error(`Facts do not match: ${line[0]}`);
    return facts.map((fact, j): [string, string] => [fact, translated[j]]);
  });
}

function addSource(text: string, includeProperNames = false): void {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (isGenerated(normalized)) return;
  if (/[A-Za-z]/.test(normalized.replace(/\{\{value\d+\}\}/g, '')) && !normalized.startsWith('http') && (includeProperNames || !properNames.has(normalized))) sources.add(normalized);
}

function collectDisplayText(value: unknown, key = ''): void {
  if (typeof value === 'string') {
    if (contentDisplayKeys.has(key) || displayArrays.has(key)) addSource(value);
  } else if (Array.isArray(value)) {
    if (key !== 'names') for (const item of value) {
      if (key === 'clues' && typeof item?.text === 'string') addSource(item.text);
      else collectDisplayText(item, key);
    }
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
    if (node?.type === 'LogicalExpression' && node.operator === '??') {
      collectLiteral(node.left, includeProperNames);
      collectLiteral(node.right, includeProperNames);
    }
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
// Ranking and timeline items are shown as labels; lists of film, book, song and game titles keep their original names.
const TITLE_LISTS = new Set(['films', 'books', 'videoGames', 'paintings', 'albums', 'songs', 'eurovision']);
for (const list of [...MEASURE_LISTS, ...TIMELINE_LISTS]) {
  if (!TITLE_LISTS.has(list.id)) for (const item of list.items) addSource(item.label);
}
for (const tip of Object.values(MODE_INTRO_TIPS)) addSource(tip);
for (const topic of WHERE_WHEN_TOPICS) for (const event of topic.events) addSource(event.label);
for (const country of COUNTRIES) for (const clue of listStatClues(country)) addSource(clue);
const mysteryFacts = [
  ...pairFacts(FAMOUS_COUNTRY_FACTS + OTHER_COUNTRY_FACTS.trimStart(), COUNTRY_FACTS_NB, 1, 1),
  ...pairFacts(PEOPLE_FACTS, PEOPLE_FACTS_NB, 3, 0),
  ...pairFacts(ANIMAL_FACTS, ANIMAL_FACTS_NB, 6, 0),
];
for (const mode of MODES) {
  addSource(mode.name, true);
  addSource(mode.description, true);
  for (const topic of mode.topics) {
    addSource(topic.title, true);
    for (let seed = 1; seed <= (['letterChallenge', 'grid'].includes(mode.id) ? 50 : 1); seed++) {
      const round = mode.start(topic.id, { playerIds: ['translation-preview'], rng: createSeededRng(seed), now: 0, turnSeconds: 30 });
      const view = mode.view(round);
      collectDisplayText(view.kind === 'mapPin' && view.question === `Where is ${view.prompt}?`
        ? { ...view, question: 'Where is {{value0}}?' }
        : view);
    }
  }
}

Object.assign(catalog, {
  'Round': 'Runde',
  'How to play': 'Slik spiller du',
  'Show round tutorials': 'Vis rundeveiledninger',
  '2× tokens': '2×-sjetonger',
  'Each player can double their points in one round per game.': 'Hver spiller kan doble poengene sine i én runde per spill.',
  '2x is switched off': '2× er slått av',
  'There are still tiles to choose from': 'Det er fortsatt brikker å velge mellom',
  'It is not your turn to pick': 'Det er ikke din tur til å velge',
  'Start round': 'Start runden',
  'Turn off tutorials': 'Slå av veiledninger',
  'Skip this and all future tutorials': 'Hopp over denne og alle senere veiledninger',
  'The host starts the round when everyone is ready.': 'Verten starter runden når alle er klare.',
  'Example layout': 'Eksempel på oppsett',
  'Example map': 'Eksempelkart',
  'Your answer': 'Svaret ditt',
  'New item': 'Nytt element',
  'Item A': 'Element A',
  'Item B': 'Element B',
  'First airplane': 'Det første flyet',
  'Moon landing': 'Månelandingen',
  'First letter': 'Første bokstav',
  'N': 'N',
  'Could not reach the server. Try again.': 'Kunne ikke kontakte serveren. Prøv igjen.',
  'The rarest answer wins': 'Det sjeldneste svaret vinner',
  'Tip': 'Tips',
  'Starting in': 'Starter om',
  'Starting…': 'Starter …',
  'Skip intro': 'Hopp over',
  'Try again': 'Prøv igjen',
  'Could not start the round.': 'Kunne ikke starte runden.',
  'The timer starts when the round begins.': 'Tiden starter når runden begynner.',
  'No round introduction': 'Ingen rundeintroduksjon',
  'Place the item between the values where it belongs.': 'Plasser elementet der det hører hjemme mellom verdiene.',
  'Place the event between older and newer events.': 'Plasser hendelsen mellom eldre og nyere hendelser.',
  'All answers are revealed together; each correct answer counts.': 'Alle svarene vises samtidig. Hvert riktige svar teller.',
  'More than one player may pick the same option.': 'Flere spillere kan velge samme svar.',
  'Compare the next item with the previous one.': 'Sammenlign det neste elementet med det forrige.',
  'Earn a point for each player whose guess is further away.': 'Du får ett poeng for hver spiller som gjetter lenger unna.',
  'Each answer can only be used once.': 'Hvert svar kan bare brukes én gang.',
  'The letter rule follows the game language.': 'Bokstavregelen følger språket i spillet.',
  'Each new country must border the last one and not have been used.': 'Hvert nye land må grense til det forrige og ikke ha vært brukt før.',
  'Match both the row and the column. Each country can only be used once.': 'Landet må passe med både raden og kolonnen. Hvert land kan bare brukes én gang.',
  'No country fits that square any more': 'Ingen land passer i den ruten lenger',
  'No more squares can be filled': 'Ingen flere ruter kan fylles',
  "What's new": 'Nytt i Geobox',
  'Ranking line and Timeline: drag the card to where it belongs.': 'Rangering og Tidslinje: dra kortet dit det hører hjemme.',
  Close: 'Lukk',
  'When time runs out, your map pin or dragged card counts where you left it.': 'Når tiden går ut, teller kartnålen eller kortet du har dratt der du slapp det.',
  'Grid: each country can only be used once.': 'Rutenett: hvert land kan bare brukes én gang.',
  'Higher or lower and Neighbour chain are gone. Pointless is taking a break.': 'Høyere eller lavere og Nabokjeden er fjernet. Pointless tar en pause.',
  'New game: Clue ladder. Guess the country, person or animal from clues that get easier and easier.': 'Nytt spill: Ledetråder. Gjett landet, personen eller dyret ut fra hint som blir lettere og lettere.',
  'New game: Where and when. Place the event on the map and guess the year.': 'Nytt spill: Hvor og når. Plasser hendelsen på kartet og gjett årstallet.',
  'New game: Bid and prove. Bid on how many you can name, then prove it.': 'Nytt spill: Bud og bevis. By på hvor mange du kan nevne, og bevis det.',
  'New topics: castles, World Heritage, volcanoes, national parks, dishes, dog breeds, car brands and national anthems.': 'Nye temaer: slott, verdensarv, vulkaner, nasjonalparker, matretter, hunderaser, bilmerker og nasjonalsanger.',
  'Lots of new statistics, including Norwegian names, cabins, moose and cars.': 'Mye ny statistikk, blant annet om norske navn, hytter, elger og biler.',
  'Tap the map to place your pin; a closer pin earns more points.': 'Trykk på kartet for å plassere nålen. Jo nærmere, desto flere poeng.',
  'Everyone searches for the same place.': 'Alle leter etter det samme stedet.',
  'Countries already revealed cannot be selected again.': 'Land som allerede er vist, kan ikke velges på nytt.',
  '0% is best; answers outside the list earn no points.': '0 % er best. Svar som ikke er på listen, gir ingen poeng.',
  'Already revealed answers cannot be used again.': 'Svar som allerede er vist, kan ikke brukes på nytt.',
  Geobox: 'Geobox', Fox: 'Rev',
  'Language / Språk': 'Språk', English: 'English', Norsk: 'Norsk',
  Settings: 'Innstillinger', 'Start game': 'Start spillet', Next: 'Neste', Go: 'Svar',
  Play: 'Spill', Higher: 'Høyere', Replay: 'Spill av på nytt', You: 'Du',
  'Abandon game': 'Avbryt spillet',
  'Disband lobby': 'Steng lobbyen', 'Disband the lobby? Everyone is sent back to the main page.': 'Stenge lobbyen? Alle sendes tilbake til forsiden.',
  Hide: 'Skjul', Show: 'Vis',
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
  'List race': 'Listerunde', 'Letter challenge': 'Bokstavlek',
  'Drag the card to where it belongs': 'Dra kortet dit det hører hjemme',
  'Closest guess': 'Nærmest vinner', 'Map pin': 'Kartnål', 'Find on map': 'Finn på kartet',
  Minefield: 'Minefelt',
  'Locked in. Waiting for the others.': 'Svaret er låst. Venter på de andre.',
  'Correct!': 'Riktig!', Correct: 'Riktig', Wrong: 'Feil', 'No answer': 'Svarte ikke',
  "Time's up": 'Tiden er ute',
  '"{{value0}}" is wrong': '"{{value0}}" er feil',
  'What is this song called?': 'Hva heter denne sangen?',
  'Who is playing?': 'Hvem er artisten?',
  'Type your answer': 'Skriv svaret ditt', 'Your turn': 'Din tur', Question: 'Spørsmål',
  'Your previous session ended. Join the new game.': 'Den forrige spilløkten er avsluttet. Bli med i det nye spillet.',
  'Join code:': 'Spillkode:', 'Remove as host': 'Fjern som spilleder', 'Make host': 'Gjør til spilleder',
  'Host a lobby': 'Start en lobby', 'Host a new lobby': 'Start en ny lobby', 'Lobby code': 'Lobbykode',
  'Lobby code:': 'Lobbykode:', 'Join game': 'Bli med', 'Lobby not found': 'Fant ikke lobbyen',
  'This lobby is hosted on another screen': 'Denne lobbyen styres fra en annen skjerm',
  'Scan the QR code on the TV, or type the lobby code.': 'Skann QR-koden på TV-en, eller skriv inn lobbykoden.',
  'This lobby is hosted on another screen.': 'Denne lobbyen styres fra en annen skjerm.',
  'This lobby has closed or does not exist.': 'Denne lobbyen er stengt eller finnes ikke.',
  'Could not create a lobby': 'Kunne ikke starte en lobby',
  'Too many lobbies created. Try again later.': 'For mange lobbyer er startet. Prøv igjen senere.',
  'Too many lobbies are open. Try again later.': 'For mange lobbyer er åpne. Prøv igjen senere.',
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
  'Everyone guesses a number at once. Closest wins.': 'Alle gjetter et tall samtidig. Den som kommer nærmest, vinner.',
  'Name a country that borders the last one. A wrong or repeated answer knocks you out.': 'Nevn et land som grenser til det forrige. Feil eller gjentatt svar slår deg ut.',
  'Take turns naming answers that fit. You are out if the time runs out.': 'Nevn svar som passer etter tur. Du er ute hvis tiden går ut.',
  'Take turns naming answers that match the letter rule. You are out if the time runs out.': 'Nevn svar som følger bokstavregelen etter tur. Du er ute hvis tiden går ut.',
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
  'Count as right?': 'Godta som riktig?', 'There is no answer to accept': 'Det er ikke noe svar å godta',
  Difficulty: 'Vanskelighetsgrad', Easy: 'Lett', Medium: 'Middels', Hard: 'Vanskelig',
  'Easy sticks to well-known topics and answers. Medium adds trickier ones, and Hard has everything.': 'Lett holder seg til kjente temaer og svar. Middels legger til vanskeligere, og Vanskelig har alt.',
  'Difficulty can only be changed in the lobby': 'Vanskelighetsgraden kan bare endres i lobbyen',
  'New game': 'Nytt spill', 'Round results': 'Runderesultater', 'End round': 'Avslutt runden',
  'correct answers': 'riktige svar', 'correct placements': 'riktige plasseringer',
  'correct picks': 'riktige valg', 'correct guesses': 'riktige gjetninger', points: 'poeng',
  'correct pairs': 'riktige par',
  'Closest guess wins': 'Nærmest vinner',
  'Where and when?': 'Hvor og når?', 'The more obscure, the better': 'Jo mindre kjent, jo bedre',
  'Animals and nature': 'Dyr og natur', 'Numbers and science': 'Tall og vitenskap',
  'Name an animal': 'Nevn et dyr', 'Name a bird': 'Nevn en fugl', 'Name a fish': 'Nevn en fisk',
  'Name an insect': 'Nevn et insekt', 'Name a fruit': 'Nevn en frukt', 'Name a vegetable': 'Nevn en grønnsak',
  'Name a citrus fruit': 'Nevn en sitrusfrukt', 'Name a nut': 'Nevn en nøtt',
  'Name a prime number less than 100': 'Nevn et primtall under 100',
  'Name a geometric shape': 'Nevn en geometrisk figur', 'Name a unit of time': 'Nevn en tidsenhet',
  'Name a sport': 'Nevn en idrett', 'Name a team sport': 'Nevn en lagidrett',
  'Name a winter sport': 'Nevn en vintersport', 'Name a water sport': 'Nevn en vannsport',
  'Name an answer few UK study participants gave. Lower percentages earn more points.': 'Nevn et svar som få deltakere i en britisk studie oppga. Lavere prosent gir flere poeng.',
  'The lower the percentage, the better': 'Jo lavere prosent, desto bedre',
  '{{value0}} UK participants had 60 seconds to name answers': '{{value0}} deltakere i Storbritannia hadde 60 sekunder på å nevne svar',
  'Only answers in the game’s list can score.': 'Bare svar som finnes i spillets svarliste, gir poeng.',
  'is not in the answer list': 'finnes ikke i svarlisten', 'Not listed': 'Ikke i listen', Missed: 'Svarte ikke',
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

// Country facts, Top 10 titles and the geography/nature/science survey topics.
Object.assign(catalog, {
  "Alcohol consumption": "Alkoholforbruk",
  "Average elevation": "Gjennomsnittlig høyde over havet",
  "Average temperature": "Gjennomsnittstemperatur",
  "Biggest CO₂ emitters": "Største CO₂-utslipp",
  "Biggest drinkers": "Drikker mest alkohol",
  "Biggest meat eaters": "Spiser mest kjøtt",
  "Children per woman": "Barn per kvinne",
  "City dwellers": "Byboere",
  "Coastline": "Kystlinje",
  "Coldest": "Kaldest",
  "Coldest countries": "Kaldeste land",
  "Deepest depressions": "Dypeste lavpunkter",
  "Driest": "Tørrest",
  "Driest countries": "Tørreste land",
  "Electricity per person": "Strøm per innbygger",
  "Everyone names an entry at once. Every correct answer is filled in; wrong answers are out.": "Alle svarer samtidig. Alle riktige svar fylles inn; feil svar ryker ut.",
  "Farmland": "Jordbruksareal",
  "Fewest online": "Færrest på nett",
  "Flattest": "Flatest",
  "Geography and weather": "Geografi og vær",
  "Highest average elevation": "Høyest gjennomsnittshøyde",
  "Highest mountains": "Høyeste fjell",
  "Highest point": "Høyeste punkt",
  "Highest points": "Høyeste punkter",
  "Highest points in Africa": "Høyeste punkter i Afrika",
  "Highest points in the Americas": "Høyeste punkter i Amerika",
  "Highest-grossing films": "Mest innbringende filmer",
  "Internet use": "Internettbruk",
  "Land borders": "Landegrenser",
  "Largest US states": "Største delstater i USA",
  "Largest countries": "Største land",
  "Largest in Africa": "Største i Afrika",
  "Largest in Asia": "Største i Asia",
  "Largest in Europe": "Største i Europa",
  "Largest in the Americas": "Største i Amerika",
  "Largest islands": "Største øyer",
  "Largest lakes": "Største innsjøer",
  "Largest moons": "Største måner",
  "Least populous countries": "Land med færrest innbyggere",
  "Longest coastlines": "Lengste kystlinjer",
  "Longest coastlines in Europe": "Lengste kystlinjer i Europa",
  "Longest land borders": "Lengste landegrenser",
  "Longest rivers": "Lengste elver",
  "Lowest highest points": "Laveste høyeste punkt",
  "Meat consumption": "Kjøttforbruk",
  "Most children per woman": "Flest barn per kvinne",
  "Most crowded countries": "Tettest befolkede land",
  "Most electricity per person": "Mest strøm per innbygger",
  "Most forested countries": "Mest skogkledde land",
  "Most online": "Flest på nett",
  "Most populous US states": "Folkerikeste delstater i USA",
  "Most populous countries": "Folkerikeste land",
  "Most populous in Africa": "Folkerikeste i Afrika",
  "Most populous in Asia": "Folkerikeste i Asia",
  "Most populous in Europe": "Folkerikeste i Europa",
  "Most populous in the Americas": "Folkerikeste i Amerika",
  "Most populous in the EU": "Folkerikeste i EU",
  "Most rural": "Mest landlig",
  "Most rural countries": "Mest landlige land",
  "Most sparsely populated": "Mest spredt befolket",
  "Most spoken languages": "Mest talte språk",
  "Most urban": "Mest urbant",
  "Most visited countries": "Mest besøkte land",
  "Name a bird of prey": "Nevn en rovfugl",
  "Name a body of water": "Nevn et vann, hav eller annen vannforekomst",
  "Name a flower": "Nevn en blomst",
  "Name a gemstone": "Nevn en edelsten",
  "Name a metal": "Nevn et metall",
  "Name a natural landform": "Nevn en naturlig landform",
  "Name a snake": "Nevn en slange",
  "Name a three-dimensional shape": "Nevn en tredimensjonal figur",
  "Name a tree": "Nevn et tre",
  "Name a type of weather": "Nevn en type vær",
  "Name a unit of length": "Nevn en lengdeenhet",
  "Name a unit of weight": "Nevn en vektenhet",
  "Name the 10 African countries with the highest mountain peaks": "Nevn de 10 afrikanske landene med de høyeste fjelltoppene",
  "Name the 10 European countries with the highest average temperature (1991–2020)": "Nevn de 10 europeiske landene med høyest gjennomsnittstemperatur (1991–2020)",
  "Name the 10 European countries with the longest coastline": "Nevn de 10 europeiske landene med lengst kystlinje",
  "Name the 10 biggest potato producers": "Nevn de 10 største potetprodusentene",
  "Name the 10 biggest rice producers": "Nevn de 10 største risprodusentene",
  "Name the 10 countries in the Americas with the highest mountain peaks": "Nevn de 10 landene i Amerika med de høyeste fjelltoppene",
  "Name the 10 countries that drink the most alcohol per adult": "Nevn de 10 landene som drikker mest alkohol per voksen",
  "Name the 10 countries that eat the most meat per person": "Nevn de 10 landene som spiser mest kjøtt per innbygger",
  "Name the 10 countries that generate the most electricity per person": "Nevn de 10 landene som produserer mest strøm per innbygger",
  "Name the 10 countries whose highest point is the lowest": "Nevn de 10 landene med lavest høyeste punkt",
  "Name the 10 countries with the fewest people": "Nevn de 10 landene med færrest innbyggere",
  "Name the 10 countries with the fewest people per km²": "Nevn de 10 landene med færrest innbyggere per km²",
  "Name the 10 countries with the highest average elevation": "Nevn de 10 landene med høyest gjennomsnittlig høyde over havet",
  "Name the 10 countries with the highest mountain peaks": "Nevn de 10 landene med de høyeste fjelltoppene",
  "Name the 10 countries with the highest total CO₂ emissions": "Nevn de 10 landene med størst totale CO₂-utslipp",
  "Name the 10 countries with the least rain and snow per year": "Nevn de 10 landene med minst nedbør per år",
  "Name the 10 countries with the longest coastline": "Nevn de 10 landene med lengst kystlinje",
  "Name the 10 countries with the longest total land borders": "Nevn de 10 landene med lengst samlet landegrense",
  "Name the 10 countries with the lowest average temperature (1991–2020)": "Nevn de 10 landene med lavest gjennomsnittstemperatur (1991–2020)",
  "Name the 10 countries with the lowest point on land": "Nevn de 10 landene med det laveste punktet på land",
  "Name the 10 countries with the most children born per woman": "Nevn de 10 landene med flest fødte barn per kvinne",
  "Name the 10 countries with the most rain and snow per year": "Nevn de 10 landene med mest nedbør per år",
  "Name the 10 countries with the smallest share of people in towns and cities": "Nevn de 10 landene med lavest andel av befolkningen i byer og tettsteder",
  "Name the 10 largest countries in the Americas by area": "Nevn de 10 største landene i Amerika etter areal",
  "Name the 10 smallest European countries by area": "Nevn de 10 minste landene i Europa etter areal",
  "Norwegian surnames": "Norske etternavn",
  "Obesity": "Fedme",
  "Oldest populations": "Eldste befolkninger",
  "Plants and wildlife": "Planter og dyreliv",
  "Potato producers": "Potetprodusenter",
  "Potato production": "Potetproduksjon",
  "Protected nature": "Vernet natur",
  "Rainfall": "Nedbør",
  "Renewable electricity": "Fornybar strøm",
  "Rice producers": "Risprodusenter",
  "Rice production": "Risproduksjon",
  "Richest countries": "Rikeste land",
  "Science and measurement": "Vitenskap og måleenheter",
  "Smallest countries": "Minste land",
  "Smallest in Europe": "Minste i Europa",
  "Sort the countries by average height above sea level": "Sorter landene etter gjennomsnittlig høyde over havet",
  "Sort the countries by average temperature across the country (1991–2020)": "Sorter landene etter gjennomsnittstemperatur over hele landet (1991–2020)",
  "Sort the countries by average yearly rain and snow": "Sorter landene etter gjennomsnittlig årlig nedbør",
  "Sort the countries by electricity generated per person": "Sorter landene etter strømproduksjon per innbygger",
  "Sort the countries by length of coastline": "Sorter landene etter lengde på kystlinjen",
  "Sort the countries by litres of pure alcohol drunk per adult each year": "Sorter landene etter liter ren alkohol drukket per voksen hvert år",
  "Sort the countries by meat eaten per person each year": "Sorter landene etter kjøtt spist per innbygger hvert år",
  "Sort the countries by number of children born per woman": "Sorter landene etter antall fødte barn per kvinne",
  "Sort the countries by number of foreign tourist arrivals per year": "Sorter landene etter antall utenlandske turistankomster per år",
  "Sort the countries by potato production": "Sorter landene etter potetproduksjon",
  "Sort the countries by rice production": "Sorter landene etter risproduksjon",
  "Sort the countries by share of adults with obesity": "Sorter landene etter andel voksne med fedme",
  "Sort the countries by share of electricity from renewable sources": "Sorter landene etter andel strøm fra fornybare kilder",
  "Sort the countries by share of land that is protected": "Sorter landene etter andel av arealet som er vernet",
  "Sort the countries by share of land used for farming": "Sorter landene etter andel av arealet som brukes til jordbruk",
  "Sort the countries by share of people living in towns and cities": "Sorter landene etter andel av befolkningen som bor i byer og tettsteder",
  "Sort the countries by share of people using the internet": "Sorter landene etter andel av befolkningen som bruker internett",
  "Sort the countries by the height of their highest point": "Sorter landene etter høyden på det høyeste punktet",
  "Sort the countries by total CO₂ emissions per year": "Sorter landene etter totale CO₂-utslipp per år",
  "Sort the countries by total length of land borders": "Sorter landene etter samlet lengde på landegrensene",
  "Sort the countries by area": "Sorter landene etter areal",
  "Tallest buildings": "Høyeste bygninger",
  "Tallest people": "Høyeste folk",
  "The first ten elements": "De ti første grunnstoffene",
  "Total CO₂ emissions": "Totale CO₂-utslipp",
  "Tourist arrivals": "Turistankomster",
  "Warmest": "Varmest",
  "Warmest in Europe": "Varmest i Europa",
  "Wettest": "Våtest",
  "Wettest countries": "Våteste land",
  "Wine producers": "Vinprodusenter",
  "Youngest populations": "Yngste befolkninger",
  "{{value0}} is already on the board. Try another": "{{value0}} er allerede på tavlen. Prøv et annet",
  "{{value0}} million": "{{value0}} millioner",
  "{{value0}} million t": "{{value0}} mill. tonn",
  "{{value0}} billion t": "{{value0}} mrd. tonn",
  "{{value0}} children": "{{value0}} barn",
  "{{value0}} per km²": "{{value0}} per km²",
  "Animal": "Dyr",
  "Colour": "Farge",
  "Hat": "Hatt",
  "Glasses": "Briller",
  "Surprise me": "Overrask meg",
  "Coral red": "Korallrød",
  "Bright orange": "Knalloransje",
  "Sunflower yellow": "Solsikkegul",
  "Lime green": "Limegrønn",
  "Grass green": "Gressgrønn",
  "Turquoise": "Turkis",
  "Ocean blue": "Havblå",
  "Lavender blue": "Lavendelblå",
  "Bright purple": "Knallilla",
  "Bubblegum pink": "Tyggegummirosa",
  "Cherry red": "Kirsebærrød",
  "Chocolate brown": "Sjokoladebrun",
  "Sand beige": "Sandbeige",
  "Sky blue": "Himmelblå",
  "Magenta": "Magenta",
  "No hat": "Ingen hatt",
  "Party hat": "Festhatt",
  "Crown": "Krone",
  "Cap": "Caps",
  "Viking helmet": "Vikinghjelm",
  "Top hat": "Flosshatt",
  "Wizard hat": "Trollmannshatt",
  "Beanie": "Lue",
  "Flower": "Blomst",
  "Headphones": "Hodetelefoner",
  "No glasses": "Ingen briller",
  "Sunglasses": "Solbriller",
  "Heart glasses": "Hjertebriller",
  "Monocle": "Monokkel",
  "Final standings": "Sluttresultat",
  "Your place": "Din plassering",
});

// Ranking and timeline items, simultaneous-mode texts and the 2× token.
Object.assign(catalog, {
  "Gullfoss": "Gullfoss",
  "Hagia Sophia": "Hagia Sophia",
  "Hallingskarvet": "Hallingskarvet",
  "Hamar": "Hamar",
  "Hammerfest": "Hammerfest",
  "Harstad": "Harstad",
  "Haugesund": "Haugesund",
  "Hawaii": "Hawaii",
  "Helsinki": "Helsinki",
  "Hinnøya": "Hinnøya",
  "Hispaniola": "Hispaniola",
  "Hokkaido": "Hokkaido",
  "Hong Kong": "Hong Kong",
  "Honshu": "Honshu",
  "Hårteigen": "Hårteigen",
  "Idaho": "Idaho",
  "Illinois": "Illinois",
  "Indus": "Indus",
  "Istanbul": "Istanbul",
  "Jakarta": "Jakarta",
  "Java": "Java",
  "Jiehkkevárri": "Jiehkkevárri",
  "Johannesburg": "Johannesburg",
  "Jupiter": "Jupiter",
  "K2": "K2",
  "Kangchenjunga": "Kangchenjunga",
  "Kansas": "Kansas",
  "Kebnekaise": "Kebnekaise",
  "Kilimanjaro": "Kilimanjaro",
  "Kosovo": "Kosovo",
  "Kristiansand": "Kristiansand",
  "Larvik": "Larvik",
  "Lillehammer": "Lillehammer",
  "Lima": "Lima",
  "Loch Ness": "Loch Ness",
  "Loire": "Loire",
  "London": "London",
  "Longyearbyen": "Longyearbyen",
  "Los Angeles": "Los Angeles",
  "Louisiana": "Louisiana",
  "Låtefossen": "Låtefossen",
  "Madrid": "Madrid",
  "Maine": "Maine",
  "Mallorca": "Mallorca",
  "Manhattan": "Manhattan",
  "Mardalsfossen": "Mardalsfossen",
  "Mars": "Mars",
  "Matterhorn": "Matterhorn",
  "Mauna Kea": "Mauna Kea",
  "Mekong": "Mekong",
  "Merdeka 118": "Merdeka 118",
  "Michigan": "Michigan",
  "Minnesota": "Minnesota",
  "Mjøsa": "Mjøsa",
  "Mjøstårnet": "Mjøstårnet",
  "Mont Blanc": "Mont Blanc",
  "Montana": "Montana",
  "Montreal": "Montreal",
  "Mumbai": "Mumbai",
  "Murmansk": "Murmansk",
  "Murray": "Murray",
  "Nairobi": "Nairobi",
  "Narvik": "Narvik",
  "Nevada": "Nevada",
  "New Jersey": "New Jersey",
  "New Mexico": "New Mexico",
  "New York": "New York",
  "Nuuk": "Nuuk",
  "Ohio": "Ohio",
  "One World Trade Center": "One World Trade Center",
  "Oregon": "Oregon",
  "Orinoco": "Orinoco",
  "Oslo Plaza": "Oslo Plaza",
  "Pennsylvania": "Pennsylvania",
  "Pluto": "Pluto",
  "Po": "Po",
  "Porsgrunn": "Porsgrunn",
  "Preikestolen": "Preikestolen",
  "Reykjavík": "Reykjavík",
  "Rio de Janeiro": "Rio de Janeiro",
  "Romsdalshornet": "Romsdalshornet",
  "Rondslottet": "Rondslottet",
  "Røros": "Røros",
  "Sahara": "Sahara",
  "Sarpsborg": "Sarpsborg",
  "Saturn": "Saturn",
  "Seattle": "Seattle",
  "Seine": "Seine",
  "Senja": "Senja",
  "Seoul": "Seoul",
  "Shanghai": "Shanghai",
  "Shanghai Tower": "Shanghai Tower",
  "Skien": "Skien",
  "Skógafoss": "Skógafoss",
  "Slogen": "Slogen",
  "Snøhetta": "Snøhetta",
  "Space Needle": "Space Needle",
  "Spitsbergen": "Spitsbergen",
  "Stavanger": "Stavanger",
  "Steinkjer": "Steinkjer",
  "Stetind": "Stetind",
  "Stockholm": "Stockholm",
  "Store Skagastølstind": "Store Skagastølstind",
  "Sulawesi": "Sulawesi",
  "Sumatra": "Sumatra",
  "Sydney": "Sydney",
  "Taipei 101": "Taipei 101",
  "Taj Mahal": "Taj Mahal",
  "Tasmania": "Tasmania",
  "Teide": "Teide",
  "Tennessee": "Tennessee",
  "Titan": "Titan",
  "Tokyo": "Tokyo",
  "Toronto": "Toronto",
  "Tower Bridge": "Tower Bridge",
  "Triglav": "Triglav",
  "Trolltunga": "Trolltunga",
  "Tromsø": "Tromsø",
  "Trondheim": "Trondheim",
  "Turning Torso": "Turning Torso",
  "Ulriken": "Ulriken",
  "Uranus": "Uranus",
  "Usain Bolt": "Usain Bolt",
  "Ushuaia": "Ushuaia",
  "Utah": "Utah",
  "Vadsø": "Vadsø",
  "Vancouver": "Vancouver",
  "Vermont": "Vermont",
  "Vesuvius": "Vesuv",
  "Vinnufossen": "Vinnufossen",
  "Virginia": "Virginia",
  "Volga": "Volga",
  "Vänern": "Vänern",
  "Vättern": "Vättern",
  "Vøringsfossen": "Vøringsfossen",
  "Washington": "Washington",
  "Wellington": "Wellington",
  "Willis Tower": "Willis Tower",
  "Wyoming": "Wyoming",
  "Yangtze": "Yangtze",
  "Zugspitze": "Zugspitze",
  "s": "s",
  "Great Fire of London": "Den store brannen i London",
  "CO₂ per person": "CO₂ per innbygger",
  "2× points this round": "2× poeng denne runden",
  "Use 2×": "Bruk 2×",
  "Round over": "Runden er over",
  "Modes": "Spilltyper",
  "Modes can only be changed in the lobby": "Spilltyper kan bare endres i lobbyen",
  "Keep at least one mode on": "Minst én spilltype må være på",
  "Not enough places for this round": "Ikke nok steder til denne runden",
  "Too late to use 2x this round": "For sent å bruke 2× denne runden",
  "You have already used your 2x": "Du har allerede brukt 2×-en din",
  "Unknown player": "Ukjent spiller",
  "Everyone picks a right answer from the grid at once. A wrong pick knocks you out.": "Alle velger et riktig svar fra rutenettet samtidig. Velger du feil, er du ute.",
  "Everyone places the same event on a shared timeline at once. A wrong spot knocks you out.": "Alle plasserer den samme hendelsen på en felles tidslinje samtidig. Feil plass, og du er ute.",
  "Everyone places the same item on a shared line at once. A wrong spot knocks you out.": "Alle plasserer det samme elementet på en felles linje samtidig. Feil plass, og du er ute.",
  "Everyone taps a country that fits at once. Tap a mine and you are out.": "Alle trykker på et land som passer samtidig. Trykker du på en mine, er du ute.",
  "Everyone taps the place on the map at once. A wrong tap knocks you out.": "Alle trykker på stedet på kartet samtidig. Trykker du feil, er du ute.",
  "Gulf of Mexico": "Mexicogolfen",
  "Gutenberg's printing press": "Gutenbergs trykkpresse",
  "Hamster": "Hamster",
  "Hamsun's Hunger is published": "Hamsuns «Sult» utgis",
  "Harry Potter and the Philosopher's Stone is published": "«Harry Potter og de vises stein» utgis",
  "Hedgehog": "Pinnsvin",
  "Hillary and Norgay climb Everest": "Hillary og Norgay bestiger Everest",
  "House cat": "Huskatt",
  "Hubble Space Telescope is launched": "Hubble-teleskopet skytes opp",
  "Hubble shows the universe is expanding": "Hubble viser at universet utvider seg",
  "Hudson Bay": "Hudsonbukta",
  "Huitfeldt's ski binding": "Huitfeldts skibinding",
  "Hurricane Katrina hits New Orleans": "Orkanen Katrina treffer New Orleans",
  "Hurtigruten's first voyage": "Hurtigrutens første tur",
  "Ibn Battuta sets off from Tangier": "Ibn Battuta reiser fra Tanger",
  "Ibsen's A Doll's House premieres": "Ibsens «Et dukkehjem» har premiere",
  "India becomes independent": "India blir selvstendig",
  "Indian Ocean": "Det indiske hav",
  "Instagram launches": "Instagram lanseres",
  "Ivar Aasen's grammar of Norwegian dialects": "Ivar Aasens grammatikk over norske dialekter",
  "James Cook reaches Australia's east coast": "James Cook når Australias østkyst",
  "James Webb Space Telescope is launched": "James Webb-teleskopet skytes opp",
  "Jenner's smallpox vaccine": "Jenners koppevaksine",
  "Jesse Owens wins four golds in Berlin": "Jesse Owens vinner fire gull i Berlin",
  "Jog Falls": "Jog-fossen",
  "John F. Kennedy is assassinated": "John F. Kennedy blir myrdet",
  "Jon Fosse wins the Nobel Prize in Literature": "Jon Fosse får Nobelprisen i litteratur",
  "Julius Caesar is assassinated": "Julius Cæsar blir myrdet",
  "Kahoot! launches": "Kahoot! lanseres",
  "Kaieteur Falls": "Kaieteur-fossen",
  "Kalahari Desert": "Kalahariørkenen",
  "Karakum Desert": "Karakumørkenen",
  "Krakatoa erupts": "Krakatau får utbrudd",
  "Kristiansand is founded": "Kristiansand grunnlegges",
  "Laerdal's Resusci Anne CPR doll": "Laerdals HLR-dukke Resusci Anne",
  "Lake Constance": "Bodensjøen",
  "Lake Erie": "Eriesjøen",
  "Lake Garda": "Gardasjøen",
  "Lake Inari": "Enaresjøen",
  "Lake Onega": "Onega",
  "Lake Ontario": "Ontariosjøen",
  "Lake Peipus": "Peipus",
  "Lake Tahoe": "Tahoesjøen",
  "Lehman Brothers collapses": "Lehman Brothers går konkurs",
  "Leif Erikson reaches North America": "Leiv Eiriksson når Nord-Amerika",
  "Leonardo begins the Mona Lisa": "Leonardo begynner på Mona Lisa",
  "Lewis and Clark set off westward": "Lewis og Clark drar vestover",
  "Lillehammer (Winter)": "Lillehammer (vinter)",
  "Lillehammer hosts the Winter Olympics": "Lillehammer arrangerer vinter-OL",
  "Livingstone sees Victoria Falls": "Livingstone ser Victoriafallene",
  "Luther posts his 95 theses": "Luther slår opp sine 95 teser",
  "MTV starts broadcasting": "MTV begynner å sende",
  "Magellan's fleet sets off around the world": "Magellans flåte drar ut på jordomseiling",
  "Magna Carta is sealed": "Magna Carta beseglet",
  "Magna Carta is signed": "Magna Carta undertegnes",
  "Magnus Carlsen becomes world chess champion": "Magnus Carlsen blir verdensmester i sjakk",
  "Marco Polo reaches China": "Marco Polo når Kina",
  "Marconi's radio": "Marconis radio",
  "Mars Pathfinder lands": "Mars Pathfinder lander",
  "Mediterranean Sea": "Middelhavet",
  "Melbourne (Summer)": "Melbourne (sommer)",
  "Mendeleev's periodic table": "Mendelejevs periodesystem",
  "Mercury": "Merkur",
  "Michael Jackson releases \"Thriller\"": "Michael Jackson gir ut «Thriller»",
  "Michael Phelps wins eight golds in Beijing": "Michael Phelps vinner åtte gull i Beijing",
  "Michelangelo finishes the Sistine Chapel ceiling": "Michelangelo fullfører taket i Det sixtinske kapell",
  "Milan–Cortina (Winter)": "Milano–Cortina (vinter)",
  "Moby-Dick is published": "«Moby Dick» utgis",
  "Mojave Desert": "Mojaveørkenen",
  "Montreal (Summer)": "Montreal (sommer)",
  "Moscow (Summer)": "Moskva (sommer)",
  "Mount Everest": "Mount Everest",
  "Mount St. Helens erupts": "Mount St. Helens får utbrudd",
  "Mount Tambora erupts": "Tambora får utbrudd",
  "Mount Whitney": "Mount Whitney",
  "Mozart is born": "Mozart blir født",
  "Multnomah Falls": "Multnomah-fossen",
  "Munch paints The Scream": "Munch maler «Skrik»",
  "Munich (Summer)": "München (sommer)",
  "Nagano (Winter)": "Nagano (vinter)",
  "Namib Desert": "Namibørkenen",
  "Nansen crosses Greenland on skis": "Nansen krysser Grønland på ski",
  "Napoleon crowns himself emperor": "Napoleon kroner seg selv til keiser",
  "Napster launches": "Napster lanseres",
  "Nelson Mandela becomes president": "Nelson Mandela blir president",
  "New Horizons flies past Pluto": "New Horizons flyr forbi Pluto",
  "Newcomen's steam engine": "Newcomens dampmaskin",
  "Newton publishes Principia": "Newton utgir «Principia»",
  "Nirvana releases \"Nevermind\"": "Nirvana gir ut «Nevermind»",
  "North Sea": "Nordsjøen",
  "Norway joins NATO": "Norge blir med i NATO",
  "Norway wins its first women's handball world title": "Norge vinner sitt første VM-gull i håndball for kvinner",
  "Norway's first Eurovision win": "Norges første seier i Eurovision",
  "Norwegian Sea": "Norskehavet",
  "Nuclear fission is discovered": "Kjernefysisk fisjon oppdages",
  "Oil is discovered at Ekofisk": "Olje blir funnet på Ekofisk",
  "Operation Desert Storm": "Operasjon Ørkenstorm",
  "Orwell's Nineteen Eighty-Four is published": "Orwells «1984» utgis",
  "Oslo (Winter)": "Oslo (vinter)",
  "Oslo Opera House": "Operahuset i Oslo",
  "Oslo hosts the Winter Olympics": "Oslo arrangerer vinter-OL",
  "Pacific Ocean": "Stillehavet",
  "Patagonian Desert": "Patagoniaørkenen",
  "Peace of Westphalia": "Freden i Westfalen",
  "Pelé wins his first World Cup": "Pelé vinner sitt første VM",
  "Peregrine falcon (diving)": "Vandrefalk (i stup)",
  "Petronas Towers": "Petronas-tårnene",
  "Philae lands on a comet": "Philae lander på en komet",
  "Picasso paints Guernica": "Picasso maler «Guernica»",
  "Piccard and Walsh reach the bottom of the Mariana Trench": "Piccard og Walsh når bunnen av Marianegropen",
  "Pluto is discovered": "Pluto oppdages",
  "Pokémon Go is released": "Pokémon Go lanseres",
  "Pride and Prejudice is published": "«Stolthet og fordom» utgis",
  "PyeongChang (Winter)": "Pyeongchang (vinter)",
  "Qin Shi Huang unifies China": "Qin Shi Huang samler Kina",
  "Queen releases \"Bohemian Rhapsody\"": "Queen gir ut «Bohemian Rhapsody»",
  "Racehorse": "Veddeløpshest",
  "Red Sea": "Rødehavet",
  "Red fox": "Rødrev",
  "Rhine": "Rhinen",
  "Rhine Falls": "Rhinfallet",
  "Rio de Janeiro (Summer)": "Rio de Janeiro (sommer)",
  "Roger Bannister runs the first sub-four-minute mile": "Roger Bannister løper den første engelske milen under fire minutter",
  "Royal Palace in Oslo": "Slottet i Oslo",
  "Russia's full-scale invasion of Ukraine": "Russlands fullskala invasjon av Ukraina",
  "Rutherford discovers the atomic nucleus": "Rutherford oppdager atomkjernen",
  "Röntgen discovers X-rays": "Röntgen oppdager røntgenstråler",
  "Salt Lake City (Winter)": "Salt Lake City (vinter)",
  "Sarajevo (Winter)": "Sarajevo (vinter)",
  "Sea of Japan": "Japanhavet",
  "Seoul (Summer)": "Seoul (sommer)",
  "Shackleton's Endurance sets off": "Shackletons «Endurance» legger ut",
  "Sigrid Undset wins the Nobel Prize in Literature": "Sigrid Undset får Nobelprisen i litteratur",
  "Sochi (Winter)": "Sotsji (vinter)",
  "South China Sea": "Sør-Kinahavet",
  "Southern Ocean": "Sørishavet",
  "SpaceX flies its first crew": "SpaceX flyr sitt første mannskap",
  "Spotify launches": "Spotify lanseres",
  "Sputnik 1 is launched": "Sputnik 1 skytes opp",
  "Squaw Valley (Winter)": "Squaw Valley (vinter)",
  "Squirrel": "Ekorn",
  "St. Louis (Summer)": "St. Louis (sommer)",
  "St. Peter's Basilica": "Peterskirken",
  "Stockholm (Summer)": "Stockholm (sommer)",
  "Storming of the Bastille": "Stormingen av Bastillen",
  "Sutherland Falls": "Sutherland-fossen",
  "Sydney (Summer)": "Sydney (sommer)",
  "Syrian Desert": "Den syriske ørken",
  "Taklamakan Desert": "Taklamakanørkenen",
  "Television demonstrated": "Fjernsynet demonstreres",
  "Thames": "Themsen",
  "Thar Desert": "Tharørkenen",
  "The 22 July attacks": "Terrorangrepene 22. juli",
  "The 9/11 attacks": "Terrorangrepene 11. september",
  "The American Civil War begins": "Den amerikanske borgerkrigen begynner",
  "The Aztec capital Tenochtitlan falls": "Aztekernes hovedstad Tenochtitlan faller",
  "The Beatles release their first album": "The Beatles gir ut sitt første album",
  "The Berlin Wall falls": "Berlinmuren faller",
  "The Birkeland–Eyde process for fertiliser": "Birkeland–Eyde-prosessen for kunstgjødsel",
  "The Black Death reaches Europe": "Svartedauden når Europa",
  "The Brexit referendum": "Brexit-folkeavstemningen",
  "The British East India Company is founded": "Det britiske ostindiske kompani grunnlegges",
  "The Chernobyl disaster": "Tsjernobyl-ulykken",
  "The Chernobyl nuclear disaster": "Atomulykken i Tsjernobyl",
  "The Colosseum": "Colosseum",
  "The Constitution is signed at Eidsvoll": "Grunnloven undertegnes på Eidsvoll",
  "The Crimean War begins": "Krimkrigen begynner",
  "The ENIAC computer is unveiled": "Datamaskinen ENIAC vises fram",
  "The Falklands War": "Falklandskrigen",
  "The Football Association is founded in England": "Det engelske fotballforbundet grunnlegges",
  "The Franco-Prussian War begins": "Den fransk-prøyssiske krig begynner",
  "The Fukushima nuclear disaster": "Atomulykken i Fukushima",
  "The German Empire is proclaimed": "Det tyske keiserriket utropes",
  "The Great Chicago Fire": "Den store brannen i Chicago",
  "The Great Fire of London": "Den store brannen i London",
  "The Great Pyramid of Giza is built": "Den store pyramiden i Giza bygges",
  "The Higgs boson is found": "Higgs-bosonet blir funnet",
  "The Hindenburg airship burns": "Luftskipet Hindenburg brenner",
  "The Holy Roman Empire is dissolved": "Det tysk-romerske rike oppløses",
  "The Human Genome Project is completed": "Det menneskelige genomprosjektet fullføres",
  "The Hundred Years' War begins": "Hundreårskrigen begynner",
  "The IBM PC": "IBM PC",
  "The IBM PC goes on sale": "IBM PC kommer i salg",
  "The Indian Ocean tsunami": "Tsunamien i Indiahavet",
  "The Kalmar Union is formed": "Kalmarunionen dannes",
  "The Kon-Tiki expedition": "Kon-Tiki-ekspedisjonen",
  "The Korean War begins": "Koreakrigen begynner",
  "The Lisbon earthquake": "Jordskjelvet i Lisboa",
  "The Live Aid concerts": "Live Aid-konsertene",
  "The Louvre opens as a museum": "Louvre åpner som museum",
  "The Mayflower sails to America": "Mayflower seiler til Amerika",
  "The Ming dynasty is founded": "Ming-dynastiet grunnlegges",
  "The Moon": "Månen",
  "The Mughal Empire is founded": "Stormogulriket grunnlegges",
  "The Norwegian cheese slicer": "Den norske ostehøvelen",
  "The Opera web browser goes public": "Nettleseren Opera lanseres",
  "The Oslo Opera House opens": "Operahuset i Oslo åpner",
  "The Ottoman Empire is abolished": "Det osmanske riket avskaffes",
  "The Ottoman Empire is founded": "Det osmanske riket grunnlegges",
  "The Ottomans take Constantinople": "Osmanerne erobrer Konstantinopel",
  "The Parthenon": "Parthenon",
  "The Reformation in Norway": "Reformasjonen i Norge",
  "The Russian Revolution": "Den russiske revolusjonen",
  "The Russian tsar abdicates": "Den russiske tsaren abdiserer",
  "The San Francisco earthquake": "Jordskjelvet i San Francisco",
  "The Scandinavian Star ferry fire": "Scandinavian Star-brannen",
  "The Shard": "The Shard",
  "The Simula 67 programming language": "Programmeringsspråket Simula 67",
  "The Soviet Union dissolves": "Sovjetunionen oppløses",
  "The Soviet Union is dissolved": "Sovjetunionen oppløses",
  "The Spanish Armada is defeated": "Den spanske armada blir slått",
  "The Spanish Civil War begins": "Den spanske borgerkrigen begynner",
  "The Spanish flu pandemic begins": "Spanskesyken bryter ut",
  "The Sun": "Sola",
  "The Thirty Years' War begins": "Trettiårskrigen begynner",
  "The Titanic sinks": "Titanic synker",
  "The United Nations is founded": "FN grunnlegges",
  "The Vietnam War ends": "Vietnamkrigen slutter",
  "The Western Roman Empire falls": "Vestromerriket faller",
  "The Woodstock festival": "Woodstock-festivalen",
  "The World Wide Web goes public": "World Wide Web blir offentlig",
  "The Wright brothers' aeroplane": "Brødrene Wrights fly",
  "The aerosol spray can (Norwegian)": "Sprayboksen (norsk)",
  "The electron is discovered": "Elektronet oppdages",
  "The first .com domain is registered": "Det første .com-domenet registreres",
  "The first Holmenkollen ski jumping": "Det første hopprennet i Holmenkollen",
  "The first Super Bowl": "Den første Super Bowl",
  "The first Tour de France": "Det første Tour de France",
  "The first Wimbledon championship": "Den første Wimbledon-turneringen",
  "The first Winter Olympics, in Chamonix": "Det første vinter-OL, i Chamonix",
  "The first email is sent": "Den første e-posten sendes",
  "The first football World Cup": "Det første fotball-VM",
  "The first handheld mobile phone call": "Den første samtalen fra en håndholdt mobiltelefon",
  "The first modern Olympics, in Athens": "De første moderne olympiske leker, i Athen",
  "The first recorded ancient Olympic Games": "De første kjente olympiske lekene i antikken",
  "The first text message (SMS) is sent": "Den første tekstmeldingen (SMS) sendes",
  "The iPhone": "iPhone",
  "The iPhone is unveiled": "iPhone vises fram",
  "The laser": "Laseren",
  "The last Chinese emperor abdicates": "Den siste kinesiske keiseren abdiserer",
  "The oil fund is created": "Oljefondet opprettes",
  "The structure of DNA is described": "Strukturen til DNA beskrives",
  "The telephone": "Telefonen",
  "The telescope": "Teleskopet",
  "The transistor": "Transistoren",
  "The transistor is invented": "Transistoren oppfinnes",
  "The union with Sweden is dissolved": "Unionen med Sverige oppløses",
  "The zip fastener": "Glidelåsen",
  "Thor Bjørklund's cheese slicer": "Thor Bjørklunds ostehøvel",
  "Tim Berners-Lee proposes the World Wide Web": "Tim Berners-Lee foreslår World Wide Web",
  "Tomra's reverse vending machine": "Tomras panteautomat",
  "Treaty of Kiel": "Kielfreden",
  "Treaty of Rome": "Romatraktaten",
  "Treaty of Tordesillas": "Tordesillas-traktaten",
  "Treaty of Versailles": "Versaillestraktaten",
  "Tugela Falls": "Tugela-fossen",
  "Turin (Winter)": "Torino (vinter)",
  "US Civil War begins": "Den amerikanske borgerkrigen begynner",
  "US Declaration of Independence": "USAs uavhengighetserklæring",
  "Uranus is discovered": "Uranus oppdages",
  "Usain Bolt runs 100 m in 9.58 seconds": "Usain Bolt løper 100 m på 9,58 sekunder",
  "Valentina Tereshkova, first woman in space": "Valentina Teresjkova, første kvinne i verdensrommet",
  "Van Gogh paints The Starry Night": "Van Gogh maler «Stjernenatt»",
  "Vancouver (Winter)": "Vancouver (vinter)",
  "Vasco da Gama reaches India by sea": "Vasco da Gama når India sjøveien",
  "Vesuvius buries Pompeii": "Vesuv begraver Pompeii",
  "Vikings raid Lindisfarne": "Vikinger plyndrer Lindisfarne",
  "Vistula": "Wisła",
  "Vivaldi's The Four Seasons is published": "Vivaldis «De fire årstider» utgis",
  "Volta's battery": "Voltas batteri",
  "Voyager 1 is launched": "Voyager 1 skytes opp",
  "Wall Street Crash": "Børskrakket på Wall Street",
  "War and Peace is published in full": "«Krig og fred» utgis i sin helhet",
  "Warhol shows his Campbell's Soup Cans": "Warhol stiller ut «Campbell’s Soup Cans»",
  "Wikipedia launches": "Wikipedia lanseres",
  "Women get the right to vote": "Kvinner får stemmerett",
  "World War I begins": "Første verdenskrig begynner",
  "World War II begins": "Andre verdenskrig begynner",
  "Yosemite Falls": "Yosemite-fossen",
  "YouTube launches": "YouTube lanseres",
  "Yuri Gagarin orbits Earth": "Jurij Gagarin går i bane rundt jorda",
  "Holmenkollen's first ski jumping competition": "Det første hopprennet i Holmenkollen",
});

Object.assign(catalog, CLUE_TRANSLATIONS, NEW_TOPIC_TRANSLATIONS, Object.fromEntries(mysteryFacts), GENERATED_TEMPLATES);
const NORWEGIAN_PRODUCTS: Record<string, string> = {
  coffee: 'kaffe', cocoa: 'kakao', bananas: 'bananer', wine: 'vin', rice: 'ris', potatoes: 'poteter', apples: 'epler', avocados: 'avokado',
  oranges: 'appelsiner', tomatoes: 'tomater', wheat: 'hvete', maize: 'mais', 'palm oil': 'palmeolje', milk: 'melk', oil: 'olje', 'natural gas': 'naturgass', coal: 'kull',
};
for (const product of Object.values(PRODUCT_NAMES)) {
  catalog[`It is the world's largest producer of ${product}`] = `Landet er verdens største produsent av ${NORWEGIAN_PRODUCTS[product]}`;
  catalog[`It is one of the world's three largest producers of ${product}`] = `Landet er en av verdens tre største produsenter av ${NORWEGIAN_PRODUCTS[product]}`;
}

for (const source of sources) {
  const song = source.match(/^What year did (.+) chart in Norway\?$/);
  if (song) catalog[source] = `Hvilket år var ${song[1]} på hitlisten i Norge?`;
}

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