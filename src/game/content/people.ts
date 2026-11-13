import type { Difficulty } from './countries';

export type PersonCategory = 'leader' | 'science' | 'arts' | 'explorer';

export interface Person {
  id: string;
  name: string;
  /** English Wikipedia title; its lead image is the portrait. */
  wikiTitle: string;
  category: PersonCategory;
  countryCode: string;
  difficulty: Difficulty;
  altNames: string[];
}

const DIFFICULTY_BY_LETTER: Record<string, Difficulty> = { e: 'easy', m: 'medium', h: 'hard' };

/** One person per line: name|wikiTitle|category|countryCode|e/m/h|alt names separated by commas. */
function parsePeople(text: string): Person[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [name, wikiTitle, category, countryCode, difficulty, altNames] = line.split('|');
      return {
        id: wikiTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        name,
        wikiTitle,
        category: category as PersonCategory,
        countryCode,
        difficulty: DIFFICULTY_BY_LETTER[difficulty],
        altNames: altNames ? altNames.split(',') : [],
      };
    });
}

export const PEOPLE = parsePeople(`
Napoleon|Napoleon|leader|fr|e|Napoleon Bonaparte,Bonaparte
Julius Caesar|Julius Caesar|leader|it|m|Caesar
Cleopatra|Cleopatra|leader|eg|m|
Abraham Lincoln|Abraham Lincoln|leader|us|e|Lincoln
George Washington|George Washington|leader|us|e|
Winston Churchill|Winston Churchill|leader|gb|e|Churchill
Queen Victoria|Queen Victoria|leader|gb|m|
Elizabeth I|Elizabeth I|leader|gb|h|
Elizabeth II|Elizabeth II|leader|gb|e|Queen Elizabeth
Henry VIII|Henry VIII|leader|gb|m|
Nelson Mandela|Nelson Mandela|leader|za|e|Mandela
Mahatma Gandhi|Mahatma Gandhi|leader|in|e|Gandhi
Martin Luther King Jr.|Martin Luther King Jr.|leader|us|e|Martin Luther King,MLK
John F. Kennedy|John F. Kennedy|leader|us|e|JFK,Kennedy
Franklin D. Roosevelt|Franklin D. Roosevelt|leader|us|m|FDR
Joseph Stalin|Joseph Stalin|leader|ru|m|Stalin
Vladimir Lenin|Vladimir Lenin|leader|ru|m|Lenin
Mao Zedong|Mao Zedong|leader|cn|m|Mao
Catherine the Great|Catherine the Great|leader|ru|h|
Peter the Great|Peter the Great|leader|ru|h|
Louis XIV|Louis XIV|leader|fr|h|Sun King
Otto von Bismarck|Otto von Bismarck|leader|de|h|Bismarck
Charles de Gaulle|Charles de Gaulle|leader|fr|h|De Gaulle
Fidel Castro|Fidel Castro|leader|cu|m|Castro
Che Guevara|Che Guevara|leader|ar|e|Che
Simón Bolívar|Simón Bolívar|leader|ve|h|Bolivar
Margaret Thatcher|Margaret Thatcher|leader|gb|m|Thatcher
Mikhail Gorbachev|Mikhail Gorbachev|leader|ru|m|Gorbachev
Haakon VII|Haakon VII|leader|no|m|Kong Haakon
Harald V|Harald V|leader|no|e|Kong Harald,King Harald
Gro Harlem Brundtland|Gro Harlem Brundtland|leader|no|m|Gro Brundtland
Albert Einstein|Albert Einstein|science|de|e|Einstein
Isaac Newton|Isaac Newton|science|gb|e|Newton
Marie Curie|Marie Curie|science|pl|e|Curie
Charles Darwin|Charles Darwin|science|gb|e|Darwin
Galileo Galilei|Galileo Galilei|science|it|m|Galileo
Nikola Tesla|Nikola Tesla|science|rs|m|Tesla
Thomas Edison|Thomas Edison|science|us|m|Edison
Stephen Hawking|Stephen Hawking|science|gb|e|Hawking
Ada Lovelace|Ada Lovelace|science|gb|h|
Alan Turing|Alan Turing|science|gb|m|Turing
Sigmund Freud|Sigmund Freud|science|at|m|Freud
Louis Pasteur|Louis Pasteur|science|fr|h|Pasteur
Nicolaus Copernicus|Nicolaus Copernicus|science|pl|h|Copernicus
Alexander Fleming|Alexander Fleming|science|gb|h|
Florence Nightingale|Florence Nightingale|science|gb|h|
William Shakespeare|William Shakespeare|arts|gb|e|Shakespeare
Wolfgang Amadeus Mozart|Wolfgang Amadeus Mozart|arts|at|e|Mozart
Ludwig van Beethoven|Ludwig van Beethoven|arts|de|e|Beethoven
Johann Sebastian Bach|Johann Sebastian Bach|arts|de|m|Bach
Leonardo da Vinci|Leonardo da Vinci|arts|it|e|Da Vinci,Leonardo
Michelangelo|Michelangelo|arts|it|m|
Vincent van Gogh|Vincent van Gogh|arts|nl|e|Van Gogh
Rembrandt|Rembrandt|arts|nl|h|
Pablo Picasso|Pablo Picasso|arts|es|m|Picasso
Salvador Dalí|Salvador Dalí|arts|es|m|Dali
Claude Monet|Claude Monet|arts|fr|h|Monet
Frida Kahlo|Frida Kahlo|arts|mx|m|Kahlo
Andy Warhol|Andy Warhol|arts|us|m|Warhol
Charles Dickens|Charles Dickens|arts|gb|h|Dickens
Jane Austen|Jane Austen|arts|gb|h|
Mark Twain|Mark Twain|arts|us|h|
Leo Tolstoy|Leo Tolstoy|arts|ru|h|Tolstoy
Edvard Munch|Edvard Munch|arts|no|m|Munch
Henrik Ibsen|Henrik Ibsen|arts|no|m|Ibsen
Edvard Grieg|Edvard Grieg|arts|no|m|Grieg
Knut Hamsun|Knut Hamsun|arts|no|h|Hamsun
Sonja Henie|Sonja Henie|arts|no|h|
Charlie Chaplin|Charlie Chaplin|arts|gb|e|Chaplin
Marilyn Monroe|Marilyn Monroe|arts|us|e|
Elvis Presley|Elvis Presley|arts|us|e|Elvis
John Lennon|John Lennon|arts|gb|e|Lennon
Freddie Mercury|Freddie Mercury|arts|gb|e|
Michael Jackson|Michael Jackson|arts|us|e|
Christopher Columbus|Christopher Columbus|explorer|it|m|Columbus
Marco Polo|Marco Polo|explorer|it|h|
Ferdinand Magellan|Ferdinand Magellan|explorer|pt|h|Magellan
Vasco da Gama|Vasco da Gama|explorer|pt|h|
James Cook|James Cook|explorer|gb|h|Captain Cook
Leif Erikson|Leif Erikson|explorer|is|h|Leiv Eiriksson
Roald Amundsen|Roald Amundsen|explorer|no|m|Amundsen
Fridtjof Nansen|Fridtjof Nansen|explorer|no|m|Nansen
Thor Heyerdahl|Thor Heyerdahl|explorer|no|m|Heyerdahl
Ernest Shackleton|Ernest Shackleton|explorer|ie|h|Shackleton
Amelia Earhart|Amelia Earhart|explorer|us|m|
Neil Armstrong|Neil Armstrong|explorer|us|e|
Yuri Gagarin|Yuri Gagarin|explorer|ru|m|Gagarin
`);
