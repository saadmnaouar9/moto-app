import { contrastRatio, palettes } from '@/theme/tokens';
import { resolveMode } from '@/theme/ThemeProvider';

describe('palette accessibility', () => {
  (['light', 'dark'] as const).forEach((mode) => {
    const p = palettes[mode];
    it(`${mode}: body text >= 7:1 on bg and surface`, () => {
      expect(contrastRatio(p.text, p.bg)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(p.text, p.surface)).toBeGreaterThanOrEqual(7);
    });
    it(`${mode}: secondary and tertiary text >= 4.5:1 on surface`, () => {
      expect(contrastRatio(p.textSecondary, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.textTertiary, p.surface)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${mode}: label on accent button >= 4.5:1`, () => {
      expect(contrastRatio(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${mode}: brand accent is #FF6B35 and accent text is readable on bg and surface`, () => {
      expect(p.accent).toBe('#FF6B35');
      expect(contrastRatio(p.accentText, p.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentText, p.bg)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${mode}: status colours readable as text on surface`, () => {
      for (const c of [p.accentText, p.success, p.warning, p.danger, p.info]) {
        expect(contrastRatio(c, p.surface)).toBeGreaterThanOrEqual(3);
      }
    });
  });
});

describe('resolveMode', () => {
  it('follows explicit preference', () => {
    expect(resolveMode('light', 'dark')).toBe('light');
    expect(resolveMode('dark', 'light')).toBe('dark');
  });
  it('follows system, defaulting to dark when unknown', () => {
    expect(resolveMode('system', 'light')).toBe('light');
    expect(resolveMode('system', null)).toBe('dark');
  });
});
