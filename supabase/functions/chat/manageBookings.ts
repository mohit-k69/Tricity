/**
 * The "Manage Bookings" start of the chat, kept free of Deno and Supabase
 * APIs so the app's Node tests can check it (tests/manageBookings.test.ts).
 */

/** One of the buyer's test drives, as find_my_bookings returns it. */
export interface MyBooking {
  booking_id: string;
  car: string;
  date: string;
  showroom_city: string;
  status: string;
}

/** What find_my_bookings returns. */
export type MyBookingsResult =
  | {signed_in: false}
  | {signed_in: true; error: string}
  | {signed_in: true; found: boolean; bookings: MyBooking[]}
  | {signed_in: true; upcoming: MyBooking[]; others: MyBooking[]};

/**
 * What the app sends when the buyer taps "Manage Bookings" on the welcome
 * screen (MANAGE_BOOKINGS_PROMPT in src/utils/chatBooking.ts), normalised.
 */
export const MANAGE_BOOKINGS_REQUEST = 'help me manage my test drive bookings';

/** Lower case, letters and digits only, single spaces. */
export function normaliseRequest(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** True when the newest message is the Manage Bookings tap. */
export function isManageBookingsTap(
  messages: ReadonlyArray<{role?: unknown; content?: unknown}>,
): boolean {
  const last = messages.at(-1);
  return (
    last?.role === 'user' &&
    typeof last.content === 'string' &&
    normaliseRequest(last.content) === MANAGE_BOOKINGS_REQUEST
  );
}

/**
 * Whether a lookup should open the "view" panel: guests sign in there, a
 * failed lookup gets the panel's own "Try again", and buyers with upcoming
 * test drives see their list.
 */
export function wantsViewPanel(result: MyBookingsResult): boolean {
  if (!result.signed_in || 'error' in result) return true;
  return 'upcoming' in result && result.upcoming.length > 0;
}

/**
 * The booking panel for the Manage Bookings tap, whatever the model chose:
 * the list (with Reschedule / Cancel) when there is something to show or the
 * buyer must sign in, otherwise none, so Rizz just offers to set one up. A
 * "book" panel the model opened for a named car is kept.
 */
export function manageBookingsAction<A extends {type: string}>(
  lookup: MyBookingsResult,
  modelAction: A | null,
  viewAction: A,
): A | null {
  if (modelAction?.type === 'book') return modelAction;
  return wantsViewPanel(lookup) ? {...viewAction} : null;
}
