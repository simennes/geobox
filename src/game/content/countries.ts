import { normalizeAnswer, type AnswerEntry } from '../../shared/answers';
import rawCountries from '../../content/countries.json';
import { addNorwegianAnswerAliases } from './norwegian';

export type StatKey =
  | 'area'
  | 'population'
  | 'populationDensity'
  | 'gdpPerCapita'
  | 'lifeExpectancy'
  | 'medianAge'
  | 'co2PerCapita'
  | 'forestShare'
  | 'heightMen'
  | 'coffee'
  | 'cocoa'
  | 'bananas'
  | 'wine'
  | 'tourists'
  | 'urbanShare'
  | 'internetShare'
  | 'fertilityRate'
  | 'obesity'
  | 'alcohol'
  | 'meatPerCapita'
  | 'rice'
  | 'potatoes'
  | 'precipitation'
  | 'agriculturalLand'
  | 'protectedLand'
  | 'co2Total'
  | 'renewableElectricity'
  | 'electricityPerCapita'
  | 'beer'
  | 'apples'
  | 'avocados'
  | 'oranges'
  | 'tomatoes'
  | 'wheat'
  | 'maize'
  | 'palmOil'
  | 'cattle'
  | 'pigs'
  | 'milk'
  | 'milkPerCapita'
  | 'eggsPerCapita'
  | 'fishPerCapita'
  | 'fishCatch'
  | 'cerealYield'
  | 'oil'
  | 'gas'
  | 'coal'
  | 'energyPerCapita'
  | 'nuclearElectricity'
  | 'windElectricity'
  | 'electricCars'
  | 'happiness'
  | 'humanDevelopment'
  | 'corruption'
  | 'schooling'
  | 'workingHours'
  | 'smokers'
  | 'homicides'
  | 'soldiers'
  | 'militarySpending'
  | 'womenInParliament'
  | 'mobilePhones'
  | 'airPassengers'
  | 'bigMac'
  | 'temperature'
  | 'highestPoint'
  | 'lowestPoint'
  | 'meanElevation'
  | 'coastline'
  | 'landBorders';

export interface Country {
  code: string;
  cca3: string;
  name: string;
  officialName: string;
  altNames: string[];
  nameNb: string;
  capital: string | null;
  capitalAltNames: string[];
  capitalLatLng: [number, number] | null;
  /** True when the country has an outline on the world map. */
  onMap: boolean;
  continent: string;
  subregion: string;
  languages: string[];
  latlng: [number, number];
  landlocked: boolean;
  borders: string[];
  unMember: boolean;
  /** Names of the highest and lowest natural points, from the CIA World Factbook. */
  highestPoint?: string;
  lowestPoint?: string;
  stats: Partial<Record<StatKey, number>>;
}

export const COUNTRIES = rawCountries as Country[];
export const COUNTRY_BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

/** Extra accepted spellings that the source data lacks. */
const EXTRA_COUNTRY_NAMES: Record<string, string[]> = {
  ba: ['Bosnia'],
  ci: ["Cote d'Ivoire", 'Elfenbenskysten'],
  cd: ['Democratic Republic of the Congo', 'Congo-Kinshasa', 'DRC', 'Kongo-Kinshasa'],
  cg: ['Republic of the Congo', 'Congo-Brazzaville', 'Kongo-Brazzaville'],
  cz: ['Czech Republic', 'Tsjekkia'],
  gb: ['UK', 'Great Britain', 'England', 'Britain', 'Storbritannia'],
  us: ['USA', 'America', 'United States of America'],
  ae: ['UAE', 'Emirates'],
  mk: ['Macedonia'],
  kp: ['North Korea', 'Nord-Korea'],
  kr: ['South Korea', 'Sør-Korea'],
  tr: ['Turkey', 'Tyrkia'],
  sz: ['Swaziland'],
  mm: ['Burma'],
  tl: ['East Timor', 'Øst-Timor'],
  cv: ['Cabo Verde', 'Kapp Verde'],
  va: ['Vatican', 'Holy See', 'Vatikanet'],
  ps: ['Palestina'],
  nl: ['Holland'],
};

const EXTRA_CAPITAL_NAMES: Record<string, string[]> = {
  us: ['Washington', 'Washington DC'],
  dk: ['København'],
  ru: ['Moskva'],
  pl: ['Warszawa'],
  cz: ['Praha'],
  it: ['Roma'],
  pt: ['Lisboa'],
  at: ['Wien'],
  be: ['Brussel', 'Bruxelles'],
  gr: ['Athen'],
  ua: ['Kiev', 'Kyiv'],
  ro: ['București'],
  mx: ['Mexico'],
  in: ['Delhi'],
  kr: ['Seoul'],
  il: ['Jerusalem'],
};

export function listCountryNames(country: Country): string[] {
  return [country.name, country.nameNb, ...country.altNames, ...(EXTRA_COUNTRY_NAMES[country.code] ?? [])].filter(Boolean);
}

export function toCountryEntry(country: Country): AnswerEntry {
  return { id: country.code, names: listCountryNames(country) };
}

export function toCapitalEntry(country: Country): AnswerEntry {
  return addNorwegianAnswerAliases([{ id: country.code, names: [country.capital ?? '', ...country.capitalAltNames, ...(EXTRA_CAPITAL_NAMES[country.code] ?? [])] }])[0];
}

export const COUNTRY_ENTRIES = COUNTRIES.map(toCountryEntry);
export const COUNTRY_NAMES = COUNTRIES.map((c) => c.name);
export const COUNTRIES_WITH_CAPITAL = COUNTRIES.filter((c) => c.capital);
export const CAPITAL_NAMES = [...new Set(COUNTRIES_WITH_CAPITAL.map((c) => c.capital!))];

/** Countries most players have heard of: bigger ones, plus all of Europe. */
export function isWellKnownCountry(country: Country): boolean {
  return (country.stats.population ?? 0) >= 3_000_000 || country.continent === 'Europe';
}

import type { Difficulty } from '../../shared/types';

export type { Difficulty };

export const DIFFICULTY_TITLES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** Big countries and larger European ones are easy, other well-known ones medium, the rest hard. */
export function getCountryDifficulty(country: Country): Difficulty {
  const population = country.stats.population ?? 0;
  if (population >= 30_000_000 || (country.continent === 'Europe' && population >= 5_000_000)) return 'easy';
  return isWellKnownCountry(country) ? 'medium' : 'hard';
}

/** Continent groups used for topic variants; North and South America are one group. */
export const CONTINENT_GROUPS = [
  { id: 'europe', title: 'Europe', continents: ['Europe'] },
  { id: 'asia', title: 'Asia', continents: ['Asia'] },
  { id: 'africa', title: 'Africa', continents: ['Africa'] },
  { id: 'americas', title: 'the Americas', continents: ['North America', 'South America'] },
  { id: 'oceania', title: 'Oceania', continents: ['Oceania'] },
] as const;

export type ContinentGroupId = (typeof CONTINENT_GROUPS)[number]['id'];

export function isCountryInContinentGroup(countryCode: string, group: ContinentGroupId): boolean {
  const continent = COUNTRY_BY_CODE.get(countryCode)?.continent;
  return !!continent && (CONTINENT_GROUPS.find((g) => g.id === group)!.continents as readonly string[]).includes(continent);
}

export function hasLandBorders(country: Country): boolean {
  return country.borders.length > 0;
}

export function speaksLanguage(country: Country, language: string): boolean {
  return country.languages.includes(language);
}

export function normalizeLetter(name: string): string {
  return normalizeAnswer(name).charAt(0);
}
