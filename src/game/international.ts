/** Content that mostly only people in Norway know; International mode leaves it out. */
const NORWEGIAN_TOPICS: Record<string, string[]> = {
  ranking: ['distanceFromOslo', 'norwegianMountains', 'norwegianTowns', 'surnames', 'womensNames', 'mensNames', 'carBrands', 'municipalityArea', 'cabins'],
  timeline: ['norwegianHistory', 'norwegianInventions'],
  nameIt: ['municipalityCounty', 'songArtist-no', 'songTitle-no', 'people-norway'],
  closestGuess: ['norway', 'norwegianNames', 'norwayCounts', 'songYear-no'],
  listRace: ['norwegianCounties'],
  bidProve: ['norwegianCounties'],
  mapPin: ['norway', 'norwegianTowns', 'norwegianLandmarks', 'norwegianIslands', 'norwegianLakes', 'norwegianFjords'],
  clueLadder: ['norway'],
  whereWhen: ['norway'],
  top10: ['norwegianMunicipalities', 'surnames', 'womensNames', 'mensNames', 'girls1950', 'boys1950', 'girls1980', 'boys1980', 'girls2000', 'boys2000', 'girls2025', 'boys2025', 'carBrands', 'municipalityArea', 'cabins', 'moose'],
};

const NORWEGIAN_TEXT = /Norw|Oslo|Bergen|Trondheim|Stavanger|Tromsø|Sognefjord|Galdhøpiggen|Glomma|Lærdal|Hurtigruten|Kartverket|Christiania|Lillehammer|Holmenkollen|Bobbysocks|Preikestolen|Trolltunga|Akershus|Bryggen|Urnes|Røros|Nidaros|Jotunheimen|Mjøsa|Hardanger|Jostedal|Rondane|Femunden|Vøringsfossen|Eidsvoll|Stiklestad|Hafrsfjord|Lindesnes|Fårikål|Brunost|Bjørgen|Warholm|Klæbo|Dæhlie|Ekofisk|Birkebein|Flåm|Alexander Kielland|Kringen/;

export const isNorwegianTopic = (modeId: string, topicId: string): boolean => NORWEGIAN_TOPICS[modeId]?.includes(topicId) ?? false;

/**
 * Drops the Norwegian entries from a mixed list, unless too few would be left.
 * An entry's own `norwegian` flag wins over what its text mentions.
 */
export function withoutNorwegian<T extends object>(items: T[], getText: (item: T) => string, international: boolean | undefined, needed: number): T[] {
  if (!international) return items;
  const rest = items.filter((item) => !((item as { norwegian?: boolean }).norwegian ?? NORWEGIAN_TEXT.test(getText(item))));
  return rest.length >= needed ? rest : items;
}

export const NORWEGIAN_TOPIC_KEYS = Object.entries(NORWEGIAN_TOPICS).flatMap(([modeId, ids]) => ids.map((id) => `${modeId}/${id}`));
