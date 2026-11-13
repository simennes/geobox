import { describe, expect, it } from 'vitest';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_ENTRIES } from '../game/content/countries';
import { addUniqueSurnames, matchAnswer, normalizeAnswer, suggestAnswers } from './answers';
import { CLUE_TOPICS } from '../game/content/clues';
import { POINTLESS_TOPICS } from '../game/content/pointless';
import { TOP10_LISTS } from '../game/content/top10';
import { addNorwegianAnswerAliases } from '../game/content/norwegian';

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

  it('waits for three typed letters when requested', () => {
    expect(suggestAnswers('a', ['Albania', 'Algeria'], 5, 3)).toEqual([]);
    expect(suggestAnswers('al', ['Albania', 'Algeria'], 5, 3)).toEqual([]);
    expect(suggestAnswers('a 1', ['Albania'], 5, 3)).toEqual([]);
    expect(suggestAnswers('alb', ['Albania', 'Algeria'], 5, 3)).toEqual(['Albania']);
    expect(suggestAnswers('tys', ['Germany', 'Tyskland'], 5, 3)).toEqual(['Tyskland']);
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

  it('accepts every Norwegian country name', () => {
    for (const country of COUNTRIES.filter((entry) => entry.nameNb)) expect(matchAnswer(country.nameNb, COUNTRY_ENTRIES), country.nameNb).toBe(country.code);
  });
});

describe('Norwegian typed answers', () => {
  it.each([
    ['animals', 'sjiraff', 'Giraffe'],
    ['animals', 'løve', 'Lion'],
    ['animals', 'nebbdyr', 'Platypus'],
    ['animals', 'blåhval', 'Blue whale'],
    ['food', 'sjokolade', 'Chocolate'],
    ['food', 'kaffe', 'Coffee'],
    ['food', 'vafler', 'Waffle'],
    ['food', 'saltkringle', 'Pretzel'],
    ['elements', 'jern', 'Iron'],
    ['elements', 'kvikksølv', 'Mercury'],
    ['elements', 'oksygen', 'Oxygen'],
    ['cities', 'Kairo', 'Cairo'],
    ['inventions', 'trykkpresse', 'Printing press'],
  ])('%s accepts %s', (topicId, input, answerId) => {
    const topic = CLUE_TOPICS.find((entry) => entry.id === topicId)!;
    expect(matchAnswer(input, topic.universe)).toBe(answerId);
  });

  it.each([
    ['wildCats', 'snøleopard', 'Snow leopard'],
    ['wildCats', 'gaupe', 'Eurasian lynx'],
    ['penguins', 'keiserpingvin', 'Emperor penguin'],
    ['penguins', 'kongepingvin', 'King penguin'],
    ['penguins', 'bøylepingvin', 'Gentoo penguin'],
    ['bears', 'brunbjørn', 'Brown bear'],
    ['bears', 'leppebjørn', 'Sloth bear'],
    ['bears', 'brillebjørn', 'Spectacled bear'],
    ['elements', 'natrium', 'Sodium'],
  ])('%s species/list accepts %s', (questionId, input, answerId) => {
    const question = POINTLESS_TOPICS.flatMap((topic) => topic.questions).find((entry) => entry.id === questionId)!;
    expect(matchAnswer(input, question.answers)).toBe(answerId);
  });

  it('uses Norwegian aliases in top-ten typed lists too', () => {
    const list = TOP10_LISTS.find((entry) => entry.id === 'firstElements')!;
    expect(matchAnswer('karbon', list.universe)).toBe('Carbon');
    expect(matchAnswer('oksygen', list.universe)).toBe('Oxygen');
  });

  it('keeps planet and element translations separate', () => {
    const entry = [{ id: 'mercury', names: ['Mercury'] }];
    expect(matchAnswer('Merkur', addNorwegianAnswerAliases(entry, 'planets'))).toBe('mercury');
    expect(matchAnswer('Kvikksølv', addNorwegianAnswerAliases(entry, 'planets'))).toBeNull();
    expect(matchAnswer('Kvikksølv', addNorwegianAnswerAliases(entry, 'elements'))).toBe('mercury');
    expect(addNorwegianAnswerAliases(entry, 'elements')[0].names).not.toContain('Merkur');
    expect(addNorwegianAnswerAliases(entry, 'planets')[0].names).not.toContain('Kvikksølv');
  });

  it('does not add ambiguous translations to different answers', () => {
    const entries = addNorwegianAnswerAliases([
      { id: 'navicular', names: ['Navicular'] },
      { id: 'scaphoid', names: ['Scaphoid'] },
    ], 'bones');
    expect(entries.every((entry) => !entry.names.includes('Båtbein'))).toBe(true);
    expect(matchAnswer('Båtbein', entries)).toBeNull();
  });
});
