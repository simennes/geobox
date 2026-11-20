import type { ModeId } from '../../shared/types';
import type { Mode } from '../mode';
import { closestGuessMode } from './closestGuess';
import { gridMode } from './grid';
import { higherLowerMode } from './higherLower';
import { rankingMode, timelineMode } from './line';
import { listRaceMode, letterChallengeMode } from './listRace';
import { findOnMapMode, mapPinMode, minefieldMode } from './map';
import { nameItMode } from './nameIt';
import { neighbourChainMode } from './neighbourChain';
import { pickUntilWrongMode } from './pickUntilWrong';
import { pointlessMode } from './pointless';
import { top10Mode } from './top10';

export const MODES: Mode[] = [
  rankingMode,
  timelineMode,
  nameItMode,
  pickUntilWrongMode,
  higherLowerMode,
  closestGuessMode,
  listRaceMode,
  letterChallengeMode,
  neighbourChainMode,
  gridMode,
  mapPinMode,
  findOnMapMode,
  minefieldMode,
  pointlessMode,
  top10Mode,
];

export const MODE_BY_ID = new Map<ModeId, Mode>(MODES.map((m) => [m.id, m]));
