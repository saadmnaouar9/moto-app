import { AppState, type AppStateStatus, type NativeEventSubscription } from 'react-native';
import { create } from 'zustand';
import { applyFix, newSession, type FixOutcome, type TrackerSession } from '@/domain/trips';
import { getLocationApi } from './locationApi';

/**
 * Foreground GPS tracking session.
 *  - Starts ONLY from `start(..., { consent: true })`, which the UI calls from an explicit "Start tracking" press after
 *    explaining what is recorded. Nothing else can start it; the permission prompt appears at that moment, not before.
 *  - Foreground only: no background location, no foreground service. If the app leaves the foreground the session is
 *    flagged (`backgrounded`) and the user is told points may be missing.
 *  - Lives in memory only: it is lost if the app is killed (stated in the UI).
 */
export type TrackerPhase = 'idle' | 'requesting' | 'tracking' | 'review' | 'denied' | 'blocked' | 'error';

interface TrackerState {
  phase: TrackerPhase;
  motorcycleId: string | null;
  session: TrackerSession | null;
  stoppedAt: number | null;
  /** The app left the foreground while tracking: positions during that time were not recorded. */
  backgrounded: boolean;
  /** The location provider reported an error while tracking (e.g. GPS switched off). */
  providerError: boolean;
  lastOutcome: FixOutcome | null;
  start(motorcycleId: string, opts: { consent: boolean }): Promise<void>;
  stop(): void;
  /** Throws the recorded session away (review or active). */
  discard(): void;
}

let watcher: { remove(): void } | null = null;
let appSub: NativeEventSubscription | null = null;

function release() {
  try { watcher?.remove(); } catch { /* already gone */ }
  watcher = null;
  appSub?.remove();
  appSub = null;
}

const IDLE = { phase: 'idle' as const, motorcycleId: null, session: null, stoppedAt: null, backgrounded: false, providerError: false, lastOutcome: null };

export const useTracker = create<TrackerState>((set, get) => ({
  ...IDLE,

  async start(motorcycleId, opts) {
    if (!opts || opts.consent !== true) throw new Error('Tracking requires explicit user consent');
    const { phase } = get();
    if (phase === 'tracking' || phase === 'requesting' || phase === 'review') return;
    set({ ...IDLE, phase: 'requesting', motorcycleId });
    const api = getLocationApi();
    try {
      const perm = await api.requestPermission();
      if (perm !== 'granted') { set({ ...IDLE, phase: perm === 'blocked' ? 'blocked' : 'denied', motorcycleId }); return; }
      if (get().phase !== 'requesting') return; // cancelled while the system prompt was open
      const startedAt = Date.now();
      set({ phase: 'tracking', session: newSession(startedAt), stoppedAt: null, backgrounded: false, providerError: false, lastOutcome: null });
      appSub = AppState.addEventListener('change', (s: AppStateStatus) => {
        if (s !== 'active' && get().phase === 'tracking') set({ backgrounded: true });
      });
      watcher = await api.watch(
        (fix) => {
          const st = get();
          if (st.phase !== 'tracking' || !st.session) return;
          const { session, outcome } = applyFix(st.session, fix);
          set({ session, lastOutcome: outcome, providerError: false });
        },
        () => { if (get().phase === 'tracking') set({ providerError: true }); },
      );
      if (get().phase !== 'tracking') release(); // stopped/discarded while the watcher was starting
    } catch {
      release();
      set({ ...IDLE, phase: 'error', motorcycleId });
    }
  },

  stop() {
    if (get().phase !== 'tracking') return;
    release();
    set({ phase: 'review', stoppedAt: Date.now() });
  },

  discard() {
    release();
    set({ ...IDLE });
  },
}));
