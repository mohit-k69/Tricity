import type {CarsQuery} from '../types/car';

/**
 * Every cache key used with React Query, in one place, so a key that is
 * written (a query) and one that is refreshed (after a change) always match.
 */
export const queryKeys = {
  /** One page of inventory for a city, sort order and page. */
  cars: (query: CarsQuery) =>
    ['cars', query.city, query.sort ?? 'latest', query.page, query.pageSize] as const,
  /** A signed-in user's test-drive bookings. */
  myBookings: (userId: string | null) => ['my-bookings', userId] as const,
};
