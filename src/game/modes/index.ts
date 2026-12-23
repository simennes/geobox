import type { ModeId } from '../../shared/types';
import type { Mode } from '../mode';
import { bidProveMode } from './bidProve';
import { clueLadderMode } from './blurReveal';
import { closestGuessMode } from './closestGuess';
import { gridMode } from './grid';
import { rankingMode, timelineMode } from './line';
import { listRaceMode, letterChallengeMode } from './listRace';
import { findOnMapMode, mapPinMode, minefieldMode } from './map';
import { nameItMode } from './nameIt';
import { pickUntilWrongMode } from './pickUntilWrong';
import { top10Mode } from './top10';
import { whereWhenMode } from './whereWhen';

// Pointless (./pointless) is switched off until it has been improved; add pointlessMode back here to re-enable it.
export const MODES: Mode[] = [
  rankingMode,
  timelineMode,
  nameItMode,
  pickUntilWrongMode,
  closestGuessMode,
  listRaceMode,
  letterChallengeMode,
  gridMode,
  mapPinMode,
  findOnMapMode,
  minefieldMode,
  top10Mode,
  clueLadderMode,
  whereWhenMode,
  bidProveMode,
];

export const MODE_BY_ID = new Map<ModeId, Mode>(MODES.map((m) => [m.id, m]));
