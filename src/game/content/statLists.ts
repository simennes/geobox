import { measureDistanceKm } from '../modes/hotCold';
import { COUNTRIES, COUNTRY_BY_CODE, isWellKnownCountry, type StatKey } from './countries';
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
}

const formatTonnes = (value: number) => (value >= 1e6 ? `${(value / 1e6).toFixed(1)} million t` : `${spaced(value)} t`);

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
  { stat: 'coffee', title: 'Coffee production', question: 'Sort the countries by coffee production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 5_000 },
  { stat: 'cocoa', title: 'Cocoa production', question: 'Sort the countries by cocoa production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 2_000 },
  { stat: 'bananas', title: 'Banana production', question: 'Sort the countries by banana production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 50_000 },
  { stat: 'wine', title: 'Wine production', question: 'Sort the countries by wine production', lowLabel: 'Least', highLabel: 'Most', format: formatTonnes, minGap: relativeGap(0.15), minValue: 10_000 },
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
  category: d.minValue !== undefined ? ('food' as const) : undefined,
  items: COUNTRIES.filter((c) => {
    const value = c.stats[d.stat];
    // Producers are often small countries, so production stats skip the well-known filter.
    return value !== undefined && value >= (d.minValue ?? 0) && (d.minValue !== undefined || isWellKnownCountry(c));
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
