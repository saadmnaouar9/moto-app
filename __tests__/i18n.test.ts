import { ar } from '@/i18n/locales/ar';
import { en } from '@/i18n/locales/en';
import { fr } from '@/i18n/locales/fr';

const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

describe('translations', () => {
  it('en and ar expose exactly the same keys as fr', () => {
    expect(keys(en).sort()).toEqual(keys(fr).sort());
    expect(keys(ar).sort()).toEqual(keys(fr).sort());
  });
  it('has no empty strings', () => {
    for (const l of [fr, en, ar]) for (const k of keys(l)) {
      const v = k.split('.').reduce<any>((a, p) => a[p], l);
      expect(v.length).toBeGreaterThan(0);
    }
  });
});
