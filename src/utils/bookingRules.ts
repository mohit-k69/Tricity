import {
  BookingError,
  SHOWROOM_CITIES,
  type BookingStatus,
  type BookingUpdates,
  type NewBooking,
  type ShowroomCity,
} from '../types/booking.ts';

const isShowroomCity = (value: unknown): value is ShowroomCity =>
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

/** The date as the user sees it on their device (not shifted to UTC), as YYYY-MM-DD. */
export function toDbDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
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

/** Returns the cleaned booking, or throws a BookingError saying what to fix. */
export function validateNewBooking(input: NewBooking): NewBooking {
  const car_id = input.car_id?.trim();
  const customer_name = input.customer_name?.trim().replace(/\s+/g, ' ');
  const customer_phone = input.customer_phone?.trim();
  if (!car_id) throw new BookingError('Choose a car to test drive.');
  if (!customer_name) throw new BookingError('Enter your name.');
  if (!customer_phone) throw new BookingError('Enter your phone number.');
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
