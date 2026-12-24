import { translateGameText, type GameLanguage } from '../shared/i18n';

let language: GameLanguage = 'en';

export function setUiLanguage(next: GameLanguage): void {
  language = next;
  document.documentElement.lang = next;
}

export function translateUiText(text: string): string {
  return translateGameText(text, language);
}

const ENGLISH_PLACES = ['1st', '2nd', '3rd'];

export function formatPlace(place: number): string {
  return language === 'nb' ? `${place}.` : ENGLISH_PLACES[place - 1] ?? `${place}th`;
}
