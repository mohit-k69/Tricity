import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  isManageBookingsTap,
  MANAGE_BOOKINGS_REQUEST,
  manageBookingsAction,
  normaliseRequest,
  wantsViewPanel,
  type MyBooking,
  type MyBookingsResult,
} from '../supabase/functions/chat/manageBookings.ts';
import {MANAGE_BOOKINGS_PROMPT} from '../src/utils/chatBooking.ts';

const upcoming: MyBooking = {
  booking_id: 'TD-1A2B3C4D',
  car: '2025 Honda Amaze',
  date: '2026-12-19',
  showroom_city: 'Chandigarh',
  status: 'confirmed',
};

type Action = {type: string; car_id: string | null};
const VIEW: Action = {type: 'view', car_id: null};

test('the welcome button sends what the chat function recognises', () => {
  assert.equal(normaliseRequest(MANAGE_BOOKINGS_PROMPT), MANAGE_BOOKINGS_REQUEST);
  assert.ok(isManageBookingsTap([{role: 'user', content: MANAGE_BOOKINGS_PROMPT}]));
});

test('only the newest user message counts as the tap', () => {
  assert.ok(
    isManageBookingsTap([{role: 'user', content: '  help me MANAGE my test drive bookings!'}]),
  );
  assert.ok(
    !isManageBookingsTap([
      {role: 'user', content: MANAGE_BOOKINGS_PROMPT},
      {role: 'assistant', content: 'Sure'},
      {role: 'user', content: 'Cancel the Amaze'},
    ]),
  );
  assert.ok(!isManageBookingsTap([{role: 'assistant', content: MANAGE_BOOKINGS_PROMPT}]));
  assert.ok(!isManageBookingsTap([{role: 'user', content: 'Help me find the right car'}]));
  assert.ok(!isManageBookingsTap([{role: 'user', content: 42}]));
  assert.ok(!isManageBookingsTap([]));
});

test('the bookings list opens for guests, failed lookups and upcoming test drives', () => {
  assert.ok(wantsViewPanel({signed_in: false}));
  assert.ok(wantsViewPanel({signed_in: true, error: 'Could not load bookings.'}));
  assert.ok(wantsViewPanel({signed_in: true, upcoming: [upcoming], others: []}));
  assert.ok(!wantsViewPanel({signed_in: true, upcoming: [], others: []}));
  assert.ok(
    !wantsViewPanel({signed_in: true, upcoming: [], others: [{...upcoming, status: 'cancelled'}]}),
  );
});

test('the tap always gets the right panel, whatever the model chose', () => {
  const guest: MyBookingsResult = {signed_in: false};
  const none: MyBookingsResult = {signed_in: true, upcoming: [], others: []};
  const some: MyBookingsResult = {signed_in: true, upcoming: [upcoming], others: []};

  assert.deepEqual(manageBookingsAction(guest, null, VIEW), VIEW);
  assert.deepEqual(manageBookingsAction(some, {type: 'cancel', car_id: null}, VIEW), VIEW);
  assert.equal(manageBookingsAction(none, null, VIEW), null);
  assert.equal(manageBookingsAction(none, VIEW, VIEW), null);

  // A new test drive the model set up for a named car is kept.
  const book = {type: 'book', car_id: 'CAR-012'};
  assert.equal(manageBookingsAction(none, book, VIEW), book);

  // The shared view action is copied, never handed out to be changed.
  assert.notEqual(manageBookingsAction(guest, null, VIEW), VIEW);
});
