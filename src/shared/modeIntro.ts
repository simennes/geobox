import type { ModeId } from './types';

export const MODE_INTRO_TIPS: Partial<Record<ModeId, string>> = {
  ranking: 'Place the item between the values where it belongs.',
  timeline: 'Place the event between older and newer events.',
  nameIt: 'All answers are revealed together; each correct answer counts.',
  pickUntilWrong: 'More than one player may pick the same option.',
  higherLower: 'Compare the next item with the previous one.',
  closestGuess: 'Earn a point for each player whose guess is further away.',
  listRace: 'Each answer can only be used once.',
  letterChallenge: 'The letter rule follows the game language.',
  neighbourChain: 'Each new country must border the last one and not have been used.',
  grid: 'Your country must match both the row and the column.',
  mapPin: 'Tap the map to place your pin; a closer pin earns more points.',
  findOnMap: 'Everyone searches for the same place.',
  minefield: 'Countries already revealed cannot be selected again.',
  pointless: '0% is best; answers outside the list earn no points.',
  top10: 'Already revealed answers cannot be used again.',
};
