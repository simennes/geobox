export interface AnswerEntry {
  id: string;
  /** First name is the display name; the rest are accepted alternatives. */
  names: string[];
}

const ARTICLE_PATTERN = /^(the|republic of|kingdom of|state of) /;

export function normalizeAnswer(text: string): string {
  return text
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(ARTICLE_PATTERN, '')
    .replace(/^saint /, 'st ');
}

/** Edit distance where swapping two neighbouring letters counts as one edit. */
export function computeEditDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 4;
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/** Maps letters that sound alike to one spelling, so "Tsjaikovskij" and "Tchaikovsky" end up close. */
function simplifySpelling(text: string): string {
  return text
    .replace(/tsj|tch/g, 'k')
    .replace(/sch|sj|sh/g, 's')
    .replace(/ch/g, 'k')
    .replace(/ph/g, 'f')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/ck|c|q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 's')
    .replace(/w/g, 'v')
    .replace(/ij|y|j/g, 'i')
    .replace(/([^aeiou ])h/g, '$1')
    .replace(/(.)\1+/g, '$1');
}

function findAllowedTypos(length: number): number {
  if (length >= 12) return 3;
  if (length >= 8) return 2;
  if (length >= 5) return 1;
  return 0;
}

/** Returns the id of the entry the text refers to, or null if no single entry is a clear match. */
export function matchAnswer(text: string, entries: AnswerEntry[]): string | null {
  const input = normalizeAnswer(text);
  if (!input) return null;
  for (const entry of entries) {
    if (entry.names.some((n) => normalizeAnswer(n) === input)) return entry.id;
  }
  const simpleInput = simplifySpelling(input);
  let bestId: string | null = null;
  let bestDistance = Infinity;
  let tied = false;
  for (const entry of entries) {
    for (const name of entry.names) {
      const normalized = normalizeAnswer(name);
      const distance = Math.min(computeEditDistance(input, normalized), computeEditDistance(simpleInput, simplifySpelling(normalized)));
      if (distance > findAllowedTypos(normalized.length)) continue;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestId = entry.id;
        tied = false;
      } else if (distance === bestDistance && entry.id !== bestId) {
        tied = true;
      }
    }
  }
  return tied ? null : bestId;
}

/** The entry a badly spelled answer most likely meant, for when the host accepts it. Far looser than matchAnswer. */
export function findClosestEntry<T extends AnswerEntry>(text: string, entries: T[]): T | undefined {
  const input = simplifySpelling(normalizeAnswer(text));
  let best: T | undefined;
  let bestShare = 0.4;
  for (const entry of entries) {
    for (const name of entry.names) {
      const target = simplifySpelling(normalizeAnswer(name));
      const share = computeEditDistance(input, target) / Math.max(input.length, target.length, 1);
      if (share < bestShare) {
        best = entry;
        bestShare = share;
      }
    }
  }
  return best;
}

export const MIN_AUTOCOMPLETE_LETTERS = 2;

const NAME_SUFFIX_PATTERN = /^(jr|sr|[ivx]+)\.?$/i;
const INITIAL_PATTERN = /^\p{L}\.?$/u;

function listSurnames(name: string): string[] {
  const words = name
    .split(' ')
    .filter((w, i, all) => i === 0 || !(INITIAL_PATTERN.test(w) || (i === all.length - 1 && NAME_SUFFIX_PATTERN.test(w))));
  if (words.length < 2) return [];
  return [...new Set([words.slice(1).join(' '), words[words.length - 1]])].filter((s) => normalizeAnswer(s).length >= 3);
}

/** Lets a person be named by surname alone, unless another entry shares that surname. */
export function addUniqueSurnames<T extends AnswerEntry>(entries: T[]): T[] {
  const owners = new Map<string, Set<string>>();
  for (const entry of entries) {
    for (const name of [...entry.names, ...entry.names.flatMap(listSurnames)]) {
      const key = normalizeAnswer(name);
      owners.set(key, (owners.get(key) ?? new Set()).add(entry.id));
    }
  }
  return entries.map((entry) => {
    const surnames = entry.names.flatMap(listSurnames).filter((s) => owners.get(normalizeAnswer(s))!.size === 1);
    return { ...entry, names: [...new Set([...entry.names, ...surnames])] };
  });
}

/** Display names whose words start with the typed text, best matches first. */
export function suggestAnswers(text: string, names: string[], limit = 5, minimumLetters = MIN_AUTOCOMPLETE_LETTERS): string[] {
  const input = normalizeAnswer(text);
  if (!input || (text.match(/\p{L}/gu)?.length ?? 0) < minimumLetters) return [];
  const starts: string[] = [];
  const wordStarts: string[] = [];
  for (const name of names) {
    const normalized = normalizeAnswer(name);
    if (normalized.startsWith(input)) starts.push(name);
    else if (normalized.split(' ').some((w) => w.startsWith(input))) wordStarts.push(name);
  }
  return [...starts, ...wordStarts].slice(0, limit);
}
