import { translateGameText, type GameLanguage } from '../shared/i18n';

let language: GameLanguage = 'en';

export function setUiLanguage(next: GameLanguage): void {
  language = next;
  document.documentElement.lang = next;
}

export function translateUiText(text: string): string {
  return translateGameText(text, language);
}