import {keepPreviousData, useQuery} from '@tanstack/react-query';
import {fetchCars} from '../api/cars';
import {queryKeys} from '../lib/queryKeys';
import type {CarsQuery} from '../types/car';

/**
 * A page of live inventory. Keeps the previous page on screen while the
 * next one loads, so paging and re-sorting don't flash an empty list.
 */
export function useCars(query: CarsQuery) {
  return useQuery({
    queryKey: queryKeys.cars(query),
    queryFn: () => fetchCars(query),
    placeholderData: keepPreviousData,
  });
}
