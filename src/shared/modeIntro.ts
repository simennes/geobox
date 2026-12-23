import type { ModeId } from './types';

export const MODE_INTRO_TIPS: Partial<Record<ModeId, string>> = {
  ranking: 'Place the item between the values where it belongs.',
  timeline: 'Place the event between older and newer events.',
  nameIt: 'All answers are revealed together; each correct answer counts.',
  pickUntilWrong: 'More than one player may pick the same option.',
  closestGuess: 'Earn a point for each player whose guess is further away.',
  listRace: 'Each answer can only be used once.',
  letterChallenge: 'The letter rule follows the game language.',
  grid: 'Match both the row and the column. Each country can only be used once.',
  mapPin: 'Tap the map to place your pin; a closer pin earns more points.',
  findOnMap: 'Everyone searches for the same place.',
  minefield: 'Countries already revealed cannot be selected again.',
  pointless: '0% is best; answers outside the list earn no points.',
  top10: 'Already revealed answers cannot be used again.',
  clueLadder: 'Every clue makes it easier, but costs a point.',
  whereWhen: 'The place and the year are scored separately, so guess both.',
  bidProve: 'Bid too high and everyone else gets a point.',
};
