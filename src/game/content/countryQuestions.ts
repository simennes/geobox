import { COUNTRIES, isWellKnownCountry, type StatKey } from './countries';
import { getCountryLevel } from '../difficulty';
import type { ClosestQuestion, ClosestTopic } from './quizzes';

/** Kroner per US dollar on the date of the Big Mac prices. */
const NOK_PER_USD = 9.68565;
const MIN_POPULATION = 4_000_000;

function askCountries(stat: StatKey, prompt: string, unit: string, convert: (value: number) => number = Math.round): ClosestQuestion[] {
  return COUNTRIES.filter((c) => isWellKnownCountry(c) && c.stats[stat] !== undefined && ((c.stats.population ?? 0) >= MIN_POPULATION || c.code === 'is')).map((c) => ({
    prompt: `${c.name}: ${prompt}`,
    answer: convert(c.stats[stat]!),
    unit,
    level: getCountryLevel(c.code),
  }));
}

export const COUNTRY_CLOSEST_TOPICS: ClosestTopic[] = [
  {
    id: 'bigMacPrice',
    title: 'Price of a Big Mac',
    category: 'food',
    theme: 'stat-bigMac',
    questions: askCountries('bigMac', 'what does a Big Mac cost, in Norwegian kroner?', 'kr', (usd) => Math.round(usd * NOK_PER_USD)),
  },
  {
    id: 'countryLife',
    title: 'Life in numbers',
    questions: [
      ...askCountries('lifeExpectancy', 'how many years do people live on average?', 'years'),
      ...askCountries('medianAge', 'half the people are younger than what age?', 'years'),
      ...askCountries('workingHours', 'how many hours does a worker work in a year?', 'hours'),
      // Afghanistan has had no parliament since 2021.
      ...askCountries('womenInParliament', 'what percentage of the members of parliament are women?', '%').filter((q) => !q.prompt.startsWith('Afghanistan')),
      ...askCountries('heightMen', 'how tall is the average man, in centimetres?', 'cm'),
    ],
  },
  {
    id: 'countryTable',
    title: 'On the table',
    category: 'food',
    questions: [
      ...askCountries('meatPerCapita', 'how many kilos of meat are there per person in a year?', 'kg'),
      ...askCountries('fishPerCapita', 'how many kilos of fish and seafood are there per person in a year?', 'kg'),
      ...askCountries('milkPerCapita', 'how many kilos of milk are there per person in a year?', 'kg'),
    ],
  },
  {
    id: 'countryEnergy',
    title: 'Power and nature',
    category: 'science',
    questions: [
      ...askCountries('electricCars', 'what percentage of new cars are electric?', '%'),
      ...askCountries('nuclearElectricity', 'what percentage of the electricity is nuclear?', '%').filter((q) => q.answer > 0),
      ...askCountries('renewableElectricity', 'what percentage of the electricity is renewable?', '%'),
      ...askCountries('forestShare', 'what percentage of the land is forest?', '%'),
      ...askCountries('highestPoint', 'how many metres above sea level is the highest point?', 'm'),
    ],
  },
];
