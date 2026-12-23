import type { ClueView } from '../../shared/types';
import type { BlurPicture, BlurTopic } from '../modes/blurReveal';
import { pickRandom, shuffle } from '../util';
import {
  CONTINENT_GROUPS,
  COUNTRIES,
  COUNTRY_BY_CODE,
  COUNTRY_ENTRIES,
  COUNTRY_NAMES,
  isCountryInContinentGroup,
  type Country,
  type StatKey,
} from './countries';
import { findAnthem, findImage, type ImageRef } from './images';
import { ANIMAL_FACTS, FAMOUS_COUNTRY_FACTS, OTHER_COUNTRY_FACTS, PEOPLE_FACTS } from './mysteryFacts';
import { addNorwegianAnswerAliases } from './norwegian';
import { PEOPLE } from './people';
import { ANIMAL_PHOTOS } from './sites';

const LONG_LADDER_PICTURES = 4;
const MIN_CONTINENT_COUNTRIES = 8;
const PHOTO_BLUR_PX = 14;

const text = (value: string): ClueView => ({ kind: 'text', text: value });
const parseLines = (facts: string) => facts.trim().split('\n').map((line) => line.split('|').map((part) => part.trim()));

/** Goods for "largest producer" clues; the names are also translated by scripts/build-translations.mts. */
export const PRODUCT_NAMES: Partial<Record<StatKey, string>> = {
  coffee: 'coffee', cocoa: 'cocoa', bananas: 'bananas', wine: 'wine', rice: 'rice', potatoes: 'potatoes', apples: 'apples', avocados: 'avocados',
  oranges: 'oranges', tomatoes: 'tomatoes', wheat: 'wheat', maize: 'maize', palmOil: 'palm oil', milk: 'milk', oil: 'oil', gas: 'natural gas', coal: 'coal',
};
const FOOD_PER_PERSON: Partial<Record<StatKey, string>> = {
  fishPerCapita: 'People here eat more fish than almost anyone else',
  meatPerCapita: 'People here eat more meat than almost anyone else',
  milkPerCapita: 'People here consume more milk than almost anyone else',
  eggsPerCapita: 'People here eat more eggs than almost anyone else',
};
const NORWAY_AREA = COUNTRY_BY_CODE.get('no')!.stats.area!;
/** Countries the Equator runs through, over land or sea. */
const EQUATOR_CODES = new Set(['br', 'co', 'ec', 'cg', 'cd', 'ga', 'ug', 'ke', 'so', 'st', 'id', 'mv', 'ki']);

const rankCache = new Map<StatKey, string[]>();
function findRank(key: StatKey, code: string): number {
  if (!rankCache.has(key)) {
    const ranked = COUNTRIES.filter((c) => c.stats[key] !== undefined && (c.stats.population ?? 0) > 300_000).sort((a, b) => b.stats[key]! - a.stats[key]!);
    rankCache.set(key, ranked.map((c) => c.code));
  }
  const index = rankCache.get(key)!.indexOf(code);
  return index < 0 ? Infinity : index + 1;
}

/** Surprising things the statistics say about a country, or plain size facts when nothing stands out. */
export function listStatClues({ code, stats, languages }: Country): string[] {
  const clues: string[] = [];
  const population = stats.population ?? Infinity;
  if ((stats.cattle ?? 0) > population) clues.push('It has more cattle than people');
  if ((stats.pigs ?? 0) > population) clues.push('It has more pigs than people');
  if ((stats.electricCars ?? 0) >= 40) clues.push(`About ${Math.round(stats.electricCars!)}% of new cars here are electric`);
  if ((stats.renewableElectricity ?? 0) >= 95) clues.push('Almost all its electricity is renewable');
  if ((stats.nuclearElectricity ?? 0) >= 40) clues.push(`About ${Math.round(stats.nuclearElectricity!)}% of its electricity is nuclear`);
  if ((stats.forestShare ?? 0) >= 60) clues.push(`Forest covers about ${Math.round(stats.forestShare!)}% of it`);
  if ((stats.forestShare ?? 100) <= 1) clues.push('Forest covers less than 1% of it');
  if ((stats.lifeExpectancy ?? 0) >= 83) clues.push(`People here live to about ${Math.round(stats.lifeExpectancy!)} on average`);
  if ((stats.medianAge ?? 30) <= 18.5) clues.push(`Half the people here are younger than ${Math.round(stats.medianAge!)}`);
  if ((stats.medianAge ?? 30) >= 45) clues.push(`Half the people here are older than ${Math.round(stats.medianAge!)}`);
  if ((stats.lowestPoint ?? 0) <= -50) clues.push(`Its lowest point is ${Math.round(-stats.lowestPoint!)} metres below sea level`);
  if (findRank('happiness', code) <= 5) clues.push('It is one of the five happiest countries in the world');
  if (languages.length >= 4) clues.push(`It has ${languages.length} official languages`);
  for (const [key, product] of Object.entries(PRODUCT_NAMES) as [StatKey, string][]) {
    const rank = findRank(key, code);
    if (rank === 1) clues.push(`It is the world's largest producer of ${product}`);
    else if (rank <= 3) clues.push(`It is one of the world's three largest producers of ${product}`);
  }
  for (const [key, clue] of Object.entries(FOOD_PER_PERSON) as [StatKey, string][]) if (findRank(key, code) <= 5) clues.push(clue);
  if (clues.length) return clues;

  const area = stats.area ?? 0;
  if (area >= NORWAY_AREA * 1.5) clues.push(`It is about ${Math.round(area / NORWAY_AREA)} times the size of Norway`);
  else if (area > 0 && area <= NORWAY_AREA / 1.5) clues.push(`Norway is about ${Math.round(NORWAY_AREA / area)} times its size`);
  if (stats.highestPoint) clues.push(`Its highest point is ${Math.round(stats.highestPoint)} metres above sea level`);
  if (population >= 1_500_000 && population !== Infinity) clues.push(`About ${Math.round(population / 1_000_000)} million people live here`);
  return clues;
}

export function describeBorders({ code, borders, latlng }: Country): string {
  const place = EQUATOR_CODES.has(code) ? 'the Equator runs through it' : latlng[0] >= 0 ? 'it lies in the Northern Hemisphere' : 'it lies in the Southern Hemisphere';
  if (!borders.length) return `It has no land borders, and ${place}`;
  return borders.length === 1 ? `It borders one country, and ${place}` : `It borders ${borders.length} countries, and ${place}`;
}

/** Neighbours whose names don't give the country away, like South Sudan would for Sudan. */
function listNeighbourNames(country: Country): string[] {
  const ownWords = country.name.split(/[^\p{L}]+/u).filter((word) => word.length >= 5 && !/^(North|South|Republic)$/.test(word));
  return country.borders.flatMap((border) => COUNTRY_BY_CODE.get(border)?.name ?? []).filter((name) => !ownWords.some((word) => name.includes(word)));
}

function buildCountryPicture(code: string, facts: string[], rng: () => number): BlurPicture {
  const country = COUNTRY_BY_CODE.get(code)!;
  const [first, second] = shuffle(facts.slice(0, 2), rng);
  const anthem = findAnthem(code);
  const neighbours = listNeighbourNames(country);
  const statClues = listStatClues(country);
  const clues: ClueView[] = [
    text(first),
    ...(statClues.length ? [text(pickRandom(statClues, rng))] : []),
    text(second),
    text(describeBorders(country)),
    ...(anthem ? [{ kind: 'anthem' as const, text: 'This is its national anthem', audioUrl: anthem.url }] : []),
    text(neighbours.length ? `One of its neighbours is ${pickRandom(neighbours, rng)}` : `Its capital starts with ${country.capital![0]}`),
    country.onMap
      ? { kind: 'shape', text: `This country is in ${country.continent} and looks like this on the map`, shapeCode: code }
      : text(`This country is in ${country.continent}`),
    { kind: 'flag', text: pickRandom(facts.slice(2), rng), flagCode: code },
  ];
  return { image: null, flagCode: null, clues, answerId: code, answerLabel: country.name };
}

const FAMOUS_COUNTRIES = parseLines(FAMOUS_COUNTRY_FACTS);
const OTHER_COUNTRIES = parseLines(OTHER_COUNTRY_FACTS);

function createCountryTopic(id: string, title: string, lines: string[][]): BlurTopic {
  const buildPictures = (rng: () => number) => lines.map(([code, ...facts]) => buildCountryPicture(code, facts, rng));
  return {
    id,
    title,
    category: 'geography',
    question: 'Which country is this?',
    universe: COUNTRY_ENTRIES,
    suggestions: COUNTRY_NAMES,
    pictures: buildPictures(() => 0.5),
    buildPictures,
    picturesPerRound: LONG_LADDER_PICTURES,
  };
}

export const COUNTRY_TOPICS: BlurTopic[] = [
  createCountryTopic('countries', 'Mystery countries', FAMOUS_COUNTRIES),
  createCountryTopic('countries-hard', 'Hard mystery countries', OTHER_COUNTRIES),
  ...CONTINENT_GROUPS.flatMap((group) => {
    const lines = [...FAMOUS_COUNTRIES, ...OTHER_COUNTRIES].filter(([code]) => isCountryInContinentGroup(code, group.id));
    return lines.length >= MIN_CONTINENT_COUNTRIES ? [createCountryTopic(`countries-${group.id}`, `Mystery countries: ${group.title}`, lines)] : [];
  }),
];

/** The easiest fact comes with the sharp picture, and the one before it with a blurred version. */
function buildPhotoEnding(image: ImageRef | null, blurredText: string, sharpText: string): ClueView[] {
  if (!image) return [text(blurredText), text(sharpText)];
  return [
    { kind: 'picture', text: blurredText, image, blur: PHOTO_BLUR_PX },
    { kind: 'picture', text: sharpText, image },
  ];
}

export function describeLifetime(years: string): string {
  const [birth, death] = years.replace(' BC', '').split('–');
  if (!death) return `Born in ${birth}`;
  return years.endsWith(' BC') ? `Lived from ${birth} to ${death} BC` : `Lived from ${birth} to ${death}`;
}

const describeInitials = (name: string) => name.split(/[\s-]+/).map((part) => `${part.charAt(0).toUpperCase()}.`).join(' ');

function createMysteryTopic(topic: Pick<BlurTopic, 'id' | 'title' | 'category' | 'question'>, items: { names: string[]; clues: ClueView[] }[]): BlurTopic {
  return {
    ...topic,
    universe: addNorwegianAnswerAliases(items.map(({ names }) => ({ id: names[0], names })), topic.id),
    suggestions: items.map(({ names }) => names[0]),
    pictures: items.map(({ names, clues }) => ({ image: null, flagCode: null, clues, answerId: names[0], answerLabel: names[0] })),
    picturesPerRound: LONG_LADDER_PICTURES,
  };
}

const splitNames = (names: string) => names.split(';').map((name) => name.trim());

export const PEOPLE_TOPIC = createMysteryTopic(
  { id: 'people', title: 'Mystery people', category: 'history', question: 'Who is this?' },
  parseLines(PEOPLE_FACTS).map(([nameList, years, countryCode, ...facts]) => {
    const names = splitNames(nameList);
    const person = PEOPLE.find((p) => p.name === names[0] || p.altNames.includes(names[0]));
    const portrait = person ? findImage('people', person.id) : null;
    const middle = facts.slice(1, -1);
    const clues: ClueView[] = [
      text(facts[0]),
      text(describeLifetime(years)),
      text(middle[0]),
      { kind: 'flag', text: 'Linked to this country', flagCode: countryCode },
      ...middle.slice(1).map(text),
      ...buildPhotoEnding(portrait, `Initials: ${describeInitials(names[0])}`, facts.at(-1)!),
    ];
    return { names, clues };
  }),
);

export const ANIMAL_TOPIC = createMysteryTopic(
  { id: 'animals', title: 'Mystery animals', category: 'nature', question: 'Which animal is this?' },
  parseLines(ANIMAL_FACTS).map(([nameList, weight, speed, lifespan, animalClass, home, ...facts]) => {
    const names = splitNames(nameList);
    const photo = ANIMAL_PHOTOS.find((animal) => animal.names[0] === names[0]);
    const numbers = speed
      ? `It can weigh ${weight}, reach ${speed} km/h and live for about ${lifespan} years`
      : `It can weigh ${weight} and live for about ${lifespan} years`;
    const clues: ClueView[] = [
      text(facts[0]),
      text(numbers),
      text(facts[1]),
      text(`${animalClass} found here: ${home}`),
      text(facts[2]),
      ...buildPhotoEnding(photo ? findImage('animals', photo.id) : null, facts[3], facts[4]),
    ];
    return { names, clues };
  }),
);
