/** Public (anon) Supabase config. The service-role key must never appear in this app. */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

const looksReal = (u: string, k: string) =>
  /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(u) && k.length > 20 && !/YOUR-/i.test(u + k);

export const env = {
  supabaseUrl: url,
  supabaseAnonKey: anonKey,
  isSupabaseConfigured: looksReal(url, anonKey),
  /** Demo mode (local sample data, no backend) is only offered in development builds. */
  demoAllowed: __DEV__,
};
