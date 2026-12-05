import type {SupabaseClient} from '@supabase/supabase-js';
import {AuthError} from '../types/auth.ts';
import {
  BOOKING_COLUMNS,
  BOOKING_FALLBACK_MESSAGE,
  BookingError,
  type Booking,
  type BookingUpdates,
  type NewBooking,
  type ShowroomCity,
  type TestDriveAvailability,
} from '../types/booking.ts';
import {
  isDbDate,
  isShowroomCity,
  validateBookingUpdates,
  validateNewBooking,
} from '../utils/bookingRules.ts';

/**
 * The slice of the Supabase client bookings need (also what tests fake).
 * Every call runs as the signed-in user: PostgREST checks their JWT and
 * row-level security limits them to their own rows (auth.uid() = user_id).
 * The database also enforces the booking rules (see
 * supabase/migrations/20261203140000_booking_rules.sql).
 */
export type BookingClient = {
  auth: Pick<SupabaseClient['auth'], 'getSession'>;
  from: SupabaseClient['from'];
  rpc: SupabaseClient['rpc'];
};

type DbError = {code?: string; message?: string; status?: number} | null | undefined;

const SIGN_IN_AGAIN = 'Please sign in again to manage your bookings.';

/** Messages for the database's booking-rule errors (SQLSTATE codes). */
const RULE_MESSAGES: Record<string, string> = {
  TD001: 'This car is no longer available for test drives.',
  TD002: 'Choose a date between today and the next 60 days.',
  TD003: 'This booking has already been cancelled or completed, so it can no longer be changed.',
  TD004: 'Only the date and showroom of a booking can be changed.',
  TD005: 'You already have 5 upcoming test drives. Cancel one to book another.',
  TD006: 'Some booking details are missing or invalid. Please check them and try again.',
  // Unique index: someone already has this car on that day.
  '23505': 'That date is already booked for this car. Please choose another day.',
};

/** A database / API failure as something the customer can act on. */
export function toBookingError(error: DbError): Error {
  const code = error?.code ?? '';
  if (
    code === '42501' ||
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    error?.status === 401 ||
    /jwt/i.test(error?.message ?? '')
  ) {
    return new AuthError('not-signed-in', SIGN_IN_AGAIN);
  }
  return new BookingError(RULE_MESSAGES[code] ?? BOOKING_FALLBACK_MESSAGE);
}

export interface RescheduleChanges {
  preferred_date: string;
  showroom_city: ShowroomCity;
}

export function createBookingService(client: BookingClient) {
  /** The verified user's id from the current session (refreshed by supabase-js if needed). */
  async function requireUserId(): Promise<string> {
    const {data} = await client.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) throw new AuthError('not-signed-in', 'Please sign in to manage your bookings.');
    return userId;
  }

  /** Updates one of the user's bookings, only while it is still confirmed. */
  async function updateConfirmed(bookingId: string, changes: BookingUpdates): Promise<Booking> {
    const userId = await requireUserId();
    const {data, error} = await client
      .from('bookings')
      .update(changes)
      .eq('booking_id', bookingId)
      // RLS already limits this to the user's rows; the filters make it explicit.
      .eq('user_id', userId)
      .eq('status', 'confirmed')
      .select(BOOKING_COLUMNS)
      .maybeSingle();
    if (error) throw toBookingError(error);
    // Not theirs, not found, or no longer confirmed.
    if (!data) {
      throw new BookingError(
        "We couldn't find an active booking to change. Please refresh and try again.",
      );
    }
    return data as Booking;
  }

  return {
    requireUserId,

    /** The signed-in user's bookings, newest first. */
    async fetchMyBookings(): Promise<Booking[]> {
      const userId = await requireUserId();
      const {data, error} = await client
        .from('bookings')
        .select(BOOKING_COLUMNS)
        .eq('user_id', userId)
        .order('created_at', {ascending: false});
      if (error) throw toBookingError(error);
      return data as Booking[];
    },

    /** Books a test drive for the signed-in user and returns the created row. */
    async createBooking(payload: NewBooking): Promise<Booking> {
      const userId = await requireUserId();
      const booking = validateNewBooking(payload);
      // user_id must match auth.uid() for RLS; the database re-checks availability.
      const {data, error} = await client
        .from('bookings')
        .insert({...booking, user_id: userId, status: 'confirmed'})
        .select(BOOKING_COLUMNS)
        .single();
      if (error) throw toBookingError(error);
      return data as Booking;
    },

    /** Changes a booking's date / showroom / status (the My bookings screen). */
    async updateBooking(bookingId: string, updates: BookingUpdates): Promise<Booking> {
      const userId = await requireUserId();
      const changes = validateBookingUpdates(updates);
      const {data, error} = await client
        .from('bookings')
        .update(changes)
        .eq('booking_id', bookingId)
        .eq('user_id', userId)
        .select(BOOKING_COLUMNS)
        .maybeSingle();
      if (error) throw toBookingError(error);
      // RLS hides other people's rows, so "no row" means missing or not yours.
      if (!data) throw new BookingError("We couldn't find that booking.");
      return data as Booking;
    },

    /** Moves a confirmed booking to a new date and showroom. */
    async rescheduleBooking(bookingId: string, changes: RescheduleChanges): Promise<Booking> {
      return updateConfirmed(
        bookingId,
        validateBookingUpdates({
          preferred_date: changes.preferred_date,
          showroom_city: changes.showroom_city,
        }),
      );
    },

    /** Cancels a confirmed booking (the row is kept with status 'cancelled'). */
    async cancelBooking(bookingId: string): Promise<Booking> {
      return updateConfirmed(bookingId, {status: 'cancelled'});
    },

    /** Permanently removes a booking (to keep a record, cancel it instead). */
    async deleteBooking(bookingId: string): Promise<void> {
      const userId = await requireUserId();
      const {data, error} = await client
        .from('bookings')
        .delete()
        .eq('booking_id', bookingId)
        .eq('user_id', userId)
        .select('booking_id');
      if (error) throw toBookingError(error);
      if (!data || data.length === 0) throw new BookingError("We couldn't find that booking.");
    },

    /**
     * Asks the database whether a car can be test driven on a day, without
     * revealing anyone else's booking. Pass `bookingId` when rescheduling it.
     */
    async checkAvailability(check: {
      carId: string;
      preferredDate: string;
      showroomCity: string;
      bookingId?: string;
    }): Promise<TestDriveAvailability> {
      if (!isDbDate(check.preferredDate)) return 'out_of_range';
      if (!isShowroomCity(check.showroomCity)) return 'invalid_showroom';
      await requireUserId();
      const {data, error} = await client.rpc('test_drive_availability', {
        p_car_id: check.carId,
        p_date: check.preferredDate,
        p_showroom_city: check.showroomCity,
        p_booking_id: check.bookingId ?? null,
      });
      if (error) throw toBookingError(error);
      const known: readonly TestDriveAvailability[] = [
        'available',
        'slot_taken',
        'car_unavailable',
        'out_of_range',
        'invalid_showroom',
      ];
      if (!known.includes(data as TestDriveAvailability))
        throw new BookingError(BOOKING_FALLBACK_MESSAGE);
      return data as TestDriveAvailability;
    },
  };
}

export type BookingService = ReturnType<typeof createBookingService>;

/** What to tell the customer when a date can't be booked. */
export const AVAILABILITY_MESSAGES: Record<Exclude<TestDriveAvailability, 'available'>, string> = {
  slot_taken: 'That day is already booked for this car. Please pick another date.',
  car_unavailable: 'This car is no longer available for test drives.',
  out_of_range: 'Choose a date between today and the next 60 days.',
  invalid_showroom: 'Choose a showroom: Chandigarh, Mohali or Panchkula.',
};
