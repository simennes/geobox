import { measureDistanceKm } from '../modes/hotCold';
import { COUNTRIES, COUNTRY_BY_CODE, isWellKnownCountry, type StatKey } from './countries';
import type { CategoryId } from '../../shared/types';
import type { ValueList } from './lists';

const WELL_KNOWN_CAPITALS = COUNTRIES.filter((c) => c.capital && c.capitalLatLng && isWellKnownCountry(c));
const OSLO = COUNTRY_BY_CODE.get('no')!.capitalLatLng!;

const relativeGap = (ratio: number) => (a: number, b: number) => Math.abs(a - b) >= ratio * Math.max(Math.abs(a), Math.abs(b));
const absoluteGap = (gap: number) => (a: number, b: number) => Math.abs(a - b) >= gap;
const spaced = (value: number) => Math.round(value).toLocaleString('en-US').replace(/,/g, ' ');

interface StatListDefinition {
  stat: StatKey;
  title: string;
  question: string;
  lowLabel: string;
  highLabel: string;
  format: (value: number) => string;
  minGap: (a: number, b: number) => boolean;
  /** Skip countries with tiny values, e.g. a few tonnes of coffee. */
  minValue?: number;
  /** Include small, lesser-known countries too, e.g. because producers are often small. */
  allCountries?: boolean;
  category?: CategoryId;
}

const formatTonnes = (value: number) =>
  value >= 1e9 ? `${(value / 1e9).toFixed(1)} billion t` : value >= 1e6 ? `${(value / 1e6).toFixed(1)} million t` : `${spaced(value)} t`;
const percent = (value: number) => `${value.toFixed(0)} %`;
const metres = (value: number) => `${spaced(value)} m`;
const kilometres = (value: number) => `${spaced(value)} km`;
const food = { category: 'food', allCountries: true } as const;

const STAT_LIST_DEFINITIONS: StatListDefinition[] = [
  { stat: 'area', title: 'Country area', question: 'Sort the countries by area', lowLabel: 'Smallest', highLabel: 'Largest', format: (v) => `${spaced(v)} km²`, minGap: relativeGap(0.1) },
  {
    stat: 'population',
    title: 'Population',
    question: 'Sort the countries by population',
    lowLabel: 'Fewest people',
    highLabel: 'Most people',
    format: (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : spaced(v)),
    minGap: relativeGap(0.1),
  },
  { stat: 'populationDensity', title: 'Population density', question: 'Sort the countries by people per km²', lowLabel: 'Most spread out', highLabel: 'Most crowded', format: (v) => `${spaced(v)} per km²`, minGap: relativeGap(0.12) },
  { stat: 'gdpPerCapita', title: 'GDP per person', question: 'Sort the countries by GDP per person', lowLabel: 'Poorest', highLabel: 'Richest', format: (v) => `$${spaced(v)}`, minGap: relativeGap(0.12) },
  { stat: 'lifeExpectancy', title: 'Life expectancy', question: 'Sort the countries by life expectancy', lowLabel: 'Shortest lives', highLabel: 'Longest lives', format: (v) => `${v.toFixed(1)} years`, minGap: absoluteGap(1.5) },
  { stat: 'medianAge', title: 'Median age', question: 'Sort the countries by median age', lowLabel: 'Youngest', highLabel: 'Oldest', format: (v) => `${v.toFixed(1)} years`, minGap: absoluteGap(1.5) },
  { stat: 'co2PerCapita', title: 'CO₂ per person', question: 'Sort the countries by CO₂ emissions per person', lowLabel: 'Least', highLabel: 'Most', format: (v) => `${v.toFixed(1)} t`, minGap: relativeGap(0.15) },
  { stat: 'forestShare', title: 'Forest cover', question: 'Sort the countries by share of land covered by forest', lowLabel: 'Least forest', highLabel: 'Most forest', format: (v) => `${v.toFixed(0)} %`, minGap: absoluteGap(4) },
  { stat: 'heightMen', title: 'Average height', question: 'Sort the countries by average height of men', lowLabel: 'Shortest', highLabel: 'Tallest', format: (v) => `${v.toFixed(1)} cm`, minGap: absoluteGap(1.5) },
  { stat: 'coffee', title: 'Coffee production', question: 'Sort the countries by coffee production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 5_000, ...food },
  { stat: 'cocoa', title: 'Cocoa production', question: 'Sort the countries by cocoa production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 2_000, ...food },
  { stat: 'bananas', title: 'Banana production', question: 'Sort the countries by banana production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 50_000, ...food },
  { stat: 'rice', title: 'Rice production', question: 'Sort the countries by rice production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 100_000, ...food },
  { stat: 'potatoes', title: 'Potato production', question: 'Sort the countries by potato production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 100_000, ...food },
  { stat: 'wine', title: 'Wine production', question: 'Sort the countries by wine production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 10_000, ...food },
  { stat: 'urbanShare', title: 'City dwellers', question: 'Sort the countries by share of people living in towns and cities', lowLabel: 'Most rural', highLabel: 'Most urban', format: percent, minGap: absoluteGap(5) },
  { stat: 'internetShare', title: 'Internet use', question: 'Sort the countries by share of people using the internet', lowLabel: 'Fewest online', highLabel: 'Most online', format: percent, minGap: absoluteGap(6), category: 'science' },
  { stat: 'fertilityRate', title: 'Children per woman', question: 'Sort the countries by number of children born per woman', lowLabel: 'Fewest', highLabel: 'Most', format: (v) => `${v.toFixed(1)} children`, minGap: absoluteGap(0.3) },
  { stat: 'tourists', title: 'Tourist arrivals', question: 'Sort the countries by number of foreign tourist arrivals per year', lowLabel: 'Fewest', highLabel: 'Most', format: (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)} million` : spaced(v)), minGap: relativeGap(0.15) },
  { stat: 'obesity', title: 'Obesity', question: 'Sort the countries by share of adults with obesity', lowLabel: 'Least', highLabel: 'Most', format: percent, minGap: absoluteGap(3) },
  { stat: 'alcohol', title: 'Alcohol consumption', question: 'Sort the countries by litres of pure alcohol drunk per adult each year', lowLabel: 'Least', highLabel: 'Most', format: (v) => `${v.toFixed(1)} l`, minGap: absoluteGap(1), category: 'food' },
  { stat: 'meatPerCapita', title: 'Meat consumption', question: 'Sort the countries by meat eaten per person each year', lowLabel: 'Least', highLabel: 'Most', format: (v) => `${spaced(v)} kg`, minGap: relativeGap(0.12), category: 'food' },
  { stat: 'temperature', title: 'Average temperature', question: 'Sort the countries by average temperature across the country (1991–2020)', lowLabel: 'Coldest', highLabel: 'Warmest', format: (v) => `${v.toFixed(1)} °C`, minGap: absoluteGap(2), category: 'nature' },
  { stat: 'precipitation', title: 'Rainfall', question: 'Sort the countries by average yearly rain and snow', lowLabel: 'Driest', highLabel: 'Wettest', format: (v) => `${spaced(v)} mm`, minGap: relativeGap(0.15), category: 'nature' },
  { stat: 'agriculturalLand', title: 'Farmland', question: 'Sort the countries by share of land used for farming', lowLabel: 'Least', highLabel: 'Most', format: percent, minGap: absoluteGap(5) },
  { stat: 'protectedLand', title: 'Protected nature', question: 'Sort the countries by share of land that is protected', lowLabel: 'Least', highLabel: 'Most', format: percent, minGap: absoluteGap(4), category: 'nature' },
  { stat: 'co2Total', title: 'Total CO₂ emissions', question: 'Sort the countries by total CO₂ emissions per year', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), category: 'science' },
  { stat: 'renewableElectricity', title: 'Renewable electricity', question: 'Sort the countries by share of electricity from renewable sources', lowLabel: 'Least', highLabel: 'Most', format: percent, minGap: absoluteGap(5), category: 'science' },
  { stat: 'electricityPerCapita', title: 'Electricity per person', question: 'Sort the countries by electricity generated per person', lowLabel: 'Least', highLabel: 'Most', format: (v) => `${spaced(v)} kWh`, minGap: relativeGap(0.15), category: 'science' },
  { stat: 'highestPoint', title: 'Highest point', question: 'Sort the countries by the height of their highest point', lowLabel: 'Lowest', highLabel: 'Highest', format: metres, minGap: relativeGap(0.1) },
  { stat: 'meanElevation', title: 'Average elevation', question: 'Sort the countries by average height above sea level', lowLabel: 'Flattest', highLabel: 'Highest', format: metres, minGap: relativeGap(0.15) },
  { stat: 'coastline', title: 'Coastline', question: 'Sort the countries by length of coastline', lowLabel: 'Shortest', highLabel: 'Longest', format: kilometres, minGap: relativeGap(0.15), minValue: 1 },
  { stat: 'landBorders', title: 'Land borders', question: 'Sort the countries by total length of land borders', lowLabel: 'Shortest', highLabel: 'Longest', format: kilometres, minGap: relativeGap(0.15), minValue: 1 },
];

export const STAT_LISTS: ValueList[] = [
  ...STAT_LIST_DEFINITIONS.map((d) => ({
  id: `stat-${d.stat}`,
  title: d.title,
  question: d.question,
  lowLabel: d.lowLabel,
  highLabel: d.highLabel,
  format: d.format,
  minGap: d.minGap,
  category: d.category,
  items: COUNTRIES.filter((c) => {
    const value = c.stats[d.stat];
    return value !== undefined && value >= (d.minValue ?? -Infinity) && (d.allCountries || isWellKnownCountry(c));
  }).map((c) => ({ label: c.name, value: c.stats[d.stat]!, flagCode: c.code })),
  })),
  {
    id: 'capitalLongitude',
    title: 'Capitals from west to east',
    question: 'Sort the capitals from west to east',
    lowLabel: 'Furthest west',
    highLabel: 'Furthest east',
    format: (v) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? 'E' : 'W'}`,
    minGap: absoluteGap(4),
    items: WELL_KNOWN_CAPITALS.map((c) => ({ label: c.capital!, value: c.capitalLatLng![1], flagCode: c.code })),
  },
  {
    id: 'distanceFromOslo',
    title: 'Distance from Oslo',
    question: 'Sort the capitals by straight-line distance from Oslo',
    lowLabel: 'Closest',
    highLabel: 'Furthest',
    format: (v) => `${spaced(v)} km`,
    minGap: relativeGap(0.1),
    items: WELL_KNOWN_CAPITALS.filter((c) => c.code !== 'no').map((c) => ({
      label: c.capital!,
      value: measureDistanceKm(OSLO, c.capitalLatLng!),
      flagCode: c.code,
    })),
  },
  {
    id: 'neighbourCount',
    title: 'Number of neighbours',
    question: 'Sort the countries by number of countries they border',
    lowLabel: 'Fewest',
    highLabel: 'Most',
    format: (v) => `${v} ${v === 1 ? 'neighbour' : 'neighbours'}`,
    minGap: absoluteGap(1),
    items: COUNTRIES.filter(isWellKnownCountry).map((c) => ({ label: c.name, value: c.borders.length, flagCode: c.code })),
  },
];
