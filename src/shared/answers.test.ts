import { describe, expect, it } from 'vitest';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_ENTRIES } from '../game/content/countries';
import { addUniqueSurnames, matchAnswer, normalizeAnswer, suggestAnswers } from './answers';

describe('matchAnswer', () => {
  it.each([
    ['Tyskland', 'de'],
    ['germany', 'de'],
    ['Germny', 'de'],
    ['Bosnia', 'ba'],
    ['Elfenbenskysten', 'ci'],
    ['Ivory Coast', 'ci'],
    ['Guinea', 'gn'],
    ['Guinea-Bissau', 'gw'],
    ['USA', 'us'],
    ['Storbritannia', 'gb'],
    ['UK', 'gb'],
    ['Sør-Afrika', 'za'],
    ['Østerrike', 'at'],
  ])('%s is %s', (text, code) => {
    expect(matchAnswer(text, COUNTRY_ENTRIES)).toBe(code);
  });

  it('does not accept a short typo', () => {
    expect(matchAnswer('Irak', [{ id: 'ir', names: ['Iran'] }])).toBeNull();
  });

  it('accepts unique surnames and spelling that sounds right', () => {
    const people = addUniqueSurnames([
      { id: 'mlk', names: ['Martin Luther King Jr.'] },
      { id: 'tch', names: ['Pyotr Ilyich Tchaikovsky'] },
      { id: 'fdr', names: ['Franklin D. Roosevelt'] },
      { id: 'tr', names: ['Theodore Roosevelt'] },
      { id: 'ein', names: ['Albert Einstein'] },
      { id: 'e2', names: ['Elizabeth II'] },
    ]);
    expect(matchAnswer('King', people)).toBe('mlk');
    expect(matchAnswer('Tsjaikovskij', people)).toBe('tch');
    expect(matchAnswer('Einstien', people)).toBe('ein');
    expect(matchAnswer('Albert Ainstein', people)).toBe('ein');
    expect(matchAnswer('Roosevelt', people)).toBeNull();
    expect(matchAnswer('Theodor Rosevelt', people)).toBe('tr');
    expect(people.find((p) => p.id === 'e2')!.names).toEqual(['Elizabeth II']);
  });

  it('normalizes Norwegian letters and accents', () => {
    expect(normalizeAnswer('Åland Ørsta Æ')).toBe(normalizeAnswer('aland orsta ae'));
    expect(normalizeAnswer('Côte d’Ivoire')).toBe(normalizeAnswer("cote d'ivoire"));
  });

  it('suggests only after two letters', () => {
    expect(suggestAnswers('n', ['Norway', 'Nepal'])).toEqual([]);
    expect(suggestAnswers('no', ['Norway', 'Nepal'])).toEqual(['Norway']);
  });
});

describe('country data', () => {
  it('has the expected countries and fields', () => {
    expect(COUNTRIES.length).toBeGreaterThanOrEqual(190);
    for (const c of COUNTRIES) {
      expect(c.name, c.code).toBeTruthy();
      expect(c.stats.population, c.code).toBeGreaterThan(0);
      for (const b of c.borders) expect(COUNTRY_BY_CODE.get(b)?.borders, `${c.code}->${b}`).toContain(c.code);
    }
  });

  it('every country name matches its own country', () => {
    for (const c of COUNTRIES) expect(matchAnswer(c.name, COUNTRY_ENTRIES), c.name).toBe(c.code);
  });
});
