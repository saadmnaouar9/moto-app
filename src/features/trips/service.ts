import type { Repository } from '@/data/repository';
import type { Trip, TripInput } from '@/domain/types';

/** Saves a trip. A trip never touches expenses: costs stay in fuel and maintenance records. */
export async function saveTrip(repo: Repository, args: { existing?: Trip; input: TripInput }): Promise<Trip> {
  return args.existing ? repo.updateTrip(args.existing.id, args.input) : repo.createTrip(args.input);
}
export const deleteTrip = (repo: Repository, t: Trip) => repo.deleteTrip(t.id);
export const setFavorite = (repo: Repository, t: Trip, isFavorite: boolean) => repo.updateTrip(t.id, { isFavorite });
