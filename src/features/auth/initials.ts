/** Up to two initials from the first and last words that start with a letter (any script, e.g. Arabic). */
export function initials(name: string | null | undefined, email = ''): string {
  const words = (name ?? '').trim().split(/\s+/).map((w) => w.replace(/^[^\p{L}]+/u, '')).filter(Boolean);
  const src = words.length ? words : [email.trim().replace(/^[^\p{L}]+/u, '')].filter(Boolean);
  if (!src.length) return '?';
  const first = [...src[0]][0];
  const last = src.length > 1 ? [...src[src.length - 1]][0] : '';
  return (first + last).toUpperCase();
}
