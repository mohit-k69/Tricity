import {supabase} from '../lib/supabase';
import {createCarsService} from '../services/carsService';

export type {CarSummary} from '../services/carsService';

const service = createCarsService(supabase);

/** One page of live inventory (see createCarsService for the exact query). */
export const fetchCars = service.fetchCars;

/** Car labels for the user's bookings, keyed by car id. */
export const fetchCarSummaries = service.fetchCarSummaries;

/** Live card data for specific cars (e.g. Rizz AI recommendations), keyed by id. */
export const fetchCarsByIds = service.fetchCarsByIds;
