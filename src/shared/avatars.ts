/** Distinct, map-friendly player colours. Each player's colour is unique since it identifies them on maps. */
export const PALETTE = [
  { id: 'coral', name: 'Coral red', hex: '#ff7a6b' },
  { id: 'orange', name: 'Bright orange', hex: '#ff9f43' },
  { id: 'yellow', name: 'Sunflower yellow', hex: '#f6d34a' },
  { id: 'lime', name: 'Lime green', hex: '#b8e35a' },
  { id: 'green', name: 'Grass green', hex: '#4fcf7f' },
  { id: 'teal', name: 'Turquoise', hex: '#3fd2c0' },
  { id: 'sky', name: 'Sky blue', hex: '#62c6f5' },
  { id: 'blue', name: 'Ocean blue', hex: '#5b8cff' },
  { id: 'indigo', name: 'Lavender blue', hex: '#9a8cff' },
  { id: 'purple', name: 'Bright purple', hex: '#c57cf2' },
  { id: 'magenta', name: 'Magenta', hex: '#ee5fd2' },
  { id: 'pink', name: 'Bubblegum pink', hex: '#ff9cc4' },
  { id: 'red', name: 'Cherry red', hex: '#e8434f' },
  { id: 'brown', name: 'Chocolate brown', hex: '#c68a55' },
  { id: 'sand', name: 'Sand beige', hex: '#e9d5a8' },
  { id: 'silver', name: 'Silver', hex: '#dfe6ee' },
] as const;

/** Animal avatars players pick from; duplicates are allowed. `color` is the suggested default player colour. */
export const AVATARS = [
  { id: 'fox', name: 'Fox', color: '#ff9f43' },
  { id: 'cat', name: 'Cat', color: '#f6d34a' },
  { id: 'frog', name: 'Frog', color: '#b8e35a' },
  { id: 'penguin', name: 'Penguin', color: '#62c6f5' },
  { id: 'owl', name: 'Owl', color: '#9a8cff' },
  { id: 'rabbit', name: 'Rabbit', color: '#ff9cc4' },
  { id: 'bear', name: 'Bear', color: '#c68a55' },
  { id: 'panda', name: 'Panda', color: '#dfe6ee' },
  { id: 'koala', name: 'Koala', color: '#5b8cff' },
  { id: 'turtle', name: 'Turtle', color: '#3fd2c0' },
  { id: 'crab', name: 'Crab', color: '#ff7a6b' },
  { id: 'octopus', name: 'Octopus', color: '#ee5fd2' },
] as const;

export const HATS = [
  { id: 'none', name: 'No hat' },
  { id: 'party', name: 'Party hat' },
  { id: 'crown', name: 'Crown' },
  { id: 'cap', name: 'Cap' },
  { id: 'viking', name: 'Viking helmet' },
  { id: 'tophat', name: 'Top hat' },
  { id: 'wizard', name: 'Wizard hat' },
  { id: 'beanie', name: 'Beanie' },
  { id: 'flower', name: 'Flower' },
  { id: 'headphones', name: 'Headphones' },
] as const;

export const EYEWEAR = [
  { id: 'none', name: 'No glasses' },
  { id: 'glasses', name: 'Glasses' },
  { id: 'sunglasses', name: 'Sunglasses' },
  { id: 'hearts', name: 'Heart glasses' },
  { id: 'monocle', name: 'Monocle' },
] as const;

export type AvatarId = (typeof AVATARS)[number]['id'];
export type HatId = (typeof HATS)[number]['id'];
export type EyewearId = (typeof EYEWEAR)[number]['id'];

/** Extras drawn on top of the animal. */
export interface PlayerLook {
  hat: HatId;
  eyes: EyewearId;
}

export const DEFAULT_LOOK: PlayerLook = { hat: 'none', eyes: 'none' };

export function findAvatar(id: string): (typeof AVATARS)[number] | undefined {
  return AVATARS.find((a) => a.id === id);
}

export function findPlayerColor(hex: unknown): (typeof PALETTE)[number] | undefined {
  return typeof hex === 'string' ? PALETTE.find((c) => c.hex === hex.toLowerCase()) : undefined;
}

/** Turns untrusted input into a valid look; unknown ids fall back to the defaults. */
export function normalizeLook(input: unknown): PlayerLook {
  const raw = (input && typeof input === 'object' ? input : {}) as { hat?: unknown; eyes?: unknown };
  return {
    hat: HATS.find((h) => h.id === raw.hat)?.id ?? DEFAULT_LOOK.hat,
    eyes: EYEWEAR.find((e) => e.id === raw.eyes)?.id ?? DEFAULT_LOOK.eyes,
  };
}

/** The requested colour if it is free, else the animal's default colour if free, else the first free colour. */
export function pickFreeColor(taken: Iterable<string>, requested?: unknown, avatarId?: string): string | undefined {
  const takenSet = new Set([...taken].map((c) => c.toLowerCase()));
  const free = (hex: string | undefined) => (hex && !takenSet.has(hex) ? hex : undefined);
  return free(findPlayerColor(requested)?.hex) ?? free(avatarId ? findAvatar(avatarId)?.color : undefined) ?? PALETTE.find((c) => !takenSet.has(c.hex))?.hex;
}
