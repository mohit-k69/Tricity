import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AuthError} from '../src/types/auth.ts';
import {BookingError} from '../src/types/booking.ts';
import {CarsError} from '../src/types/car.ts';
import {ChatError} from '../src/types/chat.ts';
import {GENERIC_ERROR_MESSAGE, UserFacingError, userMessage} from '../src/types/errors.ts';

test('errors written for the user show their own message', () => {
  const errors = [
    new AuthError('wrong-password', 'Wrong password.'),
    new BookingError('Choose a showroom city.'),
    new CarsError("Couldn't load cars."),
    new ChatError('timeout', 'Rizz AI took too long.'),
  ];
  for (const error of errors) {
    assert.ok(error instanceof UserFacingError);
    assert.equal(userMessage(error), error.message);
  }
});

test('any other error shows a friendly fallback, never its internals', () => {
  const internal = new Error('relation "public.bookings" does not exist');
  assert.equal(userMessage(internal), GENERIC_ERROR_MESSAGE);
  assert.equal(userMessage(internal, 'Booking failed.'), 'Booking failed.');
  assert.equal(userMessage('boom'), GENERIC_ERROR_MESSAGE);
  assert.equal(userMessage(undefined), GENERIC_ERROR_MESSAGE);
});
