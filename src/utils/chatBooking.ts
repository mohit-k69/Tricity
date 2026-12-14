import type {Booking} from '../types/booking.ts';
import type {Car} from '../types/car.ts';
import {formatBookingDate, toDbDate} from './bookingRules.ts';

type CarLabel = Pick<Car, 'make' | 'model'>;

/** Confirmed test drives from today on, soonest first: the ones that can still change. */
export function upcomingBookings(bookings: readonly Booking[], today: Date): Booking[] {
  const from = toDbDate(today);
  const upcoming = bookings.filter(
    (booking) => booking.status === 'confirmed' && booking.preferred_date >= from,
  );
  // `upcoming` is our own copy, so sorting it in place is safe.
  // oxlint-disable-next-line unicorn/no-array-sort
  upcoming.sort((a, b) => a.preferred_date.localeCompare(b.preferred_date));
  return upcoming;
}

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2);

/**
 * The booking the customer's words point to ("the Amaze", "Friday's one"):
 * the only booking, or the only one whose car or date matches the hint.
 * Null when it isn't clear, so the panel asks them to pick.
 */
export function matchBooking(
  bookings: readonly Booking[],
  cars: ReadonlyMap<string, CarLabel>,
  hint: string | undefined,
): Booking | null {
  if (bookings.length === 1) return bookings[0];
  if (!hint) return null;
  const hintWords = new Set(words(hint));
  if (hintWords.size === 0) return null;
  const matches = bookings.filter((booking) => {
    const car = cars.get(booking.car_id);
    const label = [
      car?.make ?? '',
      car?.model ?? '',
      formatBookingDate(booking.preferred_date),
      booking.showroom_city,
    ].join(' ');
    return words(label).some((word) => hintWords.has(word));
  });
  return matches.length === 1 ? matches[0] : null;
}

/** "Honda Amaze" for a booking's car (a fallback when the car isn't known). */
export function bookingCarName(car: CarLabel | undefined | null): string {
  const name = [car?.make, car?.model].filter(Boolean).join(' ');
  return name || 'your car';
}
