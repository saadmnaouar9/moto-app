import { z } from 'zod';
import { simplifyRoute, type TrackerSession } from '@/domain/trips';

/**
 * Pure (de)serialisation of an unfinished tracking session. Nothing here touches storage or the GPS.
 * What is stored is only what is needed to offer recovery: the accepted points (simplified so the record stays small
 * enough for the OS secure store), distance, counters and timestamps. It is tied to the signed-in user.
 */
export const PERSIST_VERSION = 1;
/** An unfinished session older than this is dropped rather than offered (location history is not kept indefinitely). */
export const MAX_AGE_MS = 14 * 24 * 3600 * 1000;
export const MAX_STORED_POINTS = 600;
const HARD_MAX_POINTS = 2000;

export type PersistedPhase = 'tracking' | 'review' | 'recovered';

export interface PersistedSession {
  v: typeof PERSIST_VERSION;
  userId: string;
  motorcycleId: string;
  phase: PersistedPhase;
  /** When this record was written. */
  savedAt: number;
  stoppedAt: number | null;
  session: TrackerSession;
}

const num = z.number().refine(Number.isFinite);
const count = z.number().int().min(0).max(10_000_000);
const point = z.object({ lat: num.refine((n) => Math.abs(n) <= 90), lng: num.refine((n) => Math.abs(n) <= 180), t: num, seg: z.number().int().min(0).max(100_000) });
const schema = z.object({
  v: z.literal(PERSIST_VERSION),
  userId: z.string().min(1).max(200),
  motorcycleId: z.string().min(1).max(200),
  phase: z.enum(['tracking', 'review', 'recovered']),
  savedAt: num,
  stoppedAt: num.nullable(),
  session: z.object({
    startedAt: num,
    points: z.array(point).max(HARD_MAX_POINTS),
    distanceKm: num.refine((n) => n >= 0 && n < 100_000),
    accepted: count, rejectedAccuracy: count, rejectedJump: count, interruptions: count,
    lastAccuracy: num.nullable(), lastAcceptedAt: num.nullable(), lastFixAt: num.nullable(),
    breakNext: z.boolean().optional(),
  }),
});

export function serializeSession(p: { userId: string; motorcycleId: string; phase: PersistedPhase; stoppedAt: number | null; session: TrackerSession }, now: number): string {
  const rec: PersistedSession = {
    v: PERSIST_VERSION, userId: p.userId, motorcycleId: p.motorcycleId, phase: p.phase, savedAt: now, stoppedAt: p.stoppedAt,
    session: { ...p.session, points: simplifyRoute(p.session.points, MAX_STORED_POINTS) },
  };
  return JSON.stringify(rec);
}

export type ParseResult = { ok: true; value: PersistedSession } | { ok: false; reason: 'corrupt' | 'otherUser' | 'expired' };

/** Never throws: anything unreadable, inconsistent, foreign or stale comes back as `{ ok: false }`. */
export function parsePersisted(raw: string | null, ctx: { userId: string; now: number }): ParseResult {
  if (!raw) return { ok: false, reason: 'corrupt' };
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return { ok: false, reason: 'corrupt' }; }
  const r = schema.safeParse(json);
  if (!r.success) return { ok: false, reason: 'corrupt' };
  const v = r.data as PersistedSession;
  if (v.userId !== ctx.userId) return { ok: false, reason: 'otherUser' };
  if (v.savedAt > ctx.now + 24 * 3600 * 1000 || ctx.now - v.savedAt > MAX_AGE_MS) return { ok: false, reason: 'expired' };
  // internal consistency: segments never decrease, timestamps never run backwards inside the trace
  for (let i = 1; i < v.session.points.length; i++) {
    const a = v.session.points[i - 1], b = v.session.points[i];
    if (b.seg < a.seg || b.t < a.t) return { ok: false, reason: 'corrupt' };
  }
  if (v.session.points.length > 0 && v.session.accepted === 0) return { ok: false, reason: 'corrupt' };
  return { ok: true, value: v };
}
