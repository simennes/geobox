import type { PlayerLook } from './avatars';

export const PLAYER_COLORS = ['#2dd4bf', '#fbbf24', '#fb7185', '#a78bfa', '#38bdf8', '#4ade80', '#f97316', '#e879f9', '#facc15', '#94a3b8', '#f472b6', '#22d3ee'];
export const MIN_PARTY_PLAYERS = 6;
/** With this many tiles or fewer left, the picker may swap the board. */
export const PICKER_NEW_BOARD_TILES = 3;

export const CATEGORIES = [
  { id: 'geography', label: 'Geography' },
  { id: 'history', label: 'History' },
  { id: 'science', label: 'Science' },
  { id: 'nature', label: 'Nature' },
  { id: 'culture', label: 'Culture' },
  { id: 'music', label: 'Music' },
  { id: 'sport', label: 'Sport' },
  { id: 'food', label: 'Food and drink' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];

export type ModeId =
  | 'ranking'
  | 'timeline'
  | 'nameIt'
  | 'pickUntilWrong'
  | 'closestGuess'
  | 'listRace'
  | 'letterChallenge'
  | 'grid'
  | 'mapPin'
  | 'findOnMap'
  | 'minefield'
  | 'hotCold'
  | 'bidProve'
  | 'buzzer'
  | 'blurReveal'
  | 'clueLadder'
  | 'introReveal'
  | 'top10'
  | 'matching'
  | 'whereWhen'
  | 'pointless';

export type MapRegionId = 'world' | 'europe' | 'africa' | 'asia' | 'americas' | 'usa' | 'norway';

export type Phase = 'lobby' | 'board' | 'intro' | 'round' | 'results' | 'gameOver';

export interface Player {
  id: string;
  name: string;
  avatar: string;
  /** Hat and eyewear drawn over the animal; missing means none. */
  look?: PlayerLook;
  bot?: boolean;
  /** Unique per player (from PALETTE in avatars.ts); also tints the animal. */
  color: string;
  score: number;
  connected: boolean;
}

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Settings {
  language: 'en' | 'nb';
  /** How obscure topics and questions may get; each level includes the ones below. */
  difficulty: Difficulty;
  targetScore: number;
  turnSeconds: number;
  /** Points for 1st, 2nd, ... place in a round. Places beyond the list get 0. */
  pointsByPlace: number[];
  boardSize: number;
  categories: CategoryId[];
  debug: boolean;
  partyMode: boolean;
  /** Leaves out content that mostly only people in Norway know. */
  international: boolean;
  /** Show a tutorial before each round until the host starts it. */
  showTutorials: boolean;
  /** Each player gets one 2x token per game. */
  doubleTokens: boolean;
  /** Modes the host switched off; their topics never appear on the board. */
  disabledModes: ModeId[];
}

export interface Tile {
  id: string;
  modeId: ModeId;
  topicId: string;
  modeName: string;
  topicTitle: string;
  category?: CategoryId;
  used: boolean;
}

export interface RoundResultEntry {
  playerId: string;
  /** Mode-specific result, e.g. correct answers. Higher is better. */
  metric: number;
  place: number;
  points: number;
  /** The player used their 2x token this round, so points are doubled. */
  doubled?: boolean;
}

export interface RoundResult {
  modeName: string;
  topicTitle: string;
  metricLabel: string;
  entries: RoundResultEntry[];
  /** Answers nobody found, shown after list-style rounds. */
  missed: string[];
}

/** A game-end award such as "Sharpest guess". */
export interface Award {
  title: string;
  playerId: string;
  detail: string;
}

/** A prompt shown to a player: plain text, a flag, a country outline, or text with a flag. */
export interface Prompt {
  text: string;
  flagCode?: string;
  /** Country code whose outline is drawn. */
  shapeCode?: string;
  image?: { url: string; credit: string };
  audioId?: string;
  /** A clip we host ourselves, such as a national anthem. */
  audioUrl?: string;
}

export interface TurnEvent {
  seq: number;
  playerId: string;
  correct: boolean;
  text: string;
  /** The right answer, shown after a wrong one. */
  answer?: string;
  miss?: boolean;
  /** An impossible answer that was turned down; the player may try again until the time runs out. */
  retry?: boolean;
}

export interface TurnView {
  activePlayerId: string | null;
  /** Who plays after the reveal pause. */
  nextPlayerId: string | null;
  /** True while the answer to a wrong guess is shown. */
  paused: boolean;
  /** True while the last answer is shown before the round ends. */
  closing: boolean;
  order: string[];
  eliminated: string[];
  correct: Record<string, number>;
  deadline: number | null;
  lastEvent: TurnEvent | null;
}

export interface LineItemView {
  label: string;
  display: string;
  flagCode?: string;
  /** Just placed in its correct spot during a reveal. */
  revealed?: boolean;
}

export interface RankingView {
  kind: 'ranking';
  turn: TurnView;
  question: string;
  lowLabel: string;
  highLabel: string;
  /** Sorted from low to high. */
  line: LineItemView[];
  current: { label: string; flagCode?: string; audioId?: string } | null;
}

export interface TypedAnswerView {
  kind: 'typed';
  turn: TurnView;
  question: string;
  prompt: Prompt | null;
  /** Names offered by autocomplete; null turns autocomplete off. */
  suggestions: string[] | null;
  /** Answers given so far (list race, chain). */
  given: { label: string; playerId: string; flagCode?: string; mapId?: string }[];
  /** Total answers available, when the round is a list. */
  total: number | null;
  /** Map that fills in as answers are given. */
  mapRegion?: MapRegionId;
}

export interface PickOptionView {
  label: string;
  flagCode?: string;
  state: 'open' | 'correct' | 'wrong' | 'missed';
  pickedBy?: string;
  /** Everyone who picked this option in a simultaneous round. */
  pickers?: string[];
}

export interface PickView {
  kind: 'pick';
  turn: TurnView;
  question: string;
  options: PickOptionView[];
}

export interface GridView {
  kind: 'grid';
  turn: TurnView;
  rows: string[];
  columns: string[];
  cells: ({ label: string; playerId: string; flagCode?: string; revealed?: boolean } | null)[];
  suggestions: string[];
  turnsEach: number;
}

export interface PartyAnswerResult {
  correct: boolean;
  answered: boolean;
  text?: string;
  cell?: number;
}

export interface PartyStatusView {
  index: number;
  order: string[];
  eliminated: string[];
  deadline: number | null;
  answered: string[];
  scores: Record<string, number>;
  reveal: { answers: Record<string, PartyAnswerResult>; answer?: LineItemView } | null;
  /** The current reveal ends the round; all remaining answers are shown. */
  closing: boolean;
}

export interface PartyRankingView extends PartyStatusView, Omit<RankingView, 'kind' | 'turn'> {
  kind: 'partyRanking';
}

export interface PartyGridView extends PartyStatusView, Omit<GridView, 'kind' | 'turn' | 'turnsEach'> {
  kind: 'partyGrid';
  /** Empty cells that no unused country fits. */
  blocked: number[];
  /** No empty cell can be filled, so the round is over. */
  stuck: boolean;
}

export interface PartyPickView extends PartyStatusView, Omit<PickView, 'kind' | 'turn'> {
  kind: 'partyPick';
}

export interface PartyMapView extends PartyStatusView, Omit<MapView, 'kind' | 'turn'> {
  kind: 'partyMap';
}

export interface PartyTop10View extends PartyStatusView {
  kind: 'partyTop10';
  question: string;
  slots: { rank: number; label: string | null; display: string | null; flagCode?: string; found: boolean }[];
  suggestions: string[] | null;
}

export interface QuizQuestionView {
  prompt: string;
  options: { label: string; flagCode?: string }[];
}

export interface QuizView {
  kind: 'quiz';
  question: string;
  index: number;
  total: number;
  current: QuizQuestionView;
  deadline: number | null;
  answered: string[];
  scores: Record<string, number>;
  reveal: { correctIndex: number; explanation: string; picks: Record<string, number> } | null;
}

export interface ClosestView {
  kind: 'closest';
  index: number;
  total: number;
  prompt: string;
  unit: string;
  audioId?: string;
  deadline: number | null;
  answered: string[];
  scores: Record<string, number>;
  reveal: { answer: number; display: string; guesses: Record<string, number> } | null;
}

export interface MapMark {
  id: string;
  state: 'correct' | 'wrong' | 'answer' | 'mine';
  playerId?: string;
}

export interface MapView {
  kind: 'map';
  turn: TurnView;
  region: MapRegionId;
  question: string;
  prompt: Prompt | null;
  marks: MapMark[];
  /** Map feature ids that can be tapped. */
  selectable: string[];
}

export interface MapPinView {
  kind: 'mapPin';
  region: MapRegionId;
  index: number;
  total: number;
  prompt: string;
  question: string;
  deadline: number | null;
  answered: string[];
  scores: Record<string, number>;
  reveal: { target: [number, number]; radiusKm: number; label: string; pins: Record<string, { latlng: [number, number]; km: number }> } | null;
}

export interface HotColdGuess {
  code: string;
  label: string;
  playerId: string;
  km: number;
  neighbour: boolean;
}

export interface HotColdView {
  kind: 'hotCold';
  turn: TurnView;
  region: MapRegionId;
  question: string;
  index: number;
  total: number;
  guesses: HotColdGuess[];
  answer: { code: string; label: string; foundBy: string | null } | null;
  suggestions: string[];
}

export interface BidView {
  kind: 'bid';
  stage: 'bidding' | 'proving';
  turn: TurnView;
  question: string;
  total: number;
  proveSeconds: number;
  bids: Record<string, number | 'pass'>;
  highBid: { playerId: string; amount: number } | null;
  given: { label: string; flagCode?: string }[];
  lastMiss: string | null;
  outcome: 'made' | 'failed' | null;
  suggestions: string[] | null;
}

export interface BuzzerView {
  kind: 'buzzer';
  question: string;
  prompt: Prompt;
  index: number;
  total: number;
  stage: 'open' | 'answering' | 'reveal';
  buzzedBy: string | null;
  lockedOut: string[];
  deadline: number | null;
  scores: Record<string, number>;
  suggestions: string[] | null;
  lastMiss: { playerId: string; text: string } | null;
  reveal: { answer: string; winnerId: string | null } | null;
}

export interface BlurAnswerView {
  text: string;
  step: number;
  correct: boolean;
  points: number;
}

/** One step of a clue ladder. Pictures get a blurred clue first and a sharp one later. */
export interface ClueView {
  kind: 'text' | 'flag' | 'shape' | 'anthem' | 'picture';
  text: string;
  flagCode?: string;
  shapeCode?: string;
  audioUrl?: string;
  image?: { url: string; credit: string };
  /** Blur radius in pixels; missing means sharp. */
  blur?: number;
}

export interface BlurView {
  kind: 'blur';
  question: string;
  image: { url: string; credit: string } | null;
  flagCode: string | null;
  audioId: string | null;
  clues: ClueView[] | null;
  index: number;
  total: number;
  step: number;
  steps: number;
  deadline: number | null;
  answered: string[];
  locked: string[];
  scores: Record<string, number>;
  suggestions: string[];
  reveal: { answer: string; results: Record<string, BlurAnswerView> } | null;
}

export interface Top10View {
  kind: 'top10';
  turn: TurnView;
  question: string;
  slots: { rank: number; label: string | null; display: string | null; flagCode?: string; playerId: string | null; points: number }[];
  lives: Record<string, number>;
  maxLives: number;
  suggestions: string[] | null;
}

export interface MatchingView {
  kind: 'matching';
  question: string;
  index: number;
  total: number;
  left: { label: string; flagCode?: string }[];
  right: string[];
  deadline: number | null;
  answered: string[];
  scores: Record<string, number>;
  reveal: { solution: number[]; picks: Record<string, number[]> } | null;
}

export interface WhereWhenView {
  kind: 'whereWhen';
  region: MapRegionId;
  index: number;
  total: number;
  prompt: string;
  deadline: number | null;
  answered: string[];
  scores: Record<string, number>;
  reveal: {
    target: [number, number];
    radiusKm: number;
    year: number;
    pins: Record<string, { latlng: [number, number]; year: number | null; km: number; points: number }>;
  } | null;
}

export interface PointlessAnswerView {
  label: string;
  flagCode?: string;
  score: number;
}

export interface PointlessView {
  kind: 'pointless';
  prompt: string;
  sampleSize: number;
  index: number;
  total: number;
  deadline: number | null;
  answered: string[];
  scores: Record<string, number>;
  reveal: {
    answers: Record<string, { text: string; label: string | null; flagCode?: string; score: number | null; points: number }>;
    obscure: PointlessAnswerView[];
    popular: PointlessAnswerView[];
  } | null;
}

export interface NameItView {
  kind: 'nameIt';
  question: string;
  prompt: Prompt;
  suggestions: string[] | null;
  index: number;
  total: number;
  deadline: number | null;
  answered: string[];
  scores: Record<string, number>;
  reveal: { answer: string; answers: Record<string, { text: string; correct: boolean }> } | null;
}

export type RoundView = RankingView | PartyRankingView | PartyPickView | PartyMapView | TypedAnswerView | NameItView | PickView | GridView | PartyGridView | QuizView | ClosestView | MapView | MapPinView | HotColdView | BidView | BuzzerView | BlurView | Top10View | PartyTop10View | MatchingView | WhereWhenView | PointlessView;

export interface PublicRoundIntro {
  number: number;
  modeId: ModeId;
  modeName: string;
  description: string;
  topicTitle: string;
  category: CategoryId;
  error: string | null;
}

export interface Appeal {
  playerId: string;
  /** What the player typed, or null for answers that were tapped. */
  text: string | null;
}

export interface PublicRound {
  /** Wrong answers the host may still count as right. */
  appeals: Appeal[];
  number: number;
  modeId: ModeId;
  modeName: string;
  description: string;
  topicTitle: string;
  category: CategoryId;
  /** Players who used their 2x token on this round. */
  doubledPlayerIds: string[];
  /** Server time until which players may still use their 2x token. */
  doubleOpenUntil: number;
  /** Seconds per turn or question in this round; some modes get extra time. */
  turnSeconds: number;
  view: RoundView;
}

export interface PublicState {
  phase: Phase;
  players: Player[];
  /** The player whose phone has host controls. */
  hostPlayerId: string | null;
  settings: Settings;
  board: Tile[];
  pickerId: string | null;
  intro: PublicRoundIntro | null;
  round: PublicRound | null;
  lastResult: RoundResult | null;
  winnerIds: string[];
  /** Players who have spent their one 2x token this game. */
  doubleUsedBy: string[];
  /** Every mode, so the host can switch modes off in the lobby. */
  modes: { id: ModeId; modeName: string }[];
  /** Filled in when the game is over. */
  awards: Award[];
  serverNow: number;
}
