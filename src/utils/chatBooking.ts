/**
 * Pure helpers for Rizz's in-chat booking panel: which bookings to offer,
 * which one the customer meant, starting values and the wording of each
 * confirmation. Kept free of React and Supabase so they can be unit tested.
 */
import type {Booking, ShowroomCity} from '../types/booking.ts';
import type {Car} from '../types/car.ts';
import type {BookingIntent, ChatMessage} from '../types/chat.ts';
import {
  dbDateAfter,
  formatBookingDate,
  isShowroomCity,
  preferredDateProblem,
  toDbDate,
} from './bookingRules.ts';

/** The car details a booking line needs (a CarSummary or a full Car). */
export type BookingCar = Pick<Car, 'id' | 'make' | 'model'> & {
  variant?: string | null;
  year?: number | null;
};

type BookingMessage = Extract<ChatMessage, {role: 'booking'}>;

/** The last booking panel in the conversation (ES2022 has no findLast). */
function lastPanel(messages: readonly ChatMessage[]): BookingMessage | undefined {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (message.role === 'booking') return message;
  }
  return undefined;
}

/** A sorted copy (ES2022 has no toSorted). */
function sorted<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  const copy = [...items];
  // oxlint-disable-next-line no-array-sort -- sorts a fresh copy
  copy.sort(compare);
  return copy;
}

/**
 * Adds a booking panel to the conversation. Earlier open panels close (only
 * one is live at a time); a follow-up reschedule / cancel without its own
 * hint keeps the booking the customer already picked.
 */
export function withBookingPanel(
  messages: readonly ChatMessage[],
  panel: Omit<BookingMessage, 'role' | 'status' | 'selectedBookingId'>,
): ChatMessage[] {
  const last = lastPanel(messages);
  const previous = last?.status === 'open' ? last : undefined;
  const carries =
    previous?.selectedBookingId &&
    (panel.intent.type === 'reschedule' || panel.intent.type === 'cancel') &&
    !panel.intent.bookingHint;
  return [
    ...messages.map((message) =>
      message.role === 'booking' && message.status === 'open'
        ? {...message, status: 'closed' as const}
        : message,
    ),
    {
      ...panel,
      role: 'booking',
      status: 'open',
      ...(carries ? {selectedBookingId: previous.selectedBookingId} : {}),
    },
  ];
}

/** The newest open booking panel's id (the only one that is shown), or null. */
export function activeBookingPanelId(messages: readonly ChatMessage[]): string | null {
  const last = lastPanel(messages);
  return last?.status === 'open' ? last.id : null;
}

const byDate = (a: Booking, b: Booking) =>
  a.preferred_date < b.preferred_date ? -1 : a.preferred_date > b.preferred_date ? 1 : 0;

/**
 * Bookings that can be rescheduled or cancelled: confirmed ones, soonest
 * first. For 'view', every booking: upcoming confirmed first, then the rest
 * newest first.
 */
export function bookingsFor(
  type: BookingIntent['type'],
  bookings: readonly Booking[],
  today: Date,
): Booking[] {
  const confirmed = sorted(
    bookings.filter((booking) => booking.status === 'confirmed'),
    byDate,
  );
  if (type !== 'view') return confirmed;
  const todayValue = toDbDate(today);
  const upcoming = confirmed.filter((booking) => booking.preferred_date >= todayValue);
  const rest = sorted(
    bookings.filter((booking) => !upcoming.includes(booking)),
    (a, b) => byDate(b, a),
  );
  return [...upcoming, ...rest];
}

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1);

const IGNORED_HINT_WORDS = new Set([
  'the',
  'my',
  'one',
  'for',
  'on',
  'at',
  'test',
  'drive',
  'booking',
  'showroom',
  'car',
  'in',
  'of',
]);

/**
 * The booking the customer pointed at ("the Creta", "Friday's", "the
 * Mohali one"), when exactly one booking matches every word; else null.
 */
export function matchBookingHint(
  bookings: readonly Booking[],
  cars: ReadonlyMap<string, BookingCar>,
  hint: string | undefined,
): Booking | null {
  const wanted = words(hint ?? '').filter((word) => !IGNORED_HINT_WORDS.has(word));
  if (wanted.length === 0) return null;
  const matches = bookings.filter((booking) => {
    const car = cars.get(booking.car_id);
    const text = words(
      [
        car?.make,
        car?.model,
        car?.variant,
        booking.showroom_city,
        booking.preferred_date,
        formatBookingDate(booking.preferred_date),
        weekdayName(booking.preferred_date),
      ]
        .filter(Boolean)
        .join(' '),
    );
    return wanted.every((word) =>
      text.some((candidate) => candidate.startsWith(word.replace(/s$/, ''))),
    );
  });
  return matches.length === 1 ? matches[0]! : null;
}

function weekdayName(value: string): string {
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {weekday: 'long'});
}

/** "2022 Hyundai Creta" style name for a booking's car, or "Car CAR-001". */
export function bookingCarName(
  booking: Pick<Booking, 'car_id'>,
  car: BookingCar | undefined,
): string {
  if (!car) return `Car ${booking.car_id}`;
  return [car.make, car.model].filter(Boolean).join(' ') || `Car ${booking.car_id}`;
}

/**
 * Starting date and showroom for a reschedule: what the customer asked for
 * when it is bookable, otherwise the current booking (or tomorrow if that
 * day has passed).
 */
export function rescheduleStart(
  booking: Booking,
  intent: Pick<BookingIntent, 'preferredDate' | 'showroomCity'>,
  today: Date,
): {date: string; city: ShowroomCity; fromCustomer: boolean} {
  const asked =
    intent.preferredDate && preferredDateProblem(intent.preferredDate, today) === null
      ? intent.preferredDate
      : undefined;
  const current =
    booking.preferred_date >= toDbDate(today) ? booking.preferred_date : dbDateAfter(today, 1);
  const city =
    intent.showroomCity ??
    (isShowroomCity(booking.showroom_city) ? booking.showroom_city : 'Chandigarh');
  return {date: asked ?? current, city, fromCustomer: Boolean(asked)};
}

const when = (date: string, city: string) => `${formatBookingDate(date)} at the ${city} showroom`;

export const bookingPanelText = {
  rescheduleQuestion: (carName: string, booking: Booking, date: string, city: string) =>
    `Move your ${carName} test drive from ${when(booking.preferred_date, booking.showroom_city)} to ${when(date, city)}?`,
  rescheduled: (carName: string, date: string, city: string) =>
    `Done. Your ${carName} test drive is now on ${when(date, city)}. The showroom will call you to confirm a time.`,
  cancelQuestion: (carName: string, booking: Booking) =>
    `Cancel your ${carName} test drive on ${when(booking.preferred_date, booking.showroom_city)}?`,
  cancelled: (carName: string, booking: Booking) =>
    `Your ${carName} test drive on ${formatBookingDate(booking.preferred_date)} is cancelled.`,
  kept: (carName: string) => `No problem, your ${carName} test drive stays as it is.`,
};
