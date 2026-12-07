import { useAuth } from '@/store/auth';
import { DemoRepository } from './demo/demoRepository';
import { RepoError, type Repository } from './repository';
import { SupabaseRepository } from './supabase/supabaseRepository';

let demo: DemoRepository | null = null;
let remote: { userId: string; repo: SupabaseRepository } | null = null;

/** Demo data is created fresh on every demo sign-in and discarded on sign-out: it can never persist or leak. */
export function resetDemoRepository() {
  demo = null;
}

/** The repository for the CURRENT session. Throws when nobody is signed in, so no query can run unauthenticated. */
export function getRepository(): Repository {
  const { status, mode, user } = useAuth.getState();
  if (status !== 'signedIn' || !user) throw new RepoError('unauthorized');
  if (mode === 'demo') return (demo ??= new DemoRepository());
  if (remote?.userId !== user.id) remote = { userId: user.id, repo: new SupabaseRepository(user.id) };
  return remote.repo;
}

/** Cache scope: keeps every user's / mode's data in separate query-cache entries. */
export function cacheScope(): string {
  const { mode, user } = useAuth.getState();
  return `${mode}:${user?.id ?? 'anon'}`;
}
