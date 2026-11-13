/** Animal avatars players pick from; each brings the colour used for the player on maps and in text. */
export const AVATARS = [
  { id: 'fox', name: 'Fox', color: '#ff9f6b' },
  { id: 'cat', name: 'Cat', color: '#f6d37a' },
  { id: 'frog', name: 'Frog', color: '#a6dc8f' },
  { id: 'penguin', name: 'Penguin', color: '#8ec5ff' },
  { id: 'owl', name: 'Owl', color: '#b9a6f5' },
  { id: 'rabbit', name: 'Rabbit', color: '#f5a3bd' },
  { id: 'bear', name: 'Bear', color: '#d4a373' },
  { id: 'panda', name: 'Panda', color: '#e6e9ef' },
  { id: 'koala', name: 'Koala', color: '#9fb3c8' },
  { id: 'turtle', name: 'Turtle', color: '#7fd6c8' },
  { id: 'crab', name: 'Crab', color: '#ff7a7a' },
  { id: 'octopus', name: 'Octopus', color: '#e58ce0' },
] as const;

export type AvatarId = (typeof AVATARS)[number]['id'];

export function findAvatar(id: string): (typeof AVATARS)[number] | undefined {
  return AVATARS.find((a) => a.id === id);
}
