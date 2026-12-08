import { ar } from '@/i18n/locales/ar';
import { en } from '@/i18n/locales/en';
import { fr } from '@/i18n/locales/fr';

type Tree = { [k: string]: string | Tree };
const get = (tree: Tree, key: string): unknown => key.split('.').reduce<unknown>((n, p) => (n && typeof n === 'object' ? (n as Tree)[p] : undefined), tree);
const fs = jest.requireActual('fs') as { readFileSync(p: string, e: string): string; readdirSync(p: string): string[]; statSync(p: string): { isDirectory(): boolean } };
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
function files(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((n) => {
    const p = `${dir}/${n}`;
    return fs.statSync(p).isDirectory() ? files(p) : /\.(tsx?|ts)$/.test(n) ? [p] : [];
  });
}
const sources = [`${root}/src/features/expenses`, `${root}/src/features/documents`, `${root}/src/app/expense`, `${root}/src/app/documents`, `${root}/src/features/dashboard`].flatMap(files);
const literal = /\bt\(\s*'([a-zA-Z0-9_.]+)'/g;
const used = new Set<string>();
for (const f of sources) for (const m of fs.readFileSync(f, 'utf8').matchAll(literal)) used.add(m[1]);

describe('Phase 7 translations', () => {
  it('finds the keys used by the new screens', () => expect(used.size).toBeGreaterThan(150));
  it.each([['fr', fr], ['en', en], ['ar', ar]] as const)('%s defines every literal key the new screens use', (_n, tree) => {
    const missing = [...used].filter((k) => typeof get(tree as unknown as Tree, k) !== 'string');
    expect(missing).toEqual([]);
  });

  // keys built at runtime: every possible value must exist
  const families: [string, string[]][] = [
    ['categories', ['fuel', 'maintenance', 'repair', 'insurance', 'registration', 'equipment', 'accessories', 'other']],
    ['documents.status', ['valid', 'expiringSoon', 'expired', 'noExpiry', 'expiresToday', 'expiringIn', 'expiredAgo']],
    ['documents.statusPlural', ['valid', 'expiringSoon', 'expired', 'noExpiry']],
    ['documents.detail.note', ['valid', 'expiringSoon', 'expired', 'noExpiry']],
    ['expenses.periods', ['month', 'year', 'all']], ['expenses.totals', ['month', 'year', 'all']], ['expenses.noneIn', ['month', 'year', 'all']],
    ['expenses.errors', ['expense_automatic', 'expense_future_date', 'expense_category_reserved', 'invalid_data', 'not_found', 'network', 'unauthorized', 'unknown']],
    ['documents.errors', ['file_empty', 'file_type', 'file_too_large', 'file_mismatch', 'upload_failed', 'pick', 'invalid_data', 'document_category_forbidden', 'not_found', 'network', 'unauthorized', 'unknown']],
  ];
  it.each([['fr', fr], ['en', en], ['ar', ar]] as const)('%s defines every runtime-built key family', (_n, tree) => {
    const missing = families.flatMap(([prefix, keys]) => keys.map((k) => `${prefix}.${k}`)).filter((k) => typeof get(tree as unknown as Tree, k) !== 'string');
    expect(missing).toEqual([]);
  });
  it('placeholders match across languages (so no variable is lost in translation)', () => {
    const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');
    const walk = (a: Tree, b: Tree, c: Tree, path = ''): string[] =>
      Object.keys(a).flatMap((k) => {
        const [x, y, z] = [a[k], b[k], c[k]];
        if (typeof x === 'string') return vars(x) === vars(y as string) && vars(x) === vars(z as string) ? [] : [`${path}${k}`];
        return walk(x, y as Tree, z as Tree, `${path}${k}.`);
      });
    for (const block of ['expenses', 'documents'] as const) expect(walk((fr as unknown as Tree)[block] as Tree, (en as unknown as Tree)[block] as Tree, (ar as unknown as Tree)[block] as Tree, `${block}.`)).toEqual([]);
  });
});
