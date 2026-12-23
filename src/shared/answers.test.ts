import { describe, expect, it } from 'vitest';
import { COUNTRIES, COUNTRY_BY_CODE, COUNTRY_ENTRIES } from '../game/content/countries';
import { addUniqueSurnames, matchAnswer, normalizeAnswer, suggestAnswers } from './answers';
import { CLUE_TOPICS } from '../game/content/clues';
import { POINTLESS_TOPICS } from '../game/content/pointless';
import { TOP10_LISTS } from '../game/content/top10';
import { addNorwegianAnswerAliases } from '../game/content/norwegian';
import { translateGameText, translatePublicGame } from './i18n';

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
    ['US states by letter', 'Amerikanske stater etter bokstav'],
    ['Capitals by letter', 'Hovedsteder etter bokstav'],
    ['New board', 'Nytt brett'],
    ['Sport and power', 'Sport og makt'],
    ['Power', 'Makt'],
    ['Play', 'Spill'],
    ['Capitals', 'Hovedsteder'],
    ['World', 'Verden'],
    ['Hard flags', 'Vanskelige flagg'],
    ['Norwegian municipality populations', 'Folketall i norske kommuner'],
    ['Name the artist: 1970s', 'Hvem er artisten? 1970-tallet'],
    ['In the G20', 'Medlem av G20'],
    ['English is official', 'Engelsk er offisielt språk'],
    ['Starts with G', 'Begynner med G'],
    ['Spot on', 'Midt i blinken'],
    ['Pointless!', 'Sjeldent svar!'],
    ['Most round wins', 'Flest rundeseire'],
    ['At least 2 players are needed', 'Det trengs minst 2 spillere'],
    ['1 round won', '1 runde vunnet'],
    ['3 rounds won', '3 runder vunnet'],
    ['Kari gets the point', 'Kari får poenget'],
    ['"Next" is not on the list', '"Next" er ikke på listen'],
    ['Germany does not border Norway', 'Tyskland grenser ikke til Norge'],
    ['"Next" does not border Norway', '"Next" grenser ikke til Norge'],
    ['Could have been Germany, Norway', 'Kunne vært Tyskland, Norge'],
    ['Germany is a mine', 'Tyskland er en mine'],
    ['Spot on: Germany', 'Midt i blinken: Tyskland'],
    ['10 km from Norway', '10 km fra Norge'],
    ['Guessed 2 for "Next" (answer: 3)', 'Gjettet 2 på «Next» (svar: 3)'],
    ['753 BC', '753 f.Kr.'],
    ['80.5 years', '80.5 år'],
    ['3 neighbours', '3 naboland'],
    ['150 km/h (approx.)', '150 km/t (ca.)'],
    ['Bids 3', 'Byr 3'],
    ['Where is Stonehenge?', 'Hvor ligger Stonehenge?'],
    ['Where is Statue of Liberty?', 'Hvor ligger Frihetsgudinnen?'],
    ['Where is Rome, Italy?', 'Hvor ligger Roma, Italia?'],
    ['Where is Lake Superior?', 'Hvor ligger Øvresjøen?'],
    ['Where is Anchorage?', 'Hvor ligger Anchorage?'],
    ['Where did the Titanic sink?', 'Hvor sank Titanic?'],
  ])('uses reviewed game terminology for %s', (source, expected) => {
    expect(translateGameText(source, 'nb')).toBe(expected);
    expect(translateGameText(source, 'en')).toBe(source);
  });

  it('translates display text without changing player names, IDs or submitted answers', () => {
    const original = { modeId: 'nameIt', players: [{ id: 'Next', name: 'Next' }], question: 'Which country has this flag?', reveal: { answer: 'Next', answers: { player: { text: 'Next', correct: false } } } };
    const localized = translatePublicGame(original, 'nb');
    expect(localized.question).toBe('Hvilket land har dette flagget?');
    expect(localized.players).toEqual(original.players);
    expect(localized.modeId).toBe('nameIt');
    expect(localized.reveal.answers.player.text).toBe('Next');
    expect(original.question).toBe('Which country has this flag?');
    expect(translatePublicGame(original, 'en')).toBe(original);
    expect(translateGameText(' Next ', 'nb')).toBe(' Neste ');
    expect(translateGameText('Start game', 'en')).toBe('Start game');
  });

  it('translates results units without changing scores', () => {
    const original = { metricLabel: 'squares claimed', entries: [{ playerId: 'Next', metric: 3, points: 5 }] };
    const translated = translatePublicGame(original, 'nb');
    expect(translated.metricLabel).toBe('ruter fylt');
    expect(translated.entries).toEqual(original.entries);
  });

  it('localizes compound map labels in prompts and reveals', () => {
    const original = { kind: 'mapPin', prompt: 'Rome, Italy', question: 'Where is Rome, Italy?', reveal: { label: 'Rome, Italy' } };
    const localized = translatePublicGame(original, 'nb');
    expect(localized.prompt).toBe('Roma, Italia');
    expect(localized.question).toBe('Hvor ligger Roma, Italia?');
    expect(localized.reveal.label).toBe('Roma, Italia');
  });

  it('translates formatted round values without translating arbitrary text as a number', () => {
    const original = { line: [{ label: 'Germany', display: '80.5 years' }, { label: 'Rome', display: '753 BC' }], answer: 'in 80 years' };
    const translated = translatePublicGame(original, 'nb');
    expect(translated.line.map((item) => item.display)).toEqual(['80.5 år', '753 f.Kr.']);
    expect(translated.answer).toBe('in 80 years');
  });

  it('keeps song names and artist credits unchanged while translating music questions', () => {
    const original = { kind: 'nameIt', question: 'What is this song called?', prompt: { text: '', audioId: '123' }, reveal: { answer: 'Hello – Adele', answers: { player: { text: 'Hello', correct: true } } } };
    const localized = translatePublicGame(original, 'nb');
    expect(localized.question).not.toBe(original.question);
    expect(localized.reveal.answer).toBe('Hello – Adele');
    expect(localized.reveal.answers.player.text).toBe('Hello');
  });

  it('translates variable text while keeping the inserted values intact', () => {
    expect(translateGameText('Fill the grid · 9 turns each', 'nb')).toBe('Fyll rutenettet · 9 turer hver');
    expect(translateGameText('Fill the grid · 1 turn each', 'nb')).toBe('Fyll rutenettet · 1 tur hver');
    expect(translateGameText('Geobox', 'nb')).toBe('Geobox');
    expect(translateGameText('Fox', 'nb')).toBe('Rev');
    expect(translateGameText('Question 2 / 5', 'nb')).toBe('Spørsmål 2 / 5');
    expect(translateGameText('3 pts', 'nb')).toBe('3 poeng');
    expect(translateGameText('Question 2 / 5', 'en')).toBe('Question 2 / 5');
  });

  it('preserves submitted text in non-boolean answer records too', () => {
    const original = { reveal: { answers: { player: { text: 'Next', label: 'Germany', points: 1 } } } };
    const translated = translatePublicGame(original, 'nb');
    expect(translated.reveal.answers.player.text).toBe('Next');
    expect(translated.reveal.answers.player.label).toBe('Tyskland');
  });

  it('translates clue arrays and preserves player answers in clue and picture reveals', () => {
    const original = {
      kind: 'blur',
      question: 'Which country is this?',
      clues: [{ kind: 'text', text: 'Its capital is Oslo' }, { kind: 'text', text: 'The Statue of Liberty is here' }],
      reveal: { answer: 'Germany', results: { player: { text: 'Next', correct: false, step: 0, points: 0 } } },
    };
    const translated = translatePublicGame(original, 'nb');
    expect(translated.clues.map((clue) => clue.text)).toEqual(['Hovedstaden er Oslo', 'Her står Frihetsgudinnen']);
    expect(translated.reveal.answer).toBe('Tyskland');
    expect(translated.reveal.results.player.text).toBe('Next');
    expect(translatePublicGame(original, 'en')).toBe(original);
  });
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
