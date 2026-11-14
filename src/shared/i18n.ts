import { createInstance } from 'i18next';
import norwegian from './nb.json';

export type GameLanguage = 'en' | 'nb';

const templateTranslations = Object.keys(norwegian)
  .filter((key) => /\{\{value\d+\}\}/.test(key) && /[A-Za-z]/.test(key.replace(/\{\{value\d+\}\}/g, '')))
  .sort((first, second) => second.length - first.length)
  .map((key) => {
    const variables: string[] = [];
    const pattern = key.split(/(\{\{value\d+\}\})/).map((part) => {
      if (/^\{\{value\d+\}\}$/.test(part)) {
        variables.push(part.slice(2, -2));
        return '(.*?)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return { key, variables, pattern: new RegExp(`^${pattern}$`) };
  });

const translations = createInstance();
void translations.init({
  initAsync: false,
  lng: 'en',
  fallbackLng: 'en',
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  resources: { en: { translation: {} }, nb: { translation: norwegian } },
});

export function translateGameText(text: string, language: GameLanguage): string {
  if (language === 'en' || !text.trim()) return text;
  const trimmed = text.trim();
  const key = trimmed.replace(/\s+/g, ' ');
  const translate = translations.getFixedT(language);
  let translated = translate(key, { defaultValue: key });
  if (!(key in norwegian)) {
    for (const template of templateTranslations) {
      const match = key.match(template.pattern);
      if (!match) continue;
      translated = translate(template.key, Object.fromEntries(template.variables.map((variable, index) => [variable, match[index + 1]])));
      break;
    }
  }
  return text.replace(trimmed, translated);
}

const DISPLAY_KEYS = new Set(['modeName', 'topicTitle', 'description', 'metricLabel', 'question', 'prompt', 'text', 'label', 'answer', 'explanation', 'lowLabel', 'highLabel', 'unit', 'title', 'detail', 'display']);
const DISPLAY_ARRAY_KEYS = new Set(['suggestions', 'rows', 'columns', 'left', 'right', 'missed']);

export function translatePublicGame<T>(value: T, language: GameLanguage): T {
  if (language === 'en') return value;
  function hasAudioPrompt(current: unknown): boolean {
    if (!current || typeof current !== 'object') return false;
    if ('audioId' in current && current.audioId) return true;
    return Object.values(current).some(hasAudioPrompt);
  }
  function translateValue(current: unknown, key = '', preserveMusicNames = false, preserveSubmittedText = false): unknown {
    if (typeof current === 'string') {
      if (preserveMusicNames && ['label', 'answer', 'text', 'missed', 'suggestions'].includes(key)) return current;
      return DISPLAY_KEYS.has(key) || DISPLAY_ARRAY_KEYS.has(key) ? translateGameText(current, language) : current;
    }
    if (Array.isArray(current)) {
      const translated = current.map((item) => translateValue(item, key, preserveMusicNames, preserveSubmittedText));
      return key === 'suggestions' ? [...new Set(translated)] : translated;
    }
    if (current && typeof current === 'object') {
      const music = preserveMusicNames || ('kind' in current && hasAudioPrompt(current));
      const submissions = preserveSubmittedText || key === 'answers';
      return Object.fromEntries(Object.entries(current).map(([field, item]) => [field, field === 'text' && submissions ? item : translateValue(item, field, music, submissions)]));
    }
    return current;
  }
  return translateValue(value) as T;
}