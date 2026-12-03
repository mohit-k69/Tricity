import {keepPreviousData, useQuery} from '@tanstack/react-query';
import {fetchCars} from '../api/cars';
import type {CarsQuery} from '../types/car';

export const carsQueryKey = (query: CarsQuery) =>
  ['cars', query.city, query.sort ?? 'latest', query.page, query.pageSize] as const;

/**
 * A page of live inventory. Keeps the previous page on screen while the
 * next one loads, so paging and re-sorting don't flash an empty list.
 */
export function useCars(query: CarsQuery) {
  return useQuery({
    queryKey: carsQueryKey(query),
    queryFn: () => fetchCars(query),
    placeholderData: keepPreviousData,
  });
}
