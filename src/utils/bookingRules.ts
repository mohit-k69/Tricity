import {
  BookingError,
  SHOWROOM_CITIES,
  type BookingStatus,
  type BookingUpdates,
  type NewBooking,
  type ShowroomCity,
} from '../types/booking.ts';

/** How far ahead a test drive can be booked. */
export const MAX_DAYS_AHEAD = 60;

export const isShowroomCity = (value: unknown): value is ShowroomCity =>
  (SHOWROOM_CITIES as readonly unknown[]).includes(value);

const isStatus = (value: unknown): value is BookingStatus =>
  value === 'confirmed' || value === 'cancelled';

/** A real calendar date written as YYYY-MM-DD ("2026-02-30" is rejected). */
export function isDbDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The date as the user sees it on their device (not shifted to UTC), as YYYY-MM-DD. */
export function toDbDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Parses YYYY-MM-DD as a local calendar day (midnight on this device). Null when invalid. */
export function fromDbDate(value: string): Date | null {
  if (!isDbDate(value)) return null;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}

/** The local day `days` after `from` (0 = same day), as YYYY-MM-DD. */
export function dbDateAfter(from: Date, days: number): string {
  return toDbDate(new Date(from.getFullYear(), from.getMonth(), from.getDate() + days));
}

/** First and last day a test drive can be booked for, as YYYY-MM-DD. */
export function bookableDateRange(today: Date): {min: string; max: string} {
  return {min: toDbDate(today), max: dbDateAfter(today, MAX_DAYS_AHEAD)};
}

/** Null when `value` (YYYY-MM-DD, or '' when empty) is bookable, else what to fix. */
export function preferredDateProblem(value: string, today: Date): string | null {
  const {min, max} = bookableDateRange(today);
  return isDbDate(value) && value >= min && value <= max
    ? null
    : `Choose a date between today and the next ${MAX_DAYS_AHEAD} days.`;
}

const BOOKING_DATE_FORMAT = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** "Fri, 20 Dec 2026" for a YYYY-MM-DD value (the value itself if it can't be read). */
export function formatBookingDate(value: string): string {
  const date = fromDbDate(value);
  return date ? BOOKING_DATE_FORMAT.format(date) : value;
}

/**
 * How soon a booked day is, for a booking card: "Today", "Tomorrow" or
 * "In 8 days". Null for a past or invalid date.
 */
export function daysUntilLabel(value: string, today: Date): string | null {
  const date = fromDbDate(value);
  if (!date) return null;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  // Rounding absorbs the hour lost or gained on a daylight-saving change.
  const days = Math.round((date.getTime() - start.getTime()) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

/** Returns the cleaned booking, or throws a BookingError saying what to fix. */
export function validateNewBooking(input: NewBooking): NewBooking {
  const car_id = input.car_id?.trim();
  const customer_name = input.customer_name?.trim().replace(/\s+/g, ' ');
  // Optional: the booking form no longer asks for it (the account is the contact).
  const customer_phone = input.customer_phone?.trim() ?? '';
  if (!car_id) throw new BookingError('Choose a car to test drive.');
  if (!customer_name) throw new BookingError('Enter your name.');
  if (!isDbDate(input.preferred_date)) throw new BookingError('Choose a valid date.');
  if (!isShowroomCity(input.showroom_city)) throw new BookingError('Choose a showroom city.');
  return {
    car_id,
    customer_name,
    customer_phone,
    preferred_date: input.preferred_date,
    showroom_city: input.showroom_city,
  };
}

/** Keeps only the editable fields (never user_id etc.) and checks them. */
export function validateBookingUpdates(updates: BookingUpdates): BookingUpdates {
  const clean: BookingUpdates = {};
  if (updates.preferred_date !== undefined) {
    if (!isDbDate(updates.preferred_date)) throw new BookingError('Choose a valid date.');
    clean.preferred_date = updates.preferred_date;
  }
  if (updates.showroom_city !== undefined) {
    if (!isShowroomCity(updates.showroom_city)) throw new BookingError('Choose a showroom city.');
    clean.showroom_city = updates.showroom_city;
  }
  if (updates.status !== undefined) {
    if (!isStatus(updates.status)) throw new BookingError('Unknown booking status.');
    clean.status = updates.status;
  }
  if (Object.keys(clean).length === 0) throw new BookingError('Nothing to update.');
  return clean;
}
