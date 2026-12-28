import type { Difficulty } from '../shared/types';
import { COUNTRIES, COUNTRY_BY_CODE, isWellKnownCountry } from './content/countries';

const RANK: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

/** Per mode, the topics open on Easy and those Medium adds. Every other topic is Hard only. */
const TOPIC_LEVELS: Record<string, { easy: string; medium: string }> = {
  ranking: {
    easy: 'stat-population stat-area stat-temperature animalSpeeds animalWeights cities tallBuildings spaceBodies norwegianTowns',
    medium: 'stat-populationDensity stat-lifeExpectancy stat-heightMen stat-coffee stat-wine stat-happiness stat-coastline rivers lakes islands mountains norwegianMountains latitude distanceFromOslo neighbourCount usStates surnames womensNames mensNames deserts waterfalls seas carBrands stadiums',
  },
  timeline: {
    easy: 'history inventions space olympics sports films videoGames songs-all',
    medium: 'science norwegianHistory buildings wars eurovision music digital disasters bandsFormed footballClubs books artAndBooks explorers songs-old songs-new songs-recent',
  },
  nameIt: {
    easy: 'flags flags-europe landmarks capitals capitalToCountry dishes people carBrands songArtist-all songTitle-all songArtist-pop songTitle-pop songArtist-90s songTitle-90s songArtist-00s songTitle-00s songArtist-10s songTitle-10s songArtist-20s songTitle-20s songArtist-no songTitle-no',
    medium: 'flags-asia flags-africa flags-americas silhouettes landmarkCities site-heritage site-castles site-parks dogBreeds anthems domains municipalityCounty people-leader people-science people-arts people-europe people-americas people-norway songArtist-60s songTitle-60s songArtist-70s songTitle-70s songArtist-80s songTitle-80s songArtist-rock songTitle-rock songArtist-dance songTitle-dance songArtist-hiphop songTitle-hiphop songArtist-rnb songTitle-rnb songArtist-se songTitle-se songArtist-gb songTitle-gb songArtist-us songTitle-us',
  },
  pickUntilWrong: {
    easy: 'eu monarchy summerOlympics worldCup eurovision spanish',
    medium: 'neighbours nato schengen euro nuclear g20 landlocked french arabic',
  },
  closestGuess: {
    easy: 'heights distances prices speeds norway filmsYears songYear-all songYear-pop',
    medium: 'counts years populations extremes sports norwegianNames norwayCounts videoGamesYears bandsFormedYears footballClubsYears bigMacPrice countryLife countryTable songYear-rock songYear-dance songYear-hiphop songYear-rnb songYear-no songYear-se songYear-gb songYear-us',
  },
  listRace: {
    easy: 'europe southAmerica northAmerica europeanCapitals',
    medium: 'asia eu nato euro monarchy landlocked spanish usStates norwegianCounties southAmericaCapitals',
  },
  bidProve: {
    easy: 'europe southAmerica northAmerica europeanCapitals countryLetter',
    medium: 'asia eu nato euro monarchy landlocked spanish usStates norwegianCounties southAmericaCapitals capitalLetter endsInIa severalWords doubleLetter',
  },
  letterChallenge: {
    easy: 'countryLetter',
    medium: 'capitalLetter endsInIa severalWords doubleLetter',
  },
  grid: {
    easy: 'general continents europe',
    medium: 'africa asia americas clubs languages letters sportAndPower landAndBorders',
  },
  mapPin: {
    easy: 'europeanCapitals worldCapitals worldCities landmarks norway',
    medium: 'usCities mountains islands norwegianTowns norwegianLandmarks sportsVenues historicEvents castles',
  },
  findOnMap: {
    easy: 'europe world europeanCapitals',
    medium: 'africa asia americas capitals usStates',
  },
  minefield: {
    easy: 'eu-europe nato-europe spanish-americas',
    medium: 'euro-europe monarchy-europe eurovision-europe worldCup-world g20-world french-africa english-africa arabic-world schengen-europe',
  },
  top10: {
    easy: 'population area europePopulation europeArea cities buildings languages films carBrands boys2025 girls2025',
    medium: 'asiaPopulation asiaArea africaArea americasPopulation americasArea euPopulation smallest leastPopulous smallestEurope lifeExpectancy density tallest coffee wine happiest tourism highestPoints coastline europeCoastline europeWarmest oil mountains rivers lakes islands usStatePopulation usStateArea moons air surnames womensNames mensNames girls2000 boys2000 norwegianMunicipalities',
  },
  clueLadder: {
    easy: 'countries countries-europe animals food films cities',
    medium: 'people sportStars musicians inventions norway countries-asia countries-americas',
  },
  whereWhen: {
    easy: 'modernHistory since1945 sport culture norway',
    medium: 'discovery disasters',
  },
};

const LEVEL_BY_TOPIC = new Map(
  Object.entries(TOPIC_LEVELS).flatMap(([modeId, levels]) =>
    (['easy', 'medium'] as const).flatMap((level) => levels[level].split(' ').map((topicId) => [`${modeId}/${topicId}`, level] as const)),
  ),
);

export const LEVELLED_TOPIC_KEYS = [...LEVEL_BY_TOPIC.keys()];

export const isTopicWithinDifficulty = (modeId: string, topicId: string, difficulty: Difficulty = 'hard'): boolean =>
  RANK[LEVEL_BY_TOPIC.get(`${modeId}/${topicId}`) ?? 'hard'] <= RANK[difficulty];

/** Countries nearly everyone knows; population alone would count DR Congo as easier than Iceland. */
const FAMOUS_COUNTRIES = new Set(
  'ar at au be br ca ch cl cn co cu cz de dk eg es fi fr gb gr hr hu id ie il in is it jm jp ke kr ma mx ng nl no nz pe ph pk pl pt ro ru sa se th tr ua us vn za'.split(' '),
);
const CODE_BY_NAME = new Map(COUNTRIES.map((c) => [c.name, c.code]));

/** How hard a country is to recognise, by code or English name; undefined for anything else. */
export function getCountryLevel(codeOrName: string): Difficulty | undefined {
  const country = COUNTRY_BY_CODE.get(CODE_BY_NAME.get(codeOrName) ?? codeOrName);
  if (!country) return undefined;
  if (FAMOUS_COUNTRIES.has(country.code)) return 'easy';
  return isWellKnownCountry(country) ? 'medium' : 'hard';
}

/** Levels items listed from best to least known. */
export const getFameLevel = (index: number, count: number): Difficulty => (index < count * 0.35 ? 'easy' : index < count * 0.65 ? 'medium' : 'hard');

/** Drops items above the difficulty, taking the next level back in if too few would be left. Unlevelled items always stay. */
export function withinDifficulty<T>(items: T[], getLevel: (item: T) => Difficulty | undefined, difficulty: Difficulty = 'hard', needed: number): T[] {
  for (let max = RANK[difficulty]; max < RANK.hard; max++) {
    const allowed = items.filter((item) => RANK[getLevel(item) ?? 'easy'] <= max);
    if (allowed.length >= needed) return allowed;
  }
  return items;
}
