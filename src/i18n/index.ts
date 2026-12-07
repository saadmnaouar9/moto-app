/* eslint-disable import/no-named-as-default-member -- i18next's documented chaining API */
import i18n, { changeLanguage } from 'i18next';
import { I18nManager } from 'react-native';
import { initReactI18next } from 'react-i18next';
import { useSettings, type Language } from '@/store/settings';
import { ar } from './locales/ar';
import { en } from './locales/en';
import { fr } from './locales/fr';

export const RTL_LANGUAGES: Language[] = ['ar'];
export const isRTL = (l: Language) => RTL_LANGUAGES.includes(l);

void i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, en: { translation: en }, ar: { translation: ar } },
  lng: 'fr',
  fallbackLng: 'fr',
  interpolation: { escapeValue: false },
  returnNull: false,
});

/** Applies language + layout direction. Returns true when a restart is required for RTL to take effect. */
export function applyLanguage(lang: Language): boolean {
  void changeLanguage(lang);
  const rtl = isRTL(lang);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
    return true;
  }
  return false;
}

export function initI18nFromSettings() {
  applyLanguage(useSettings.getState().language);
}

export default i18n;
