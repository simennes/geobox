import type { PlayerAction } from '../shared/events';
import type { Appeal, Award, CategoryId, Difficulty, ModeId, RoundView } from '../shared/types';
import type { Rng } from './util';
import type { GameLanguage } from '../shared/i18n';

/** A candidate for a game-end award; the highest score per title wins. */
export interface Highlight extends Award {
  score: number;
}

export interface StartContext {
  playerIds: string[];
  rng: Rng;
  now: number;
  turnSeconds: number;
  language?: GameLanguage;
  /** Leave out content that mostly only people in Norway know. */
  international?: boolean;
  difficulty?: Difficulty;
  /** Minimum answer pool for a turn-based Party Mode topic. */
  minimumAnswers?: number;
}

export interface ModeTopic {
  id: string;
  title: string;
  /** Topics sharing a theme (default: the id) are near-duplicates across modes, so only one is shown per game. */
  theme?: string;
  /** Defaults to geography. */
  category?: CategoryId;
}

export interface Mode<R = any> {
  id: ModeId;
  name: string;
  description: string;
  metricLabel: string;
  /** Multiplies the turn timer for modes that take longer to answer. Defaults to 1. */
  turnSecondsFactor?: number;
  topics: ModeTopic[];
  /** Static objects with functions that round data may hold, keyed by a stable id so saved games can be restored. */
  persistent?: Record<string, object>;
  /** Whether a turn-based topic can offer the required number of answers. */
  partyEligible?(topicId: string, minimumAnswers: number, language: GameLanguage): boolean;
  start(topicId: string, ctx: StartContext): R;
  act(round: R, playerId: string, action: PlayerAction, now: number): void;
  /** Called when the round deadline passes. */
  timeout(round: R, now: number): void;
  deadline(round: R): number | null;
  /** Host pressed Next after a reveal. */
  advance?(round: R, now: number): void;
  isFinished(round: R): boolean;
  /** Answers judged wrong that the host may still count as right. */
  appealable?(round: R): Appeal[];
  /** Counts an appealable answer as right. */
  accept?(round: R, playerId: string, now: number): void;
  /** Lets a player who was not connected at the start join, if the round allows it. */
  addPlayer?(round: R, playerId: string): void;
  /** Ends the round early, e.g. when the host presses End round. */
  finish(round: R): void;
  /** Per-player result where higher is better. */
  metrics(round: R): Record<string, number>;
  view(round: R): RoundView;
  missed?(round: R): string[];
  highlights?(round: R): Highlight[];
}
