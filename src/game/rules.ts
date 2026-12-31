import type { PlayerAction, TopicCatalogMode } from '../shared/events';
import { AVATARS, BACKGROUNDS, EXTRAS, EYEWEAR, findAvatar, findPlayerColor, HATS, normalizeLook, PALETTE, pickFreeColor } from '../shared/avatars';
import { CATEGORIES, MIN_PARTY_PLAYERS, PICKER_NEW_BOARD_TILES, type Award, type CategoryId, type Player, type PublicState, type RoundResult, type RoundResultEntry, type Settings, type Tile } from '../shared/types';
import { BOT_NAMES } from './bots';
import { COUNTRIES, COUNTRY_NAMES } from './content/countries';
import type { Highlight, Mode, ModeTopic, StartContext } from './mode';
import { MODE_BY_ID, MODES } from './modes';
import { isTurnPaused, type Turns } from './turns';
import { RuleError, shuffle, type Rng } from './util';
import { translatePublicGame } from '../shared/i18n';
import { isNorwegianTopic } from './international';
import { isTopicWithinDifficulty } from './difficulty';

export { RuleError };

export const MAX_PLAYERS = PALETTE.length;
export const MIN_PLAYERS = 2;
export const MAX_TILES_PER_MODE = 2;

export const DEFAULT_SETTINGS: Settings = {
  language: 'en',
  targetScore: 30,
  turnSeconds: 30,
  pointsByPlace: [5, 3, 2, 1],
  boardSize: 9,
  categories: CATEGORIES.map((c) => c.id),
  debug: false,
  partyMode: false,
  international: false,
  difficulty: 'hard',
  showTutorials: true,
  doubleTokens: true,
  disabledModes: [],
};

export interface ActiveRound {
  number: number;
  tile: Tile;
  mode: Mode;
  data: unknown;
  turnSeconds: number;
  startedAt: number;
  doubledPlayerIds: string[];
}

export interface PendingRound {
  number: number;
  tile: Tile;
  mode: Mode;
  context: Omit<StartContext, 'now'>;
  error: string | null;
}

export interface GameState {
  phase: PublicState['phase'];
  players: Player[];
  /** The player whose phone may also run the game; null when only the host screen does. */
  hostPlayerId: string | null;
  settings: Settings;
  board: Tile[];
  pickerIndex: number;
  intro: PendingRound | null;
  round: ActiveRound | null;
  roundCount: number;
  usedTopicKeys: string[];
  /** Topics shown on boards, oldest first; kept across games so boards rotate through every topic. */
  shownTopicKeys: string[];
  lastResult: RoundResult | null;
  winnerIds: string[];
  history: RoundResult[];
  highlights: Highlight[];
  /** Players who have spent their one 2x token this game. */
  doubleUsedBy: string[];
}

export function createGame(): GameState {
  return {
    phase: 'lobby',
    players: [],
    hostPlayerId: null,
    settings: { ...DEFAULT_SETTINGS, pointsByPlace: [...DEFAULT_SETTINGS.pointsByPlace], categories: [...DEFAULT_SETTINGS.categories], disabledModes: [] },
    board: [],
    pickerIndex: 0,
    intro: null,
    round: null,
    roundCount: 0,
    usedTopicKeys: [],
    shownTopicKeys: [],
    lastResult: null,
    winnerIds: [],
    history: [],
    highlights: [],
    doubleUsedBy: [],
  };
}

export function addPlayer(state: GameState, input: { id: string; name: string; avatar: string; color?: string; look?: unknown }): Player {
  const name = input.name.trim().slice(0, 16);
  if (!name) throw new RuleError('Enter a name');
  if (state.players.length >= MAX_PLAYERS) throw new RuleError('The game is full');
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new RuleError('That name is taken');
  const takenAvatars = new Set(state.players.map((p) => p.avatar));
  const avatar = findAvatar(input.avatar) ?? AVATARS.find((a) => !takenAvatars.has(a.id)) ?? AVATARS[0];
  const color = pickFreeColor(state.players.map((p) => p.color), input.color, avatar.id)!;
  const player: Player = { id: input.id, name, avatar: avatar.id, look: normalizeLook(input.look), color, score: 0, connected: true };
  state.players.push(player);
  return player;
}

export function updateCharacter(state: GameState, playerId: string, input: { avatar?: unknown; color?: unknown; look?: unknown }): void {
  if (state.phase !== 'lobby') throw new RuleError('You can only change character in the lobby');
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new RuleError('Player not found');
  player.avatar = findAvatar(String(input.avatar))?.id ?? player.avatar;
  const takenColors = state.players.filter((p) => p !== player).map((p) => p.color);
  const requested = findPlayerColor(input.color)?.hex;
  if (requested && !takenColors.includes(requested)) player.color = requested;
  player.look = normalizeLook(input.look);
}

export function addBot(state: GameState, id: string): Player {
  if (!state.settings.debug) throw new RuleError('Bots are only available in debug mode');
  const takenNames = new Set(state.players.map((p) => p.name.toLowerCase()));
  const name = BOT_NAMES.map((n) => `Bot ${n}`).find((n) => !takenNames.has(n.toLowerCase()));
  if (!name) throw new RuleError('No more bots');
  const pick = <T extends { id: string }>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)].id;
  const taken = new Set(state.players.map((p) => p.color));
  const freeColors = PALETTE.filter((c) => !taken.has(c.hex));
  const color = freeColors[Math.floor(Math.random() * freeColors.length)]?.hex;
  const bot = addPlayer(state, { id, name, avatar: pick(AVATARS), color, look: { hat: pick(HATS), eyes: pick(EYEWEAR), extra: pick(EXTRAS), background: pick(BACKGROUNDS) } });
  bot.bot = true;
  return bot;
}

export function removePlayer(state: GameState, playerId: string): void {
  state.players = state.players.filter((p) => p.id !== playerId);
  if (state.hostPlayerId === playerId) state.hostPlayerId = null;
  if (state.phase === 'lobby' && state.players.length < MIN_PARTY_PLAYERS) state.settings.partyMode = false;
}

export function setHostPlayer(state: GameState, playerId: string | null): void {
  if (playerId !== null && !state.players.some((p) => p.id === playerId && !p.bot)) throw new RuleError('Player not found');
  state.hostPlayerId = playerId;
}

export function updateSettings(state: GameState, patch: Partial<Settings>): void {
  const s = state.settings;
  if (typeof patch.partyMode === 'boolean' && patch.partyMode !== s.partyMode) {
    if (state.phase !== 'lobby') throw new RuleError('Party Mode can only be changed in the lobby');
    if (patch.partyMode && state.players.length < MIN_PARTY_PLAYERS) throw new RuleError('Party Mode requires at least 6 players');
  }
  if (patch.language === 'en' || patch.language === 'nb') s.language = patch.language;
  if (patch.targetScore !== undefined) s.targetScore = clampInteger(patch.targetScore, 5, 200);
  if (patch.turnSeconds !== undefined) s.turnSeconds = clampInteger(patch.turnSeconds, 5, 180);
  if (patch.boardSize !== undefined) s.boardSize = clampInteger(patch.boardSize, 3, 16);
  if (typeof patch.debug === 'boolean') s.debug = patch.debug;
  if (typeof patch.showTutorials === 'boolean') s.showTutorials = patch.showTutorials;
  if (typeof patch.doubleTokens === 'boolean') s.doubleTokens = patch.doubleTokens;
  if (Array.isArray(patch.categories)) {
    const categories = CATEGORIES.map((c) => c.id).filter((id) => patch.categories!.includes(id));
    if (categories.length > 0) s.categories = categories;
  }
  if (Array.isArray(patch.pointsByPlace)) {
    const points = patch.pointsByPlace.slice(0, MAX_PLAYERS).map((p) => clampInteger(p, 0, 50));
    if (points.length > 0) s.pointsByPlace = points;
  }
  if (typeof patch.partyMode === 'boolean') s.partyMode = patch.partyMode;
  if (typeof patch.international === 'boolean' && patch.international !== s.international) {
    if (state.phase !== 'lobby') throw new RuleError('International mode can only be changed in the lobby');
    s.international = patch.international;
  }
  if ((patch.difficulty === 'easy' || patch.difficulty === 'medium' || patch.difficulty === 'hard') && patch.difficulty !== s.difficulty) {
    if (state.phase !== 'lobby') throw new RuleError('Difficulty can only be changed in the lobby');
    s.difficulty = patch.difficulty;
  }
  if (Array.isArray(patch.disabledModes)) {
    const disabled = MODES.map((m) => m.id).filter((id) => patch.disabledModes!.includes(id));
    if (disabled.join() !== s.disabledModes.join()) {
      if (state.phase !== 'lobby') throw new RuleError('Modes can only be changed in the lobby');
      if (disabled.length >= MODES.length) throw new RuleError('Keep at least one mode on');
      s.disabledModes = disabled;
    }
  }
}

function clampInteger(value: unknown, min: number, max: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) throw new RuleError('Invalid number');
  return Math.min(max, Math.max(min, n));
}

const topicKey = (modeId: string, topicId: string) => `${modeId}/${topicId}`;
const MAX_SHOWN_TOPIC_KEYS = 500;
// Geography is the game's core, so it gets a slightly larger share than the other categories.
const CATEGORY_WEIGHTS: Partial<Record<CategoryId, number>> = { geography: 1.5 };
// How quickly a category becomes less likely for each tile it already has on the board.
const CATEGORY_CROWDING = 1.5;

export const getTopicCategory = (topic: ModeTopic): CategoryId => topic.category ?? 'geography';

/** Every mode is simultaneous except list modes, which in Party Mode need at least two answers per player. */
function isPartyTopicEligible(state: GameState, mode: Mode, topic: ModeTopic): boolean {
  return mode.partyEligible?.(topic.id, state.players.length * 2, state.settings.language) ?? true;
}

const listEnabledModes = (state: GameState) => MODES.filter((mode) => !state.settings.disabledModes.includes(mode.id));

function getTopicTheme(modeId: string, topicId: string): string {
  const topic = MODE_BY_ID.get(modeId as Mode['id'])?.topics.find((t) => t.id === topicId);
  return topic?.theme ?? topicId;
}

/** Picks modes first so modes with many topics don't crowd the board; modes played more this game are less likely. */
export function drawBoard(state: GameState, rng: Rng): void {
  const lastShown = new Map(state.shownTopicKeys.map((key, i) => [key, i]));
  const playedThemes = new Set(state.usedTopicKeys.map((key) => getTopicTheme(...(key.split('/') as [string, string]))));
  const categories = new Set(state.settings.categories);
  const enabledModes = listEnabledModes(state);
  const freshTopicsByMode = new Map(
    enabledModes.map((mode) => {
      const allowed = mode.topics.filter((topic) => categories.has(getTopicCategory(topic))
        && (!state.settings.international || !isNorwegianTopic(mode.id, topic.id))
        && isTopicWithinDifficulty(mode.id, topic.id, state.settings.difficulty)
        && (!state.settings.partyMode || isPartyTopicEligible(state, mode, topic)));
      const fresh = allowed.filter((topic) => !playedThemes.has(topic.theme ?? topic.id));
      return [mode, fresh.length > 0 ? fresh : allowed] as const;
    }),
  );
  const boardThemes = new Set<string>();
  const isOpen = (topic: ModeTopic) => !boardThemes.has(topic.theme ?? topic.id);
  const weightByMode = new Map(
    enabledModes.map((mode) => {
      const timesPlayed = state.usedTopicKeys.filter((key) => key.startsWith(`${mode.id}/`)).length;
      return [mode, 1 / (1 + timesPlayed)] as const;
    }),
  );
  const tileCountByCategory = new Map<CategoryId, number>();
  const freshness = (mode: Mode, topic: ModeTopic) => lastShown.get(topicKey(mode.id, topic.id)) ?? -1;
  // Only a mode's least recently shown topics are candidates, so each mode rotates through all its topics.
  const listFreshest = (mode: Mode) => {
    const open = freshTopicsByMode.get(mode)!.filter(isOpen);
    const freshest = Math.min(...open.map((t) => freshness(mode, t)));
    return open.filter((t) => freshness(mode, t) === freshest);
  };
  const picked: { mode: Mode; topic: ModeTopic }[] = [];
  while (picked.length < state.settings.boardSize) {
    const candidates = enabledModes
      .filter((mode) => picked.filter((p) => p.mode === mode).length < MAX_TILES_PER_MODE)
      .map((mode) => ({ mode, topics: listFreshest(mode) }))
      .filter(({ topics }) => topics.length > 0);
    if (candidates.length === 0) break;
    // Weighting each topic, not each category, keeps a mode's only sport or music topic from showing up all the time.
    const topicWeight = (topic: ModeTopic) => {
      const category = getTopicCategory(topic);
      return (CATEGORY_WEIGHTS[category] ?? 1) / (1 + (tileCountByCategory.get(category) ?? 0)) ** CATEGORY_CROWDING;
    };
    const averageWeight = (topics: ModeTopic[]) => topics.reduce((sum, t) => sum + topicWeight(t), 0) / topics.length;
    const { mode, topics } = pickWeighted(candidates, (c) => weightByMode.get(c.mode)! * averageWeight(c.topics), rng);
    const topic = pickWeighted(topics, topicWeight, rng);
    const category = getTopicCategory(topic);
    picked.push({ mode, topic });
    boardThemes.add(topic.theme ?? topic.id);
    weightByMode.set(mode, weightByMode.get(mode)! / 4);
    tileCountByCategory.set(category, (tileCountByCategory.get(category) ?? 0) + 1);
  }
  if (state.settings.partyMode && picked.length === 0) throw new RuleError('No Party Mode topics in the selected categories');
  state.board = shuffle(picked, rng).map(({ mode, topic }, i) => ({
    id: `${state.roundCount}-${i}-${topic.id}`,
    modeId: mode.id,
    topicId: topic.id,
    modeName: mode.name,
    topicTitle: topic.title,
    category: getTopicCategory(topic),
    used: false,
  }));
  const shown = new Set(state.board.map((t) => topicKey(t.modeId, t.topicId)));
  state.shownTopicKeys = [...state.shownTopicKeys.filter((key) => !shown.has(key)), ...shown].slice(-MAX_SHOWN_TOPIC_KEYS);
}

function pickWeighted<T>(items: T[], weightOf: (item: T) => number, rng: Rng): T {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  let r = rng() * total;
  for (const item of items) {
    r -= weightOf(item);
    if (r < 0) return item;
  }
  return items[items.length - 1];
}

export function startGame(state: GameState, rng: Rng): void {
  if (state.phase !== 'lobby') throw new RuleError('The game has already started');
  if (state.players.length < (state.settings.debug ? 1 : MIN_PLAYERS)) throw new RuleError(`At least ${MIN_PLAYERS} players are needed`);
  if (state.settings.partyMode && state.players.length < MIN_PARTY_PLAYERS) throw new RuleError('Party Mode requires at least 6 players');
  for (const player of state.players) player.score = 0;
  state.roundCount = 0;
  state.usedTopicKeys = [];
  state.lastResult = null;
  state.winnerIds = [];
  state.history = [];
  state.highlights = [];
  state.doubleUsedBy = [];
  state.pickerIndex = Math.floor(rng() * state.players.length);
  drawBoard(state, rng);
  state.phase = 'board';
}

export function findPicker(state: GameState): Player | null {
  const n = state.players.length;
  for (let step = 0; step < n; step++) {
    const player = state.players[(state.pickerIndex + step) % n];
    if (player.connected && !player.bot) return player;
  }
  return state.players[state.pickerIndex % n] ?? null;
}

/** playerId is null when the host picks on someone's behalf. */
export function pickTile(state: GameState, playerId: string | null, tileId: string, rng: Rng, now: number): void {
  if (state.phase !== 'board') throw new RuleError('Not picking right now');
  const picker = findPicker(state);
  if (playerId !== null && picker?.id !== playerId) throw new RuleError("It's not your pick");
  const tile = state.board.find((t) => t.id === tileId);
  if (!tile || tile.used) throw new RuleError('That tile is not available');
  prepareRound(state, tile, picker, rng, now);
}

/** Debug only: plays any topic without using a board tile. */
export function playTopic(state: GameState, modeId: string, topicId: string, rng: Rng, now: number): void {
  if (!state.settings.debug) throw new RuleError('Only in debug mode');
  if (state.phase !== 'board') throw new RuleError('Only between rounds');
  const mode = MODE_BY_ID.get(modeId as Tile['modeId']);
  const topic = mode?.topics.find((t) => t.id === topicId);
  if (!mode || !topic) throw new RuleError('Unknown topic');
  const tile: Tile = {
    id: `debug-${state.roundCount}`,
    modeId: mode.id,
    topicId: topic.id,
    modeName: mode.name,
    topicTitle: topic.title,
    category: getTopicCategory(topic),
    used: false,
  };
  prepareRound(state, tile, findPicker(state), rng, now);
}

export function listTopicCatalog(state: GameState): TopicCatalogMode[] {
  return listEnabledModes(state).map((mode) => ({
    id: mode.id,
    name: mode.name,
    topics: mode.topics.filter((topic) => (!state.settings.international || !isNorwegianTopic(mode.id, topic.id))
      && isTopicWithinDifficulty(mode.id, topic.id, state.settings.difficulty)
      && (!state.settings.partyMode || isPartyTopicEligible(state, mode, topic))).map((t) => ({ id: t.id, title: t.title })),
  })).filter((mode) => mode.topics.length > 0);
}

function prepareRound(state: GameState, tile: Tile, picker: Player | null, rng: Rng, now: number): void {
  const mode = MODE_BY_ID.get(tile.modeId)!;
  const topic = mode.topics.find((entry) => entry.id === tile.topicId);
  if (!topic) throw new RuleError('Unknown topic');
  if (state.settings.partyMode && !isPartyTopicEligible(state, mode, topic)) throw new RuleError('This topic is not available in Party Mode');
  const active = state.players.filter((p) => p.connected);
  const start = Math.max(0, active.findIndex((p) => p.id === picker?.id));
  const playerIds = [...active.slice(start), ...active.slice(0, start)].map((p) => p.id);
  if (playerIds.length === 0) throw new RuleError('No players are connected');
  const turnSeconds = Math.round(state.settings.turnSeconds * (mode.turnSecondsFactor ?? 1));
  tile.used = true;
  state.usedTopicKeys.push(topicKey(tile.modeId, tile.topicId));
  state.roundCount++;
  state.intro = {
    number: state.roundCount, tile, mode,
    context: {
      playerIds, rng, turnSeconds, language: state.settings.language, international: state.settings.international,
      difficulty: state.settings.difficulty,
      minimumAnswers: state.settings.partyMode ? state.players.length * 2 : undefined,
    },
    error: null,
  };
  state.phase = 'intro';
  if (!state.settings.showTutorials) skipIntro(state, now);
}

/** Starts the prepared round when the host is ready, or immediately with tutorials off. */
export function skipIntro(state: GameState, now: number): void {
  const intro = state.intro;
  if (state.phase !== 'intro' || !intro) throw new RuleError('No round introduction');
  const { number, tile, mode, context } = intro;
  const data = mode.start(tile.topicId, { ...context, now });
  state.round = { number, tile, mode, data, turnSeconds: context.turnSeconds, startedAt: now, doubledPlayerIds: [] };
  state.intro = null;
  state.phase = 'round';
  finishRoundIfDone(state);
}

/** How long after a round starts players may still spend their 2x token. */
export const DOUBLE_WINDOW_MS = 10_000;

/** Spends a player's one 2x token on the running round, doubling the points they earn from it. */
export function useDouble(state: GameState, playerId: string, now: number): void {
  const round = state.round;
  if (state.phase !== 'round' || !round) throw new RuleError('No round is running');
  if (!state.players.some((p) => p.id === playerId)) throw new RuleError('Unknown player');
  if (state.settings.doubleTokens === false) throw new RuleError('2x is switched off');
  if (state.doubleUsedBy.includes(playerId)) throw new RuleError('You have already used your 2x');
  if (now > round.startedAt + DOUBLE_WINDOW_MS) throw new RuleError('Too late to use 2x this round');
  state.doubleUsedBy.push(playerId);
  round.doubledPlayerIds.push(playerId);
}

/** Lets a player who was away when the round started play, if the mode still allows it. */
export function addPlayerToRound(state: GameState, playerId: string): void {
  if (!state.players.some((p) => p.id === playerId)) return;
  if (state.phase === 'intro' && state.intro) {
    if (!state.intro.context.playerIds.includes(playerId)) state.intro.context.playerIds.push(playerId);
    return;
  }
  if (state.phase !== 'round' || !state.round) return;
  state.round.mode.addPlayer?.(state.round.data, playerId);
}

export function act(state: GameState, playerId: string, action: PlayerAction, now: number): void {
  if (state.phase !== 'round' || !state.round) throw new RuleError('No round is running');
  state.round.mode.act(state.round.data, playerId, action, now);
  finishRoundIfDone(state);
}

/** Returns true if anything changed. */
export function handleDeadline(state: GameState, now: number): boolean {
  const round = state.round;
  if (state.phase !== 'round' || !round) return false;
  const deadline = round.mode.deadline(round.data);
  if (deadline === null || deadline > now) return false;
  round.mode.timeout(round.data, now);
  finishRoundIfDone(state);
  return true;
}

export function advanceRound(state: GameState, now: number): void {
  const round = state.round;
  if (state.phase !== 'round' || !round) throw new RuleError('Nothing to advance');
  // Turn-based modes end their answer pause in timeout, which only runs once the host moves on.
  const turns = (round.data as { turns?: Turns }).turns;
  if (turns && isTurnPaused(turns)) round.mode.timeout(round.data, now);
  else if (round.mode.advance) round.mode.advance(round.data, now);
  else throw new RuleError('Nothing to advance');
  finishRoundIfDone(state);
}

/** The host overrules a wrong answer. */
export function acceptAnswer(state: GameState, playerId: string, now: number): void {
  const round = state.round;
  if (state.phase !== 'round' || !round?.mode.accept) throw new RuleError('There is no answer to accept');
  round.mode.accept(round.data, playerId, now);
  finishRoundIfDone(state);
}

export function endRound(state: GameState): void {
  if (state.phase !== 'round' || !state.round) throw new RuleError('No round is running');
  state.round.mode.finish(state.round.data);
  finishRoundIfDone(state);
}

/** Ranks by metric; tied players share a place and split the points of the places they cover, rounded down. A zero result earns nothing. */
export function rankPlayers(metrics: Record<string, number>, pointsByPlace: number[]): RoundResultEntry[] {
  const entries = Object.entries(metrics).map(([playerId, metric]) => ({ playerId, metric }));
  return entries
    .map(({ playerId, metric }) => {
      const place = 1 + entries.filter((e) => e.metric > metric).length;
      const tiedCount = entries.filter((e) => e.metric === metric).length;
      const sharedPoints = pointsByPlace.slice(place - 1, place - 1 + tiedCount).reduce((sum, p) => sum + p, 0);
      return { playerId, metric, place, points: metric > 0 ? Math.floor(sharedPoints / tiedCount) : 0 };
    })
    .sort((a, b) => a.place - b.place);
}

function finishRoundIfDone(state: GameState): void {
  const round = state.round;
  if (!round || !round.mode.isFinished(round.data)) return;
  const entries = rankPlayers(round.mode.metrics(round.data), state.settings.pointsByPlace);
  for (const entry of entries) {
    if (round.doubledPlayerIds.includes(entry.playerId)) {
      entry.points *= 2;
      entry.doubled = true;
    }
    const player = state.players.find((p) => p.id === entry.playerId);
    if (player) player.score += entry.points;
  }
  state.lastResult = {
    modeName: round.mode.name,
    topicTitle: round.tile.topicTitle,
    metricLabel: round.mode.metricLabel,
    entries,
    missed: round.mode.missed?.(round.data) ?? [],
  };
  state.history.push(state.lastResult);
  state.highlights.push(...collectRoundHighlights(round, state.lastResult));
  state.phase = 'results';
  const best = Math.max(...state.players.map((p) => p.score));
  if (best >= state.settings.targetScore) {
    state.winnerIds = state.players.filter((p) => p.score === best).map((p) => p.id);
  }
}

export function continueGame(state: GameState, rng: Rng): void {
  if (state.phase !== 'results') throw new RuleError('Nothing to continue');
  state.round = null;
  if (state.winnerIds.length > 0) {
    state.phase = 'gameOver';
    return;
  }
  state.pickerIndex = (state.players.indexOf(findPicker(state)!) + 1) % state.players.length;
  if (state.board.every((t) => t.used)) drawBoard(state, rng);
  state.phase = 'board';
}

export function newBoard(state: GameState, rng: Rng): void {
  if (state.phase !== 'board') throw new RuleError('Only between rounds');
  drawBoard(state, rng);
}

/** Lets the picking player swap an almost used up board. */
export function newBoardByPicker(state: GameState, playerId: string, rng: Rng): void {
  if (findPicker(state)?.id !== playerId) throw new RuleError('It is not your turn to pick');
  if (state.board.filter((t) => !t.used).length > PICKER_NEW_BOARD_TILES) throw new RuleError('There are still tiles to choose from');
  newBoard(state, rng);
}

export function backToLobby(state: GameState): void {
  state.phase = 'lobby';
  state.intro = null;
  state.round = null;
  state.board = [];
  state.lastResult = null;
  state.winnerIds = [];
  state.history = [];
  state.highlights = [];
  for (const player of state.players) player.score = 0;
}

export function playAgain(state: GameState, rng: Rng): void {
  if (state.phase !== 'gameOver') throw new RuleError('The game is not over');
  backToLobby(state);
  startGame(state, rng);
}

/** Mode highlights plus a "Best round" candidate for count-based results; relative "points" don't compare across rounds. */
function collectRoundHighlights(round: ActiveRound, result: RoundResult): Highlight[] {
  const highlights = round.mode.highlights?.(round.data) ?? [];
  if (result.metricLabel === 'points') return highlights;
  const best = result.entries[0];
  if (best && best.metric > 0) {
    highlights.push({
      title: 'Best round',
      playerId: best.playerId,
      detail: `${best.metric} ${result.metricLabel} in ${result.modeName} · ${result.topicTitle}`,
      score: best.metric,
    });
  }
  return highlights;
}

export function listAwards(state: GameState): Award[] {
  const awards: Award[] = [];
  const wins = new Map<string, number>();
  for (const result of state.history) {
    for (const entry of result.entries) {
      if (entry.place === 1 && entry.points > 0) wins.set(entry.playerId, (wins.get(entry.playerId) ?? 0) + 1);
    }
  }
  const [topWinner] = [...wins].sort((a, b) => b[1] - a[1]);
  if (topWinner) awards.push({ title: 'Most round wins', playerId: topWinner[0], detail: `${topWinner[1]} round${topWinner[1] === 1 ? '' : 's'} won` });
  const bestByTitle = new Map<string, Highlight>();
  for (const h of state.highlights) {
    const current = bestByTitle.get(h.title);
    if (!current || h.score > current.score) bestByTitle.set(h.title, h);
  }
  for (const { title, playerId, detail } of bestByTitle.values()) awards.push({ title, playerId, detail });
  return awards.filter((a) => state.players.some((p) => p.id === a.playerId));
}

export function findRoundDeadline(state: GameState): number | null {
  const round = state.round;
  return state.phase === 'round' && round ? round.mode.deadline(round.data) : null;
}

export function findActivePlayerId(state: GameState): string | null {
  const round = state.round;
  if (state.phase !== 'round' || !round) return null;
  const view = round.mode.view(round.data);
  if (view.kind === 'buzzer') return view.stage === 'answering' ? view.buzzedBy : null;
  return 'turn' in view ? view.turn.activePlayerId : null;
}

export function toPublicState(state: GameState, now: number): PublicState {
  const intro = state.intro;
  const round = state.round;
  const view = round && state.phase === 'round' ? round.mode.view(round.data) : undefined;
  const publicView = view && 'suggestions' in view
    ? { ...view, suggestions: view.suggestions === COUNTRY_NAMES ? [...new Set(COUNTRIES.flatMap((country) => [country.name, country.nameNb]).filter(Boolean))] : [] }
    : view;
  return translatePublicGame({
    phase: state.phase,
    players: state.players,
    hostPlayerId: state.hostPlayerId,
    settings: state.settings,
    board: state.board,
    pickerId: state.phase === 'board' ? (findPicker(state)?.id ?? null) : null,
    intro: intro && state.phase === 'intro'
      ? { number: intro.number, modeId: intro.mode.id, modeName: intro.mode.name, description: intro.mode.description, topicTitle: intro.tile.topicTitle, category: intro.tile.category ?? 'geography', error: intro.error }
      : null,
    round:
      round && state.phase === 'round'
        ? { number: round.number, appeals: round.mode.appealable?.(round.data) ?? [], modeId: round.tile.modeId, modeName: round.mode.name, description: round.mode.description, topicTitle: round.tile.topicTitle, category: round.tile.category ?? 'geography', doubledPlayerIds: round.doubledPlayerIds, doubleOpenUntil: state.settings.doubleTokens === false ? 0 : round.startedAt + DOUBLE_WINDOW_MS, turnSeconds: round.turnSeconds, view: publicView! }
        : null,
    lastResult: state.lastResult,
    winnerIds: state.winnerIds,
    doubleUsedBy: state.doubleUsedBy,
    modes: MODES.map((mode) => ({ id: mode.id, modeName: mode.name })),
    awards: state.phase === 'gameOver' ? listAwards(state) : [],
    serverNow: now,
  }, state.settings.language);
}
