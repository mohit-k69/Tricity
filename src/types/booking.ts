export const SHOWROOM_CITIES = ['Chandigarh', 'Mohali', 'Panchkula'] as const;
export type ShowroomCity = (typeof SHOWROOM_CITIES)[number];

export type BookingStatus = 'confirmed' | 'cancelled';

/** A row of `public.bookings` (exact column names). */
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
  customer_phone: string;
  showroom_city: ShowroomCity;
}

/** What the caller supplies; booking_id, user_id, status and created_at are set for them. */
export type NewBooking = Pick<
  Booking,
  'car_id' | 'preferred_date' | 'customer_name' | 'customer_phone' | 'showroom_city'
>;

/** The only fields a booking can be changed by. */
export type BookingUpdates = Partial<Pick<Booking, 'preferred_date' | 'showroom_city' | 'status'>>;

export class BookingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingError';
  }
}
