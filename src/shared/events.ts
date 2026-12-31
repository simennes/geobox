import type { PlayerLook } from './avatars';
import type { PublicState, Settings } from './types';

export type AckResponse<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };
export type Ack<T extends object = object> = (response: AckResponse<T>) => void;

export type PlayerAction =
  /** A draft placement is only counted if the time runs out before the player locks in. */
  | { type: 'place'; slot: number; draft?: boolean }
  | { type: 'answer'; text: string; cell?: number }
  | { type: 'pick'; index: number }
  | { type: 'choose'; index: number }
  /** pairs[i] is the right-hand index paired with left item i. */
  | { type: 'match'; pairs: number[] }
  /** Negative years are BC. */
  /** Only a draft may lack a year. */
  | { type: 'pinYear'; lat: number; lng: number; year: number | null; draft?: boolean }
  | { type: 'guess'; value: number }
  | { type: 'pin'; lat: number; lng: number; draft?: boolean }
  | { type: 'tapRegion'; id: string }
  | { type: 'bid'; amount: number }
  | { type: 'pass' }
  | { type: 'buzz' };

export interface ServerToClientEvents {
  state: (state: PublicState) => void;
  /** The host closed the lobby for good. */
  disbanded: (nothing: null) => void;
  /** Live text typed by the active player, shown on the TV. */
  draft: (draft: { playerId: string; text: string }) => void;
  /** Live zoom and selection of the active player's map, shown on the TV. */
  mapView: (update: { playerId: string; view: MapViewport }) => void;
}

/** The part of the map a phone shows (see MapTransform) plus the region the player has selected. */
export interface MapViewport {
  k: number;
  x: number;
  y: number;
  selected: string | null;
}

export interface TopicCatalogMode {
  id: string;
  name: string;
  topics: { id: string; title: string }[];
}

export interface ClientToServerEvents {
  /** Asks for the current state, e.g. when a timer has run out here but nothing happened. */
  sync: () => void;
  'host:hello': (ack: Ack) => void;
  'host:updateSettings': (settings: Partial<Settings>, ack?: Ack) => void;
  'host:startGame': (ack: Ack) => void;
  'host:pickTile': (tileId: string) => void;
  'host:skipIntro': (ack: Ack) => void;
  'host:endRound': () => void;
  'host:next': () => void;
  'host:acceptAnswer': (playerId: string) => void;
  'host:continue': () => void;
  'host:newBoard': () => void;
  'host:removePlayer': (playerId: string) => void;
  'host:backToLobby': () => void;
  'host:disband': () => void;
  'host:playAgain': () => void;
  /** Null takes the controls back, so only the host screen runs the game. */
  'host:setHostPlayer': (playerId: string | null) => void;
  'host:addBot': () => void;
  'host:listTopics': (ack: Ack<{ modes: TopicCatalogMode[] }>) => void;
  'host:playTopic': (input: { modeId: string; topicId: string }) => void;

  'player:join': (input: { name: string; avatar: string; color?: string; look?: Partial<PlayerLook> }, ack: Ack<{ playerId: string; secret: string }>) => void;
  'player:updateCharacter': (input: { avatar: string; color: string; look: PlayerLook }, ack: Ack) => void;
  'player:rejoin': (input: { playerId: string; secret: string }, ack: Ack) => void;
  'player:pickTile': (tileId: string) => void;
  /** The picker swaps the board when few tiles are left. */
  'player:newBoard': () => void;
  'player:act': (action: PlayerAction, ack: Ack) => void;
  /** Spends the player's one 2x token on the running round. */
  'player:useDouble': (ack: Ack) => void;
  'player:draft': (text: string) => void;
  'player:mapView': (view: MapViewport) => void;
}
