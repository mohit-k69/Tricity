import {UserFacingError} from './errors.ts';

export const CAR_CITIES = ['Chandigarh', 'Mohali', 'Panchkula'] as const;
/** Exact `public.cars.city` values. */
export type CarCity = (typeof CAR_CITIES)[number];

/** Exact `public.cars.stock_status` values. */
export type StockStatus = 'available' | 'reserved' | 'sold';

/** Exact `public.cars.fuel_type` values. */
export type FuelType = 'CNG' | 'Diesel' | 'EV' | 'Hybrid' | 'Petrol';

/**
 * The only columns the browser may read from `public.cars`. Never `*`:
 * `embedding`, `content_hash` and `owner_reviews` must stay server-side.
 */
export const CAR_COLUMNS =
  'id, make, model, variant, year, price_inr, fuel_type, transmission, body_type, seating_capacity, mileage_kmpl, ev_range_km, city, sector_location, stock_status, color, summary_description, image_url, created_at';

/** A row of `public.cars`, limited to CAR_COLUMNS (exact column names). */
export interface Car {
  id: string;
  make: string;
  model: string;
  variant: string | null;
  year: number;
  price_inr: number;
  fuel_type: FuelType;
  transmission: string;
  body_type: string | null;
  seating_capacity: number | null;
  mileage_kmpl: number | null;
  ev_range_km: number | null;
  city: CarCity;
  sector_location: string | null;
  stock_status: StockStatus;
  color: string | null;
  summary_description: string | null;
  image_url: string | null;
  created_at: string;
}

/** "All" or one of the cities; filtering happens in Postgres. */
export type CarCityFilter = 'All' | CarCity;

export type CarSortOption = 'latest' | 'price-asc' | 'price-desc' | 'year-desc';

export interface CarsQuery {
  city: CarCityFilter;
  /** Zero-based page index. */
  page: number;
  pageSize: number;
  sort?: CarSortOption;
}

export interface CarsPage {
  cars: Car[];
  /** Every matching row (not just this page), from `count: 'exact'`. */
  total: number;
}

export class CarsError extends UserFacingError {
  constructor(message: string) {
    super(message);
    this.name = 'CarsError';
  }
}
