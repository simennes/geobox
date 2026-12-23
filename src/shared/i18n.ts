import { createInstance } from 'i18next';
import norwegian from './nb.json';

export type GameLanguage = 'en' | 'nb';

const localizedTemplateValues: Record<string, number[]> = {
  '{{value0}} was already named': [0],
  '{{value0}} is not on the list': [0],
  '{{value0}} is not in North and Central America': [0],
  '{{value0}} is not in the EU': [0],
  '{{value0}} is not in NATO': [0],
  '{{value0}} is not in Schengen': [0],
  '{{value0}} is not in the Commonwealth': [0],
  '{{value0}} is not a monarchy': [0],
  '{{value0}} does not use the euro': [0],
  '{{value0}} has a coastline': [0],
  '{{value0}} does not have French as an official language': [0],
  '{{value0}} does not have Spanish as an official language': [0],
  '{{value0}} does not have Arabic as an official language': [0],
  '{{value0}} does not start with {{value1}}': [0],
  '{{value0}} does not start with the same letter as its country': [0],
  '{{value0}} does not start and end with the same letter': [0],
  '{{value0}} does not end in -ia': [0],
  '{{value0}} does not end in -stan or -land': [0],
  '{{value0}} has {{value1}} letters, not {{value2}}': [0],
  '{{value0}} has no double letter': [0],
  '{{value0}} has no Z, X or Q': [0],
  '{{value0}} is only one word': [0],
  '{{value0}} is not in Europe': [0],
  '{{value0}} is not in Africa': [0],
  '{{value0}} is not in Asia': [0],
  '{{value0}} is not in South America': [0],
  '{{value0}} is not in Oceania': [0],
  '{{value0}} does not border {{value1}}': [0, 1],
  "{{value0}} doesn't fit {{value1}} + {{value2}}": [0, 1, 2],
  '{{value0}} is already on the grid': [0],
  '{{value0}} is already on the board. Try another': [0],
  '{{value0}} is a mine': [0],
  '{{value0}} was already used': [0],
  '{{value0}} km from {{value1}}': [1],
  'Spot on: {{value0}}': [0],
  'Where is {{value0}}?': [0],
  'That was {{value0}}': [0],
  'Could have been {{value0}}': [0],
  'One of its neighbours is {{value0}}': [0],
  'Its capital starts with {{value0}}': [],
  'This country is in {{value0}} and looks like this on the map': [0],
  'This country is in {{value0}}': [0],
  '{{value0}} found here: {{value1}}': [0, 1],
  '{{value0}}: what does a Big Mac cost, in Norwegian kroner?': [0],
  '{{value0}}: how many years do people live on average?': [0],
  '{{value0}}: half the people are younger than what age?': [0],
  '{{value0}}: how many hours does a worker work in a year?': [0],
  '{{value0}}: what percentage of the members of parliament are women?': [0],
  '{{value0}}: how tall is the average man, in centimetres?': [0],
  '{{value0}}: how many kilos of meat are there per person in a year?': [0],
  '{{value0}}: how many kilos of fish and seafood are there per person in a year?': [0],
  '{{value0}}: how many kilos of milk are there per person in a year?': [0],
  '{{value0}}: what percentage of new cars are electric?': [0],
  '{{value0}}: what percentage of the electricity is nuclear?': [0],
  '{{value0}}: what percentage of the electricity is renewable?': [0],
  '{{value0}}: what percentage of the land is forest?': [0],
  '{{value0}}: how many metres above sea level is the highest point?': [0],
};
const numericTemplates = new Set([
  '{{value0}} BC', '{{value0}} years', '{{value0}} neighbour', '{{value0}} neighbours',
  '{{value0}} seats (approx.)', '{{value0}} (approx.)', '{{value0}} million (approx.)',
  '{{value0}} km/h (approx.)', '{{value0}} g (approx.)', '{{value0}} kg (approx.)',
  '{{value0}} million', '{{value0}} million t', '{{value0}} billion t', '{{value0}} children', '{{value0}} per km²',
]);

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
    // Photo answers name both the country and the place, e.g. "France (Eiffel Tower)".
    const placeInCountry = key.match(/^([^()]+) \(([^()]+)\)$/);
    if (placeInCountry && placeInCountry[1] in norwegian) {
      return text.replace(trimmed, `${translate(placeInCountry[1])} (${translateGameText(placeInCountry[2], language)})`);
    }
    for (const template of templateTranslations) {
      const match = key.match(template.pattern);
      if (!match) continue;
      if (numericTemplates.has(template.key) && !/^[\d.,\s]+$/.test(match[1])) continue;
      translated = translate(template.key, Object.fromEntries(template.variables.map((variable, index) => {
        const value = match[index + 1];
        const localize = localizedTemplateValues[template.key]?.includes(index) && !value.startsWith('"');
        return [variable, localize
          ? template.key === 'Where is {{value0}}?'
            ? translateMapPlace(value, language)
            : value.split(', ').map((part) => translateGameText(part, language)).join(', ')
          : value];
      })));
      break;
    }
  }
  return text.replace(trimmed, translated);
}

function translateMapPlace(text: string, language: GameLanguage): string {
  const translated = translateGameText(text, language);
  return translated !== text ? translated : text.split(', ').map((part) => translateGameText(part, language)).join(', ');
}

const DISPLAY_KEYS = new Set(['modeName', 'topicTitle', 'description', 'metricLabel', 'question', 'prompt', 'text', 'label', 'answer', 'explanation', 'lowLabel', 'highLabel', 'unit', 'title', 'detail', 'display', 'lastMiss']);
const DISPLAY_ARRAY_KEYS = new Set(['suggestions', 'rows', 'columns', 'left', 'right', 'missed', 'clues']);

export function translatePublicGame<T>(value: T, language: GameLanguage): T {
  if (language === 'en') return value;
  function hasAudioPrompt(current: unknown): boolean {
    if (!current || typeof current !== 'object') return false;
    if ('audioId' in current && current.audioId) return true;
    return Object.values(current).some(hasAudioPrompt);
  }
  function translateValue(current: unknown, key = '', preserveMusicNames = false, preserveSubmittedText = false, isBlurView = false, isMapPinView = false, choiceAnswers = false): unknown {
    if (typeof current === 'string') {
      if (preserveMusicNames && ['label', 'answer', 'text', 'missed', 'suggestions'].includes(key)) return current;
      if (isMapPinView && (key === 'prompt' || key === 'label')) return translateMapPlace(current, language);
      return DISPLAY_KEYS.has(key) || DISPLAY_ARRAY_KEYS.has(key) ? translateGameText(current, language) : current;
    }
    if (Array.isArray(current)) {
      const translated = current.map((item) => translateValue(item, key, preserveMusicNames, preserveSubmittedText, isBlurView, isMapPinView, choiceAnswers));
      return key === 'suggestions' ? [...new Set(translated)] : translated;
    }
    if (current && typeof current === 'object') {
      const music = preserveMusicNames || ('kind' in current && hasAudioPrompt(current));
      const blur = isBlurView || ('kind' in current && current.kind === 'blur');
      const mapPin = isMapPinView || ('kind' in current && current.kind === 'mapPin');
      // Taps and picks reveal the game's own place names, so only typed answers are kept as written.
      const choices = choiceAnswers || ('kind' in current && (current.kind === 'partyMap' || current.kind === 'partyPick'));
      const submissions = !choices && (preserveSubmittedText || key === 'answers' || (blur && key === 'results'));
      return Object.fromEntries(Object.entries(current).map(([field, item]) => [field, field === 'text' && submissions ? item : translateValue(item, field, music, submissions, blur, mapPin, choices)]));
    }
    return current;
  }
  return translateValue(value) as T;
}