/** Parsing of user-typed values. Forms hold strings; these turn them into validated numbers/dates. */

/** "12,5" / "12.5" / "1 250,75" -> number. '' -> null. Anything else -> NaN. */
export function parseDecimal(raw: string): number | null {
  const s = raw.trim().replace(/[\s  ]/g, '').replace(',', '.');
  if (s === '') return null;
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

/** Whole numbers only ("12 480" ok, "12.5" not). '' -> null, invalid -> NaN. */
export function parseInteger(raw: string): number | null {
  const s = raw.trim().replace(/[\s  ]/g, '');
  if (s === '') return null;
  return /^\d+$/.test(s) ? Number(s) : NaN;
}

/** Progressive mask while typing: "07122026" -> "07/12/2026". */
export function maskDateInput(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** "07/12/2026" (or ISO "2026-12-07") -> "2026-12-07", rejecting impossible dates like 31/02. '' -> null, bad -> undefined. */
export function parseDateInput(raw: string): string | null | undefined {
  const s = raw.trim();
  if (!s) return null;
  let y: number, m: number, d: number;
  const fr = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (fr) [d, m, y] = [+fr[1], +fr[2], +fr[3]];
  else if (iso) [y, m, d] = [+iso[1], +iso[2], +iso[3]];
  else return undefined;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d || y < 1900) return undefined;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function isoToDateInput(iso: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Progressive mask while typing: "0930" -> "09:30". */
export function maskTimeInput(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

/** "09:30" -> "09:30" (24 h). '' -> null, invalid ("25:00", "9:5") -> undefined. */
export function parseTimeInput(raw: string): string | null | undefined {
  const s = raw.trim();
  if (!s) return null;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : undefined;
}
