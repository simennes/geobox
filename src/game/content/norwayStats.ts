import ssbJson from '../../content/ssb.json';
import type { AnswerEntry } from '../../shared/answers';
import { number, relativeGap, type ValueList } from './lists';
import type { ClosestTopic } from './quizzes';
import type { Top10List } from './top10';

type Counted = [name: string, count: number];
interface Municipality {
  name: string;
  /** Land and fresh water, km². */
  area: number;
  cabins: number;
  elk: number;
}

/** Statistics Norway, CC BY 4.0. Rebuild with scripts/fetch-ssb.mts. */
const SSB = ssbJson as unknown as {
  surnames: Counted[];
  women: Counted[];
  men: Counted[];
  babyNames: Record<string, { girls: Counted[]; boys: Counted[] }>;
  municipalities: Municipality[];
  carBrands: Counted[];
};

/** Statistics Norway counts spellings that sound the same under one name. */
const SPELLINGS: Record<string, string[]> = {
  Sofie: ['Sophie'], Jakob: ['Jacob'], Isak: ['Isac', 'Isaac'], Kristiansen: ['Christiansen'], Karlsen: ['Carlsen'],
  Nilsen: ['Nielsen'], Mathias: ['Matias'], Thea: ['Tea'], Emilie: ['Emily'], Camilla: ['Kamilla'], Christian: ['Kristian'], Thomas: ['Tomas'],
  Volkswagen: ['VW'], 'Mercedes-Benz': ['Mercedes', 'Benz'], Karin: ['Carin'], Knut: ['Knud'], Tor: ['Thor'],
};

const toEntry = (name: string): AnswerEntry => ({ id: name, names: [name, ...(SPELLINGS[name] ?? [])] });

function rankNames(id: string, title: string, question: string, rows: Counted[], format: (count: number) => string = number): Top10List {
  const ranked = [...rows].sort((a, b) => b[1] - a[1]);
  if (format(ranked[9][1]) === format(ranked[10][1])) throw new Error(`Top 10 list ${id} has a tie at 10th place`);
  const inTop = new Set(ranked.slice(0, 10).flatMap(([name]) => toEntry(name).names));
  return {
    id,
    title,
    theme: `ssb-${id}`,
    category: 'culture',
    question,
    entries: ranked.slice(0, 10).map(([name, count]) => ({ ...toEntry(name), display: format(count) })),
    universe: [...ranked.slice(0, 10), ...ranked.slice(10).filter(([name]) => !inTop.has(name))].map(([name]) => toEntry(name)),
    suggestions: null,
  };
}

const rankMunicipalities = (id: string, title: string, question: string, key: 'area' | 'cabins' | 'elk', format?: (count: number) => string): Top10List => ({
  ...rankNames(id, title, question, SSB.municipalities.map((m) => [m.name, m[key]]), format),
  category: 'geography',
});

const babies = (year: string, sex: 'girls' | 'boys') => SSB.babyNames[year][sex];

export const NORWAY_TOP10_LISTS: Top10List[] = [
  rankNames('surnames', 'Norwegian surnames', 'Name the 10 most common surnames in Norway', SSB.surnames),
  rankNames('womensNames', "Norwegian women's names", 'Name the 10 most common first names among women in Norway', SSB.women),
  rankNames('mensNames', "Norwegian men's names", 'Name the 10 most common first names among men in Norway', SSB.men),
  ...['1950', '1980', '2000', '2025'].flatMap((year) => [
    rankNames(`girls${year}`, `Baby girls of ${year}`, `Name the 10 most popular names for girls born in Norway in ${year}`, babies(year, 'girls')),
    rankNames(`boys${year}`, `Baby boys of ${year}`, `Name the 10 most popular names for boys born in Norway in ${year}`, babies(year, 'boys')),
  ]),
  rankNames('carBrands', 'Cars on Norwegian roads', 'Name the 10 most common car brands in Norway', SSB.carBrands),
  rankMunicipalities('municipalityArea', "Norway's largest municipalities", 'Name the 10 largest municipalities in Norway by area', 'area', (v) => `${number(v)} km²`),
  rankMunicipalities('cabins', 'Cabin country', 'Name the 10 Norwegian municipalities with the most cabins', 'cabins'),
  rankMunicipalities('moose', 'Moose hunting', 'Name the 10 Norwegian municipalities where the most moose were shot in the 2025 hunt', 'elk'),
];

const toItems = (rows: Counted[]) => rows.map(([label, value]) => ({ label, value }));

/** Places people have a feeling for; the smallest inland municipalities would be pure guesswork. */
const FAMILIAR_MUNICIPALITIES = new Set(
  `Kautokeino Karasjok Rana Alta Narvik Trysil Voss Hol Vinje Oppdal Tromsø Røros Senja Bodø Bergen Trondheim Oslo Stavanger Kristiansand Ringsaker
Lillehammer Hvaler Larvik Fredrikstad Sirdal Hemsedal Lom Molde Ålesund Drammen Bærum Asker Hammerfest Vardø Utsira Røst Sandefjord Kragerø Steinkjer
Hamar Halden Kongsberg Elverum Haugesund Arendal Grimstad Lillesand Tønsberg Skien Stord Lærdal Aurland  Tinn`.split(/\s+/),
);

const municipalityList = (id: string, title: string, question: string, key: 'area' | 'cabins', low: string, high: string, format: (v: number) => string): ValueList => ({
  id,
  title,
  theme: `ssb-${id}`,
  category: 'geography',
  question,
  lowLabel: low,
  highLabel: high,
  format,
  minGap: relativeGap(0.08),
  items: SSB.municipalities.filter((m) => FAMILIAR_MUNICIPALITIES.has(m.name)).map((m) => ({ label: m.name, value: m[key] })),
});

const nameList = (id: string, title: string, question: string, rows: Counted[]): ValueList => ({
  id,
  title,
  theme: `ssb-${id}`,
  category: 'culture',
  question,
  lowLabel: 'Fewest',
  highLabel: 'Most',
  format: number,
  minGap: relativeGap(0.06),
  items: toItems(rows),
});

export const NORWAY_MEASURE_LISTS: ValueList[] = [
  nameList('surnames', 'Norwegian surnames', 'Sort the surnames by how many people in Norway have them', SSB.surnames.slice(0, 80)),
  nameList('womensNames', "Norwegian women's names", 'Sort the names by how many women in Norway have them', SSB.women.slice(0, 80)),
  nameList('mensNames', "Norwegian men's names", 'Sort the names by how many men in Norway have them', SSB.men.slice(0, 80)),
  nameList('carBrands', 'Cars on Norwegian roads', 'Sort the car brands by how many there are in Norway', SSB.carBrands),
  municipalityList('municipalityArea', 'Norwegian municipalities by area', 'Sort the municipalities by area', 'area', 'Smallest', 'Largest', (v) => `${number(v)} km²`),
  municipalityList('cabins', 'Cabin country', 'Sort the municipalities by number of cabins', 'cabins', 'Fewest', 'Most', number),
];

const ask = (rows: Counted[], prompt: (name: string) => string, unit: string) => rows.map(([name, answer]) => ({ prompt: prompt(name), answer, unit }));
const municipalityCounts = (key: 'cabins' | 'elk', minimum: number): Counted[] =>
  SSB.municipalities.filter((m) => m[key] >= minimum && (FAMILIAR_MUNICIPALITIES.has(m.name) || key === 'elk')).map((m) => [m.name, m[key]]);

export const NORWAY_CLOSEST_TOPICS: ClosestTopic[] = [
  {
    id: 'norwegianNames',
    title: 'How many share the name?',
    category: 'culture',
    questions: [
      ...ask(SSB.surnames.slice(0, 40), (name) => `How many people in Norway have the surname ${name}?`, 'people'),
      ...ask(SSB.women.slice(0, 40), (name) => `How many women in Norway have the first name ${name}?`, 'people'),
      ...ask(SSB.men.slice(0, 40), (name) => `How many men in Norway have the first name ${name}?`, 'people'),
      ...ask(babies('2025', 'girls').slice(0, 15), (name) => `How many girls born in Norway in 2025 were named ${name}?`, 'girls'),
      ...ask(babies('2025', 'boys').slice(0, 15), (name) => `How many boys born in Norway in 2025 were named ${name}?`, 'boys'),
    ],
  },
  {
    id: 'norwayCounts',
    title: 'Cabins, cars and moose',
    category: 'geography',
    questions: [
      ...ask(municipalityCounts('cabins', 500), (name) => `${name}: how many cabins are there in the municipality?`, 'cabins'),
      ...ask(municipalityCounts('elk', 150), (name) => `${name}: how many moose were shot in the 2025 hunt?`, 'moose'),
      ...ask(SSB.carBrands, (name) => `How many ${name} cars are registered in Norway?`, 'cars'),
    ],
  },
];
