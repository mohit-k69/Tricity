import type {Booking} from '../types/booking.ts';
import type {Car} from '../types/car.ts';
import {formatBookingDate, toDbDate} from './bookingRules.ts';

type CarLabel = Pick<Car, 'make' | 'model'>;

/**
 * What "Manage Bookings" on the welcome screen asks Rizz. The chat Edge
 * Function recognises it (MANAGE_BOOKINGS_REQUEST), looks up the buyer's test
 * drives and opens the bookings panel, so keep the two in step.
 */
export const MANAGE_BOOKINGS_PROMPT = 'Help me manage my test-drive bookings';

/** What the bookings panel's "Book a new test drive" asks Rizz. */
export const NEW_TEST_DRIVE_PROMPT = "I'd like to book a new test drive";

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

/** The question under the booking cards in the chat, for one card or several. */
export function manageBookingsQuestion(count: number): string {
  return count === 1
    ? 'The card above shows your current booking. Would you like to reschedule it, cancel it, or book another test drive?'
    : 'The cards above show your current bookings. Would you like to reschedule or cancel one, or book another test drive?';
}

/** "Honda Amaze" for a booking's car (a fallback when the car isn't known). */
export function bookingCarName(car: CarLabel | undefined | null): string {
  const name = [car?.make, car?.model].filter(Boolean).join(' ');
  return name || 'your car';
}

/**
 * The short Booking ID customers see and quote, e.g. "TD-1A2B3C4D": the
 * first 8 letters/digits of the database id. Only ever matched against the
 * customer's own bookings, so it never needs to be unique across everyone.
 */
export function bookingReference(bookingId: string): string {
  const code = bookingId.replace(/[^a-z0-9]/gi, '').toUpperCase();
  return `TD-${code.slice(0, 8)}`;
}

/** The booking a customer's typed Booking ID ("td-1a2b3c4d", "1A2B 3C4D") points to. */
export function findByReference(
  bookings: readonly Booking[],
  reference: string | undefined,
): Booking | null {
  if (!reference) return null;
  const wanted = reference
    .toUpperCase()
    .replace(/^\s*TD\s*-?/, '')
    .replace(/[^A-Z0-9]/g, '');
  if (wanted.length < 6) return null;
  return (
    bookings.find((booking) => bookingReference(booking.booking_id).slice(3).startsWith(wanted)) ??
    null
  );
}
