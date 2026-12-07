import { resetDemoRepository } from '@/data';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { queryClient } from './queryClient';

/**
 * Whenever the signed-in identity changes (sign-in, sign-out, expiry, switching between demo and real), drop every
 * cached query, discard the demo store and forget the selected motorcycle. Data from one session can therefore never
 * be shown in the next one.
 */
export function installSessionReset(): () => void {
  const identity = (s: ReturnType<typeof useAuth.getState>) => (s.status === 'signedIn' ? `${s.mode}:${s.user?.id}` : 'none');
  let current = identity(useAuth.getState());
  return useAuth.subscribe((state) => {
    const next = identity(state);
    if (next === current) return;
    current = next;
    queryClient.clear();
    resetDemoRepository();
    useSettings.getState().setSelectedMotorcycleId(null);
  });
}
