import { useSettings, type Language } from '@/store/settings';

/** Dates/month names follow Moroccan locales; numbers use space grouping + comma decimal ("12 480,5"),
 *  because CLDR's fr-MA/ar-MA group with "." which reads as a decimal point in a vehicle app. */
const LOCALE: Record<Language, string> = { fr: 'fr-MA', ar: 'ar-MA', en: 'en-GB' };
const NUM_LOCALE: Record<Language, string> = { fr: 'fr-FR', ar: 'fr-FR', en: 'en-GB' };
const UNIT = {
  km: { fr: 'km', ar: 'كم', en: 'km' },
  l: { fr: 'L', ar: 'ل', en: 'L' },
  l100: { fr: 'L/100 km', ar: 'ل/100 كم', en: 'L/100 km' },
  money: { fr: 'DH', ar: 'د.م.', en: 'MAD' },
} as const;
const NBSP = ' ';

const clean = (s: string) => s.replace(/[  ]/g, NBSP);

export function formatNumber(n: number, lang: Language, maxFraction = 0): string {
  return clean(new Intl.NumberFormat(NUM_LOCALE[lang], { maximumFractionDigits: maxFraction, minimumFractionDigits: 0 }).format(n));
}
export const formatKm = (n: number, lang: Language) => `${formatNumber(n, lang)}${NBSP}${UNIT.km[lang]}`;
export const formatLiters = (n: number, lang: Language, d = 1) => `${formatNumber(n, lang, d)}${NBSP}${UNIT.l[lang]}`;
export const formatConsumption = (n: number, lang: Language) => `${formatNumber(n, lang, 1)}${NBSP}${UNIT.l100[lang]}`;
/** Whole dirhams when the amount is round, otherwise 2 decimals. */
export function formatMoney(n: number, lang: Language): string {
  const frac = Number.isInteger(n) ? 0 : 2;
  const s = clean(new Intl.NumberFormat(NUM_LOCALE[lang], { minimumFractionDigits: frac, maximumFractionDigits: 2 }).format(n));
  return `${s}${NBSP}${UNIT.money[lang]}`;
}
export const formatPercent = (n: number, lang: Language) => `${n > 0 ? '+' : ''}${formatNumber(n, lang)}${NBSP}%`;

/** Moroccan numeric date: dd/MM/yyyy. */
export function formatDate(iso: string, lang: Language): string {
  const [y, m, d] = iso.split('-');
  return lang === 'ar' ? clean(new Intl.DateTimeFormat('ar-MA', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(+y, +m - 1, +d))) : `${d}/${m}/${y}`;
}
/** "7 déc." style, for compact lists. */
export function formatDateShort(iso: string, lang: Language): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d));
}
export function formatMonthYear(key: string, lang: Language): string {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
}

export function formatMonthShort(key: string, lang: Language): string {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat(LOCALE[lang], { month: 'short' }).format(new Date(y, m - 1, 1));
}

/** Bound formatters following the user's language. */
export function useFormat() {
  const lang = useSettings((s) => s.language);
  return {
    lang,
    number: (n: number, d = 0) => formatNumber(n, lang, d),
    km: (n: number) => formatKm(n, lang),
    liters: (n: number, d = 1) => formatLiters(n, lang, d),
    consumption: (n: number) => formatConsumption(n, lang),
    money: (n: number) => formatMoney(n, lang),
    percent: (n: number) => formatPercent(n, lang),
    date: (iso: string) => formatDate(iso, lang),
    dateShort: (iso: string) => formatDateShort(iso, lang),
    monthYear: (key: string) => formatMonthYear(key, lang),
    monthShort: (key: string) => formatMonthShort(key, lang),
  };
}
