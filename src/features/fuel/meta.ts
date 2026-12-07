import type { FuelStats } from '@/domain/fuel';

/**
 * Why consumption cannot be shown yet, and what exactly is missing. The UI renders `t(key, { count })`;
 * the figures are never replaced by a guess.
 */
export function insufficiencyMessage(stats: Pick<FuelStats, 'reason' | 'fillCount' | 'fullFills'>): { key: string; count?: number } {
  if (stats.reason === 'noRecords' || stats.fillCount === 0) return { key: 'fuel.insufficient.noRecords' };
  if (stats.reason === 'noValidInterval') return { key: 'fuel.insufficient.implausible' };
  if (stats.fullFills === 0) return { key: 'fuel.insufficient.onlyPartial' };
  return { key: 'fuel.insufficient.needTwo', count: Math.max(1, 2 - stats.fullFills) };
}
