import type { CategoryId, Difficulty } from '../../shared/types';

export interface ClosestQuestion {
  /** Set where the text alone does not show whether International mode should skip it. */
  norwegian?: boolean;
  prompt: string;
  answer: number;
  unit: string;
  audioId?: string;
  level?: Difficulty;
}

export interface ClosestTopic {
  id: string;
  title: string;
  category?: CategoryId;
  theme?: string;
  questions: ClosestQuestion[];
}

function parseQuestions(text: string): ClosestQuestion[] {
  return text
    .trim()
    .split('\n')
    .map((line) => {
      const [prompt, answer, unit] = line.split('|').map((s) => s.trim());
      return { prompt, answer: Number(answer), unit: unit ?? '' };
    });
}

export const CLOSEST_TOPICS: ClosestTopic[] = [
  {
    id: 'heights',
    title: 'Heights and depths',
    questions: parseQuestions(`
      How tall is Mount Everest?|8849|m
      How tall is the Eiffel Tower?|330|m
      How tall is Burj Khalifa?|828|m
      How deep is the Mariana Trench?|10935|m
      How tall is Galdhøpiggen?|2469|m
      How deep is Sognefjorden at its deepest?|1308|m
      How tall is Angel Falls, the highest waterfall?|979|m
      What is the average depth of the oceans?|3688|m
      How tall is the Statue of Liberty, including the pedestal?|93|m
      How tall is Kilimanjaro?|5895|m
      How tall is Mont Blanc?|4806|m
      How tall is Mount Fuji?|3776|m
      How tall is the CN Tower in Toronto?|553|m
      How tall is The Shard in London?|310|m
      How tall is the Great Pyramid of Giza today?|139|m
      How tall is Elizabeth Tower, home of Big Ben?|96|m
      How deep is Lake Baikal, the world's deepest lake?|1642|m
    `),
  },
  {
    id: 'distances',
    title: 'Distances and lengths',
    questions: parseQuestions(`
      How far is it from Oslo to Bergen in a straight line?|305|km
      How far is it from Oslo to New York in a straight line?|5920|km
      How long is the Nile?|6650|km
      How long is Sognefjorden?|205|km
      How long is the Equator?|40075|km
      How far is the Moon from Earth on average?|384400|km
      How long is the Great Wall of China, all sections included?|21196|km
      How long is mainland Norway from north to south in a straight line?|1752|km
      How long is the Channel Tunnel?|50|km
      How long is the Lærdal Tunnel, the world's longest road tunnel?|24.5|km
      What is the diameter of the Earth?|12742|km
      How long is the Amazon River?|6400|km
      How long is the Trans-Siberian Railway?|9289|km
      How long is the Suez Canal?|193|km
      How long is the Panama Canal?|82|km
      How long is the Great Barrier Reef?|2300|km
      How long is a table tennis table?|2.74|m
      How wide is a football goal?|7.32|m
    `),
  },
  {
    id: 'counts',
    title: 'How many?',
    questions: parseQuestions(`
      How many countries are there in Africa?|54|countries
      How many municipalities does Norway have (2024)?|357|municipalities
      How many countries border China?|14|countries
      How many time zones does Russia have?|11|time zones
      How many lakes does Finland have (larger than 5 ares)?|187888|lakes
      How many islands and islets does Norway have, according to Kartverket?|239057|islands
      How many official languages does South Africa have?|12|languages
      How many member states does the UN have?|193|countries
      How many countries use the euro as their official currency (EU members)?|21|countries
      How many countries does the Danube flow through?|10|countries
      How many bones does an adult human have?|206|bones
      How many keys does a standard piano have?|88|keys
      How many elements are there in the periodic table?|118|elements
      How many countries are there in South America?|12|countries
      How many countries border Germany?|9|countries
      How many holes are played in a standard round of golf?|18|holes
    `),
  },
  {
    id: 'years',
    title: 'What year?',
    questions: parseQuestions(`
      In what year was the Eiffel Tower completed?|1889|
      In what year did Roald Amundsen reach the South Pole?|1911|
      In what year did Norway first win Eurovision?|1985|
      In what year were euro notes and coins introduced?|2002|
      In what year did Norway's union with Sweden end?|1905|
      In what year did the Titanic sink?|1912|
      In what year did Iceland become an independent republic?|1944|
      In what year was the Panama Canal opened?|1914|
      In what year did the first person reach the summit of Mount Everest?|1953|
      In what year did Oslo first host the Winter Olympics?|1952|
      In what year did the Berlin Wall fall?|1989|
      In what year were the first Nobel Prizes awarded?|1901|
      In what year was Google founded?|1998|
      In what year was the first Tour de France held?|1903|
      In what year was oil discovered at Ekofisk in the North Sea?|1969|
      In what year did the Bergen Line between Oslo and Bergen open?|1909|
    `),
  },
  {
    id: 'populations',
    title: 'Populations',
    questions: parseQuestions(`
      How many people live in Norway (2025), in millions?|5.6|million
      How many people live in Iceland (2025)?|390000|people
      How many people live in China, in billions?|1.41|billion
      How many people live in the Tokyo urban area, in millions?|37|million
      How many people live in Oslo municipality (2025)?|717000|people
      How many people live on Earth (2025), in billions?|8.2|billion
      How many people live in Greenland?|56000|people
      How many people live on Svalbard?|2500|people
      How many people live in Australia, in millions?|27|million
      How many people live in Nigeria, in millions?|230|million
      How many people live in Sweden, in millions?|10.6|million
      How many people live in the United States, in millions?|342|million
      How many people live in India, in billions?|1.46|billion
      How many people live in Japan, in millions?|123|million
      How many people live in the Faroe Islands?|55000|people
      How many people live in Liechtenstein?|41000|people
    `),
  },
  {
    id: 'extremes',
    title: 'Extremes and areas',
    questions: parseQuestions(`
      What is the highest temperature ever recorded on Earth?|56.7|°C
      What is the lowest temperature ever recorded on Earth?|-89.2|°C
      What is the area of Russia, in million km²?|17.1|million km²
      What is the area of mainland Norway?|323802|km²
      What is the area of Lake Mjøsa?|365|km²
      What is the coldest temperature ever recorded in Norway?|-51.4|°C
      What is the area of Greenland, in million km²?|2.17|million km²
      What is the area of Vatican City?|0.49|km²
      What is the area of Australia, in million km²?|7.69|million km²
      What is the area of the Sahara, in million km²?|9.2|million km²
      What is the highest temperature ever recorded in Norway?|35.6|°C
      At what temperature does gold melt?|1064|°C
      At what temperature does iron melt?|1538|°C
    `),
  },
  {
    id: 'speeds',
    title: 'Speeds and times',
    questions: parseQuestions(`
      How fast does sound travel in air at 20 °C?|343|m/s
      How long does sunlight take to reach Earth?|8.3|minutes
      How fast does the International Space Station travel?|27600|km/h
      How many days does the classic Hurtigruten round trip from Bergen to Kirkenes and back take?|12|days
      How many days does it take Earth to orbit the Sun?|365.25|days
      How fast does light travel, in km per second?|299792|km/s
      How long is a day on Mars?|24.6|hours
      How fast does the ground at the Equator move as Earth rotates?|1670|km/h
      How long does light from the Moon take to reach Earth?|1.3|seconds
      How long does Venus take to spin once around its own axis?|243|days
      How long does Jupiter take to orbit the Sun?|11.9|years
    `),
  },
  {
    id: 'norway',
    title: 'Norway in numbers',
    questions: parseQuestions(`
      How long is Norway's coastline, counting fjords and islands?|100915|km
      How deep is Hornindalsvatnet, the deepest lake in Europe?|514|m
      How long is Glomma, Norway's longest river?|621|km
      How many counties does Norway have (2024)?|15|counties
      How long is the Atlantic Ocean Road?|8.3|km
      How high above the fjord is Preikestolen?|604|m
      How far is Longyearbyen from the North Pole?|1300|km
      How high above the fjord is Kjeragbolten?|984|m
    `),
  },
  {
    id: 'prices',
    title: 'Prices and deals',
    questions: parseQuestions(`
      How much did the US pay France for the Louisiana Purchase in 1803?|15|million dollars
      How much did the US pay Russia for Alaska in 1867?|7.2|million dollars
      What did Leonardo da Vinci's Salvator Mundi sell for in 2017?|450|million dollars
      What did the first iPhone (4 GB) cost at launch in 2007?|499|dollars
      How much is a Nobel Prize worth (2024)?|11|million SEK
      How much did Elon Musk pay for Twitter in 2022?|44|billion dollars
      How much did Facebook pay for WhatsApp in 2014?|19|billion dollars
      How much did Disney pay for Lucasfilm in 2012?|4.05|billion dollars
      How much did Google pay for YouTube in 2006?|1.65|billion dollars
      How much did Disney pay for Marvel in 2009?|4|billion dollars
      How much did Microsoft pay for LinkedIn in 2016?|26.2|billion dollars
      What did the film Titanic (1997) cost to make?|200|million dollars
      How much has the film Avatar (2009) earned at cinemas worldwide?|2.9|billion dollars
    `),
  },
  {
    id: 'sports',
    title: 'Sports records',
    questions: parseQuestions(`
      What is Usain Bolt's 100 m world record?|9.58|seconds
      How long is a marathon?|42.195|km
      What is the men's high jump world record?|2.45|m
      What is the men's long jump world record?|8.95|m
      What is Karsten Warholm's 400 m hurdles world record?|45.94|seconds
      How many Olympic medals did Michael Phelps win?|28|medals
      How many Winter Olympic medals did Marit Bjørgen win?|15|medals
      How many Winter Olympic medals did Ole Einar Bjørndalen win?|13|medals
      How many medals did Norway win at the 2022 Winter Olympics?|37|medals
      How high is a basketball hoop?|3.05|m
      How long is an Olympic swimming pool?|50|m
      How many Olympic medals had Johannes Høsflot Klæbo won after the 2026 Winter Games?|13|medals
      How long is the Birkebeiner ski race?|54|km
    `),
  },
];
