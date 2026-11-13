import type { PlayerAction, TopicCatalogMode } from '../shared/events';
import { AVATARS } from '../shared/avatars';
import { CATEGORIES, type Award, type CategoryId, type Player, type PublicState, type RoundResult, type RoundResultEntry, type Settings, type Tile } from '../shared/types';
import { BOT_NAMES } from './bots';
import { COUNTRIES, COUNTRY_NAMES } from './content/countries';
import type { Highlight, Mode, ModeTopic } from './mode';
import { MODE_BY_ID, MODES } from './modes';
import { isTurnPaused, type Turns } from './turns';
import { RuleError, shuffle, type Rng } from './util';
import { translatePublicGame } from '../shared/i18n';

export { RuleError };

export const MAX_PLAYERS = AVATARS.length;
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
};

export interface ActiveRound {
  number: number;
  tile: Tile;
  mode: Mode;
  data: unknown;
  turnSeconds: number;
}

export interface GameState {
  phase: PublicState['phase'];
  players: Player[];
  /** The player whose phone may run the game like the host screen. */
  hostPlayerId: string | null;
  settings: Settings;
  board: Tile[];
  pickerIndex: number;
  round: ActiveRound | null;
  roundCount: number;
  usedTopicKeys: string[];
  /** Topics shown on boards, oldest first; kept across games so boards rotate through every topic. */
  shownTopicKeys: string[];
  lastResult: RoundResult | null;
  winnerIds: string[];
  history: RoundResult[];
  highlights: Highlight[];
}

export function createGame(): GameState {
  return {
    phase: 'lobby',
    players: [],
    hostPlayerId: null,
    settings: { ...DEFAULT_SETTINGS, pointsByPlace: [...DEFAULT_SETTINGS.pointsByPlace], categories: [...DEFAULT_SETTINGS.categories] },
    board: [],
    pickerIndex: 0,
    round: null,
    roundCount: 0,
    usedTopicKeys: [],
    shownTopicKeys: [],
    lastResult: null,
    winnerIds: [],
    history: [],
    highlights: [],
  };
}

export function addPlayer(state: GameState, input: { id: string; name: string; avatar: string }): Player {
  const name = input.name.trim().slice(0, 16);
  if (!name) throw new RuleError('Enter a name');
  if (state.players.length >= MAX_PLAYERS) throw new RuleError('The game is full');
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new RuleError('That name is taken');
  const takenAvatars = new Set(state.players.map((p) => p.avatar));
  const avatar = AVATARS.find((a) => a.id === input.avatar && !takenAvatars.has(a.id)) ?? AVATARS.find((a) => !takenAvatars.has(a.id))!;
  const player: Player = { id: input.id, name, avatar: avatar.id, color: avatar.color, score: 0, connected: true };
  state.players.push(player);
  state.hostPlayerId ??= player.id;
  return player;
}

export function addBot(state: GameState, id: string): Player {
  if (!state.settings.debug) throw new RuleError('Bots are only available in debug mode');
  const takenNames = new Set(state.players.map((p) => p.name.toLowerCase()));
  const name = BOT_NAMES.map((n) => `Bot ${n}`).find((n) => !takenNames.has(n.toLowerCase()));
  if (!name) throw new RuleError('No more bots');
  const hostPlayerId = state.hostPlayerId;
  const bot = addPlayer(state, { id, name, avatar: '' });
  bot.bot = true;
  state.hostPlayerId = hostPlayerId;
  return bot;
}

export function removePlayer(state: GameState, playerId: string): void {
  state.players = state.players.filter((p) => p.id !== playerId);
  if (state.hostPlayerId === playerId) state.hostPlayerId = state.players[0]?.id ?? null;
}

export function setHostPlayer(state: GameState, playerId: string): void {
  if (!state.players.some((p) => p.id === playerId && !p.bot)) throw new RuleError('Player not found');
  state.hostPlayerId = playerId;
}

export function updateSettings(state: GameState, patch: Partial<Settings>): void {
  const s = state.settings;
  if (patch.language === 'en' || patch.language === 'nb') s.language = patch.language;
  if (patch.targetScore !== undefined) s.targetScore = clampInteger(patch.targetScore, 5, 200);
  if (patch.turnSeconds !== undefined) s.turnSeconds = clampInteger(patch.turnSeconds, 5, 180);
  if (patch.boardSize !== undefined) s.boardSize = clampInteger(patch.boardSize, 3, 16);
  if (typeof patch.debug === 'boolean') s.debug = patch.debug;
  if (Array.isArray(patch.categories)) {
    const categories = CATEGORIES.map((c) => c.id).filter((id) => patch.categories!.includes(id));
    if (categories.length > 0) s.categories = categories;
  }
  if (Array.isArray(patch.pointsByPlace)) {
    const points = patch.pointsByPlace.slice(0, MAX_PLAYERS).map((p) => clampInteger(p, 0, 50));
    if (points.length > 0) s.pointsByPlace = points;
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

export const getTopicCategory = (topic: ModeTopic): CategoryId => topic.category ?? 'geography';

function getTopicTheme(modeId: string, topicId: string): string {
  const topic = MODE_BY_ID.get(modeId as Mode['id'])?.topics.find((t) => t.id === topicId);
  return topic?.theme ?? topicId;
}

/** Picks modes first so modes with many topics don't crowd the board; modes played more this game are less likely. */
export function drawBoard(state: GameState, rng: Rng): void {
  const lastShown = new Map(state.shownTopicKeys.map((key, i) => [key, i]));
  const playedThemes = new Set(state.usedTopicKeys.map((key) => getTopicTheme(...(key.split('/') as [string, string]))));
  const categories = new Set(state.settings.categories);
  // Queues end with the topic not shown for the longest; ties stay shuffled.
  const freshTopicsByMode = new Map(
    MODES.map((mode) => {
      const allowed = mode.topics.filter((topic) => categories.has(getTopicCategory(topic)));
      const fresh = allowed.filter((topic) => !playedThemes.has(topic.theme ?? topic.id));
      const queue = shuffle(fresh.length > 0 ? fresh : allowed, rng).sort(
        (a, b) => (lastShown.get(topicKey(mode.id, b.id)) ?? -1) - (lastShown.get(topicKey(mode.id, a.id)) ?? -1),
      );
      return [mode, queue] as const;
    }),
  );
  const boardThemes = new Set<string>();
  const isOpen = (topic: ModeTopic) => !boardThemes.has(topic.theme ?? topic.id);
  const weightByMode = new Map(
    MODES.map((mode) => {
      const timesPlayed = state.usedTopicKeys.filter((key) => key.startsWith(`${mode.id}/`)).length;
      return [mode, 1 / (1 + timesPlayed)] as const;
    }),
  );
  const tileCountByCategory = new Map<CategoryId, number>();
  const freshness = (mode: Mode, topic: ModeTopic) => lastShown.get(topicKey(mode.id, topic.id)) ?? -1;
  const hasOpenTopic = (mode: Mode, category: CategoryId) => freshTopicsByMode.get(mode)!.some((t) => isOpen(t) && getTopicCategory(t) === category);
  const picked: { mode: Mode; topic: ModeTopic }[] = [];
  while (picked.length < state.settings.boardSize) {
    const modesWithRoom = MODES.filter((mode) => picked.filter((p) => p.mode === mode).length < MAX_TILES_PER_MODE);
    const categoryOptions = state.settings.categories.filter((c) => modesWithRoom.some((mode) => hasOpenTopic(mode, c)));
    if (categoryOptions.length === 0) break;
    const categoryWeight = (c: CategoryId) => (CATEGORY_WEIGHTS[c] ?? 1) / (1 + (tileCountByCategory.get(c) ?? 0)) ** 2;
    // Only the categories of a mode's least recently shown topics count, so each mode still rotates through all its topics.
    const listFreshestCategories = (m: Mode) => {
      const open = freshTopicsByMode.get(m)!.filter((t) => isOpen(t) && categoryOptions.includes(getTopicCategory(t)));
      const freshest = Math.min(...open.map((t) => freshness(m, t)));
      return [...new Set(open.filter((t) => freshness(m, t) === freshest).map(getTopicCategory))];
    };
    // A mode counts as much as its least crowded category, so map-only modes fade once geography is on the board.
    const modeWeight = (m: Mode) => weightByMode.get(m)! * Math.max(...listFreshestCategories(m).map(categoryWeight));
    const mode = pickWeighted(modesWithRoom.filter((m) => categoryOptions.some((c) => hasOpenTopic(m, c))), modeWeight, rng);
    const category = pickWeighted(listFreshestCategories(mode), categoryWeight, rng);
    const queue = freshTopicsByMode.get(mode)!;
    const open = queue.filter((t) => isOpen(t) && getTopicCategory(t) === category);
    const freshest = Math.min(...open.map((t) => freshness(mode, t)));
    const [topic] = queue.splice(
      queue.findLastIndex((t) => isOpen(t) && freshness(mode, t) === freshest && getTopicCategory(t) === category),
      1,
    );
    picked.push({ mode, topic });
    boardThemes.add(topic.theme ?? topic.id);
    weightByMode.set(mode, weightByMode.get(mode)! / 4);
    tileCountByCategory.set(category, (tileCountByCategory.get(category) ?? 0) + 1);
  }
  state.board = shuffle(picked, rng).map(({ mode, topic }, i) => ({
    id: `${state.roundCount}-${i}-${topic.id}`,
    modeId: mode.id,
    topicId: topic.id,
    modeName: mode.name,
    topicTitle: topic.title,
    category: getTopicCategory(topic),
    used: false,
  }));
  if (state.board.length > 0) state.board[Math.floor(rng() * state.board.length)].double = true;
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
  for (const player of state.players) player.score = 0;
  state.roundCount = 0;
  state.usedTopicKeys = [];
  state.lastResult = null;
  state.winnerIds = [];
  state.history = [];
  state.highlights = [];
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
  startRound(state, tile, picker, rng, now);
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
  startRound(state, tile, findPicker(state), rng, now);
}

export function listTopicCatalog(): TopicCatalogMode[] {
  return MODES.map((mode) => ({ id: mode.id, name: mode.name, topics: mode.topics.map((t) => ({ id: t.id, title: t.title })) }));
}

function startRound(state: GameState, tile: Tile, picker: Player | null, rng: Rng, now: number): void {
  const mode = MODE_BY_ID.get(tile.modeId)!;
  const active = state.players.filter((p) => p.connected);
  const start = Math.max(0, active.findIndex((p) => p.id === picker?.id));
  const playerIds = [...active.slice(start), ...active.slice(0, start)].map((p) => p.id);
  if (playerIds.length === 0) throw new RuleError('No players are connected');
  const turnSeconds = Math.round(state.settings.turnSeconds * (mode.turnSecondsFactor ?? 1));
  const data = mode.start(tile.topicId, { playerIds, rng, now, turnSeconds, language: state.settings.language });
  tile.used = true;
  state.usedTopicKeys.push(topicKey(tile.modeId, tile.topicId));
  state.roundCount++;
  state.round = { number: state.roundCount, tile, mode, data, turnSeconds };
  state.phase = 'round';
  finishRoundIfDone(state);
}

/** Lets a player who was away when the round started play, if the mode still allows it. */
export function addPlayerToRound(state: GameState, playerId: string): void {
  if (state.phase !== 'round' || !state.round || !state.players.some((p) => p.id === playerId)) return;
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
  const double = !!round.tile.double;
  for (const entry of entries) {
    if (double) entry.points *= 2;
    const player = state.players.find((p) => p.id === entry.playerId);
    if (player) player.score += entry.points;
  }
  state.lastResult = {
    modeName: round.mode.name,
    topicTitle: round.tile.topicTitle,
    metricLabel: round.mode.metricLabel,
    entries,
    missed: round.mode.missed?.(round.data) ?? [],
    double,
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

export function backToLobby(state: GameState): void {
  state.phase = 'lobby';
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
    round:
      round && state.phase === 'round'
        ? { number: round.number, modeId: round.tile.modeId, modeName: round.mode.name, description: round.mode.description, topicTitle: round.tile.topicTitle, double: !!round.tile.double, turnSeconds: round.turnSeconds, view: publicView! }
        : null,
    lastResult: state.lastResult,
    winnerIds: state.winnerIds,
    awards: state.phase === 'gameOver' ? listAwards(state) : [],
    serverNow: now,
  }, state.settings.language);
}
