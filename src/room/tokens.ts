/** Lobby codes and secrets, using Web Crypto so Node and Cloudflare share them. */

/** Without ambiguous characters such as 0/O and 1/I/L, so codes are easy to read off a TV. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LOBBY_CODE_LENGTH = 4;
/** Also accepts the older six-character codes, so lobbies open during an update keep working. */
export const LOBBY_CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${LOBBY_CODE_LENGTH}}(?:[${CODE_ALPHABET}]{2})?$`);

export function generateLobbyCode(): string {
  // Bytes at or above the limit are dropped so every character is equally likely.
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = '';
  while (code.length < LOBBY_CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return code;
}

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

export const randomHex = (length: number) => toHex(crypto.getRandomValues(new Uint8Array(length)));

export async function hashToken(token: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}

/** Compares in constant time for equal lengths. */
export function isSameSecret(given: string, expected: string): boolean {
  if (given.length !== expected.length) return false;
  let difference = 0;
  for (let i = 0; i < given.length; i++) difference |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

export async function isHostToken(token: unknown, hash: string): Promise<boolean> {
  if (typeof token !== 'string' || token.length === 0 || token.length > 128) return false;
  return isSameSecret(await hashToken(token), hash);
}
