import type {SupabaseClient} from '@supabase/supabase-js';
import {CAR_COLUMNS, CarsError, type Car, type CarsPage, type CarsQuery} from '../types/car.ts';
import {orderingFor, pageRange} from '../utils/carFormat.ts';

/** The slice of the Supabase client inventory needs (also what tests fake). */
export type CarsClient = Pick<SupabaseClient, 'from'>;

/** Just enough of each car to label a booking. */
export type CarSummary = Pick<
  Car,
  'id' | 'make' | 'model' | 'variant' | 'year' | 'city' | 'image_url'
>;

/** Columns for booking labels: a subset of CAR_COLUMNS. */
export const CAR_SUMMARY_COLUMNS = 'id, make, model, variant, year, city, image_url';

const FAILED = "Couldn't load cars right now. Please try again.";

export function createCarsService(client: CarsClient) {
  return {
    /**
     * One page of `public.cars`, newest first by default. City filtering and
     * pagination run in Postgres; `count: 'exact'` gives the total for the pager.
     * Only CAR_COLUMNS are read: never `*`, never embeddings or reviews.
     */
    async fetchCars({city, page, pageSize, sort = 'latest'}: CarsQuery): Promise<CarsPage> {
      const {from, to} = pageRange(page, pageSize);

      let query = client.from('cars').select(CAR_COLUMNS, {count: 'exact'});
      if (city !== 'All') query = query.eq('city', city);
      for (const {column, ascending} of orderingFor(sort)) {
        query = query.order(column, {ascending});
      }

      const {data, error, count} = await query.range(from, to);
      if (error) {
        // Asking past the last page (rows removed since) is not a failure: just no rows.
        if (error.code === 'PGRST103') return {cars: [], total: count ?? 0};
        throw new CarsError(FAILED);
      }
      return {cars: (data ?? []) as unknown as Car[], total: count ?? 0};
    },

    /** Full card data (CAR_COLUMNS only) for specific cars, keyed by id. */
    async fetchCarsByIds(ids: readonly string[]): Promise<Map<string, Car>> {
      const unique = [...new Set(ids)].filter(Boolean);
      if (unique.length === 0) return new Map();
      const {data, error} = await client.from('cars').select(CAR_COLUMNS).in('id', unique);
      if (error) throw new CarsError(FAILED);
      return new Map(((data ?? []) as unknown as Car[]).map((car) => [car.id, car]));
    },

    /** The cars a set of bookings refers to, keyed by id. */
    async fetchCarSummaries(ids: readonly string[]): Promise<Map<string, CarSummary>> {
      const unique = [...new Set(ids)].filter(Boolean);
      if (unique.length === 0) return new Map();
      const {data, error} = await client.from('cars').select(CAR_SUMMARY_COLUMNS).in('id', unique);
      if (error) throw new CarsError(FAILED);
      return new Map(((data ?? []) as unknown as CarSummary[]).map((car) => [car.id, car]));
    },
  };
}
