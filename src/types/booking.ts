import {CAR_CITIES, type CarCity} from './car.ts';
import {UserFacingError} from './errors.ts';

/** Showrooms are in the same three cities as the inventory. */
export const SHOWROOM_CITIES = CAR_CITIES;
export type ShowroomCity = CarCity;

/** 'completed' is set by showroom staff after the drive. */
export type BookingStatus = 'confirmed' | 'cancelled' | 'completed';

/**
 * A row of `public.bookings` (exact column names). The legacy
 * `customer_phone` column is kept in the database for historical rows, but
 * the app never collects, reads or shows it: the signed-in account is the
 * customer's identity.
 */
export interface Booking {
  booking_id: string;
  user_id: string;
  /** e.g. "CAR-001" */
  car_id: string;
  /** YYYY-MM-DD */
  preferred_date: string;
  status: BookingStatus;
  created_at: string;
  customer_name: string;
  showroom_city: ShowroomCity;
}

/** What the caller supplies; booking_id, user_id, status and created_at are set for them. */
export type NewBooking = Pick<
  Booking,
  'car_id' | 'preferred_date' | 'customer_name' | 'showroom_city'
>;

/** The columns the app reads (PostgREST select list): never customer_phone. */
export const BOOKING_COLUMNS =
  'booking_id,user_id,car_id,preferred_date,status,created_at,customer_name,showroom_city';

/** The only fields a booking can be changed by. */
export type BookingUpdates = Partial<Pick<Booking, 'preferred_date' | 'showroom_city' | 'status'>>;

/** The database's answer to "can this car be test driven on this day?". */
export type TestDriveAvailability =
  'available' | 'slot_taken' | 'car_unavailable' | 'out_of_range' | 'invalid_showroom';

/** Shown when a booking fails for a reason the user can't fix themselves. */
export const BOOKING_FALLBACK_MESSAGE = 'Something went wrong with your booking. Please try again.';

export class BookingError extends UserFacingError {
  constructor(message: string) {
    super(message);
    this.name = 'BookingError';
  }
}
