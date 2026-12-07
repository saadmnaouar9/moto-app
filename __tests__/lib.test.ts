import { formatConsumption, formatDate, formatKm, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { isoToDateInput, maskDateInput, parseDateInput, parseDecimal, parseInteger } from '@/lib/input';
import { PHOTO_MAX_BYTES, validatePhotoAsset } from '@/lib/photo';

const norm = (s: string) => s.replace(/[  ]/g, ' ');

describe('Moroccan formatting', () => {
  it('French: space thousands, comma decimals, DH, L/100 km', () => {
    expect(norm(formatKm(12480, 'fr'))).toBe('12 480 km');
    expect(norm(formatMoney(1234.5, 'fr'))).toBe('1 234,50 DH');
    expect(norm(formatMoney(420, 'fr'))).toBe('420 DH');
    expect(norm(formatConsumption(4.56, 'fr'))).toBe('4,6 L/100 km');
  });
  it('English uses MAD and dot decimals; Arabic uses the Arabic unit labels', () => {
    expect(norm(formatMoney(1234.5, 'en'))).toBe('1,234.50 MAD');
    expect(formatKm(100, 'ar')).toContain('كم');
    expect(formatMoney(100, 'ar')).toContain('د.م.');
  });
  it('dates are dd/MM/yyyy and percentages carry a sign', () => {
    expect(formatDate('2026-12-07', 'fr')).toBe('07/12/2026');
    expect(formatDate('2026-12-07', 'en')).toBe('07/12/2026');
    expect(norm(formatPercent(12, 'fr'))).toBe('+12 %');
    expect(norm(formatPercent(-8, 'fr'))).toBe('-8 %');
    expect(formatNumber(0, 'fr')).toBe('0');
  });
});

describe('input parsing', () => {
  it('parseDecimal accepts comma and dot, rejects junk', () => {
    expect(parseDecimal('12,5')).toBe(12.5);
    expect(parseDecimal(' 1 250.75 ')).toBe(1250.75);
    expect(parseDecimal('')).toBeNull();
    for (const bad of ['abc', '12,5,1', '-3', '1e3', '4.']) expect(parseDecimal(bad)).toBeNaN();
  });
  it('parseInteger accepts grouped digits only', () => {
    expect(parseInteger('12 480')).toBe(12480);
    expect(parseInteger('')).toBeNull();
    for (const bad of ['12.5', '12,5', '-1', 'x']) expect(parseInteger(bad)).toBeNaN();
  });
  it('maskDateInput inserts slashes as the user types', () => {
    expect(maskDateInput('0')).toBe('0');
    expect(maskDateInput('071')).toBe('07/1');
    expect(maskDateInput('07122026')).toBe('07/12/2026');
    expect(maskDateInput('07/12/2026999')).toBe('07/12/2026');
  });
  it('parseDateInput validates real calendar dates', () => {
    expect(parseDateInput('07/12/2026')).toBe('2026-12-07');
    expect(parseDateInput('2026-12-07')).toBe('2026-12-07');
    expect(parseDateInput('29/02/2024')).toBe('2024-02-29');
    expect(parseDateInput('')).toBeNull();
    for (const bad of ['31/02/2026', '29/02/2025', '00/01/2026', '7/12/2026', '12/13/2026', '01/01/1800']) expect(parseDateInput(bad)).toBeUndefined();
  });
  it('isoToDateInput round-trips', () => {
    expect(isoToDateInput('2026-12-07')).toBe('07/12/2026');
    expect(parseDateInput(isoToDateInput('2024-02-29'))).toBe('2024-02-29');
    expect(isoToDateInput(null)).toBe('');
  });
});

describe('photo validation', () => {
  it('accepts jpeg/png/webp and converts HEIC', () => {
    for (const m of ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'IMAGE/JPEG']) expect(validatePhotoAsset({ mimeType: m, width: 800, height: 600 }).ok).toBe(true);
  });
  it('rejects other types, tiny images and absurd originals', () => {
    expect(validatePhotoAsset({ mimeType: 'application/pdf' })).toEqual({ ok: false, problem: 'type' });
    expect(validatePhotoAsset({ mimeType: 'image/gif' })).toEqual({ ok: false, problem: 'type' });
    expect(validatePhotoAsset({ mimeType: 'image/jpeg', width: 20, height: 20 })).toEqual({ ok: false, problem: 'dimensions' });
    expect(validatePhotoAsset({ mimeType: 'image/jpeg', fileSize: 50 * 1024 * 1024 })).toEqual({ ok: false, problem: 'size' });
  });
  it('unknown mime type from the picker is allowed (processing re-encodes to JPEG)', () => {
    expect(validatePhotoAsset({ width: 800, height: 600 }).ok).toBe(true);
    expect(PHOTO_MAX_BYTES).toBe(5 * 1024 * 1024);
  });
});
