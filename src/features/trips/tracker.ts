import { AppState, type AppStateStatus, type NativeEventSubscription } from 'react-native';
import { create } from 'zustand';
import { applyFix, newSession, type FixOutcome, type TrackerSession } from '@/domain/trips';
import { useAuth } from '@/store/auth';
import { getLocationApi, type LocationApi } from './locationApi';
import { parsePersisted, serializeSession, type PersistedPhase } from './persist';
import { getSessionStorage } from './sessionStore';

/**
 * Foreground GPS tracking session.
 *  - Starts ONLY from `start(..., { consent: true })` (or `resume(..., { consent: true })` for a recovered session),
 *    which the UI calls from an explicit button after showing what is recorded. The permission prompt appears then.
 *  - Foreground only: no background location, no foreground service. If the app leaves the foreground the session is
 *    flagged (`backgrounded`) and the user is told points may be missing.
 *  - An unfinished session is saved locally (OS secure store) so a killed app does not lose it. After a restart it is
 *    restored as `recovered`: NOT tracking. Nothing is recorded while the app is closed, and resuming is an explicit,
 *    consented action that starts a new segment so the closed period is never bridged or counted.
 */
export type TrackerPhase = 'idle' | 'requesting' | 'tracking' | 'review' | 'recovered' | 'denied' | 'blocked' | 'error';
export type ResumeFailure = 'denied' | 'blocked' | 'error';
export type RestoreResult = 'none' | 'restored' | 'corrupt' | 'otherUser' | 'expired' | 'ignored';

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
  /** This session was read back from local storage after the app was closed. */
  restored: boolean;
  /** Why the last "resume" attempt did not start tracking (the recovered session is kept). */
  resumeFailure: ResumeFailure | null;
  start(motorcycleId: string, opts: { consent: boolean }): Promise<void>;
  stop(): void;
  /** Throws the recorded session away (active, review or recovered) and deletes the local copy. */
  discard(): void;
  /** Reads an unfinished session from local storage (never starts GPS). Safe to call repeatedly. */
  restore(): Promise<RestoreResult>;
  /** Recovered → tracking again, after explicit consent. A new segment starts; the closed period is not tracked. */
  resume(opts: { consent: boolean }): Promise<void>;
  /** Recovered → review with what was recorded so far. */
  finishRecovered(): void;
  /** Drops the in-memory state (sign-out) WITHOUT deleting the local copy. */
  forget(): void;
}

let watcher: { remove(): void } | null = null;
let appSub: NativeEventSubscription | null = null;

function release() {
  try { watcher?.remove(); } catch { /* already gone */ }
  watcher = null;
  appSub?.remove();
  appSub = null;
}

const IDLE = { phase: 'idle' as const, motorcycleId: null, session: null, stoppedAt: null, backgrounded: false, providerError: false, lastOutcome: null, restored: false, resumeFailure: null };

/* ---------------------------------------------------------------- local persistence (serialised, never throws into the UI) */

const WRITE_EVERY_MS = 10_000;
let pending: Promise<void> = Promise.resolve();
let lastWriteAt = 0;
let writeTimer: ReturnType<typeof setTimeout> | null = null;
let silent = false;

const queue = (op: () => Promise<void>) => { pending = pending.then(op).catch(() => undefined); return pending; };
const clearTimer = () => { if (writeTimer) { clearTimeout(writeTimer); writeTimer = null; } };

function writeNow() {
  clearTimer();
  const s = useTracker.getState();
  const userId = useAuth.getState().user?.id;
  if (!userId || !s.session || !s.motorcycleId || (s.phase !== 'tracking' && s.phase !== 'review' && s.phase !== 'recovered')) return;
  const phase: PersistedPhase = s.phase;
  const body = serializeSession({ userId, motorcycleId: s.motorcycleId, phase, stoppedAt: s.stoppedAt, session: s.session }, Date.now());
  lastWriteAt = Date.now();
  void queue(() => getSessionStorage().write(body));
}
function scheduleWrite() {
  const wait = WRITE_EVERY_MS - (Date.now() - lastWriteAt);
  if (wait <= 0) { writeNow(); return; }
  if (!writeTimer) writeTimer = setTimeout(writeNow, wait);
}
function removeStored() {
  clearTimer();
  return queue(() => getSessionStorage().remove());
}
/** Resolves when every queued local write/delete has finished (used by tests and before sign-out). */
export const flushPersistence = () => { if (writeTimer) writeNow(); return pending; };

const ACTIVE = new Set<TrackerPhase>(['tracking', 'review', 'recovered']);

/* ---------------------------------------------------------------- store */

async function attach(api: LocationApi, get: () => TrackerState, set: (p: Partial<TrackerState>) => void) {
  appSub = AppState.addEventListener('change', (s: AppStateStatus) => {
    if (s !== 'active' && get().phase === 'tracking') { set({ backgrounded: true }); writeNow(); } // the OS may kill us next: save now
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
}

let restoring: Promise<RestoreResult> | null = null;

export const useTracker = create<TrackerState>((set, get) => ({
  ...IDLE,

  async start(motorcycleId, opts) {
    if (!opts || opts.consent !== true) throw new Error('Tracking requires explicit user consent');
    const { phase } = get();
    if (phase === 'tracking' || phase === 'requesting' || phase === 'review' || phase === 'recovered') return;
    set({ ...IDLE, phase: 'requesting', motorcycleId });
    const api = getLocationApi();
    try {
      const perm = await api.requestPermission();
      if (perm !== 'granted') { set({ ...IDLE, phase: perm === 'blocked' ? 'blocked' : 'denied', motorcycleId }); return; }
      if (get().phase !== 'requesting') return; // cancelled while the system prompt was open
      set({ phase: 'tracking', session: newSession(Date.now()), stoppedAt: null, backgrounded: false, providerError: false, lastOutcome: null });
      await attach(api, get, set);
      if (get().phase !== 'tracking') release(); // stopped/discarded while the watcher was starting
    } catch {
      release();
      set({ ...IDLE, phase: 'error', motorcycleId });
    }
  },

  async resume(opts) {
    if (!opts || opts.consent !== true) throw new Error('Tracking requires explicit user consent');
    const { phase, session } = get();
    if (phase !== 'recovered' || !session) return;
    set({ phase: 'requesting', resumeFailure: null });
    const api = getLocationApi();
    try {
      const perm = await api.requestPermission();
      if (get().phase !== 'requesting') return; // discarded while the system prompt was open
      if (perm !== 'granted') { set({ phase: 'recovered', resumeFailure: perm === 'blocked' ? 'blocked' : 'denied' }); return; }
      set({ phase: 'tracking', stoppedAt: null, backgrounded: false, providerError: false, lastOutcome: null, session: { ...session, breakNext: true } });
      await attach(api, get, set);
      if (get().phase !== 'tracking') release();
    } catch {
      release();
      if (get().session) set({ phase: 'recovered', resumeFailure: 'error' });
    }
  },

  stop() {
    if (get().phase !== 'tracking') return;
    release();
    set({ phase: 'review', stoppedAt: Date.now() });
  },

  finishRecovered() {
    const { phase, session } = get();
    if (phase !== 'recovered' || !session) return;
    set({ phase: 'review', stoppedAt: session.lastFixAt ?? session.startedAt, resumeFailure: null });
  },

  discard() {
    release();
    restoring = null;
    set({ ...IDLE });
    void removeStored();
  },

  forget() {
    release();
    restoring = null;
    clearTimer();
    silent = true;
    set({ ...IDLE });
    silent = false;
  },

  restore() {
    if (get().phase !== 'idle') return Promise.resolve<RestoreResult>('ignored');
    if (restoring) return restoring; // duplicate/concurrent calls share one read: never two sessions
    const userId = useAuth.getState().user?.id;
    if (!userId) return Promise.resolve<RestoreResult>('none');
    restoring = (async (): Promise<RestoreResult> => {
      try {
        await pending;
        const raw = await getSessionStorage().read();
        if (raw === null) return 'none';
        const res = parsePersisted(raw, { userId, now: Date.now() });
        if (!res.ok) { await removeStored(); return res.reason; } // unreadable, foreign or stale: delete it, never use it
        if (get().phase !== 'idle') return 'ignored';
        const p = res.value;
        if (p.phase === 'review') {
          set({ ...IDLE, phase: 'review', motorcycleId: p.motorcycleId, session: p.session, stoppedAt: p.stoppedAt ?? p.session.lastFixAt ?? p.savedAt, restored: true });
        } else {
          set({ ...IDLE, phase: 'recovered', motorcycleId: p.motorcycleId, session: { ...p.session, breakNext: true }, restored: true });
        }
        return 'restored';
      } catch {
        return 'corrupt';
      } finally {
        restoring = null;
      }
    })();
    return restoring;
  },
}));

/* Keep the local copy in step with the in-memory session. */
useTracker.subscribe((s, prev) => {
  if (silent) return;
  if (!ACTIVE.has(s.phase) || !s.session) {
    if (ACTIVE.has(prev.phase) && s.phase !== 'requesting') void removeStored();
    return;
  }
  if (s.phase !== prev.phase || !prev.session) writeNow();
  else if (s.session !== prev.session) scheduleWrite();
});
