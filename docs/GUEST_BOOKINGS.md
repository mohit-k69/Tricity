# Linking historical guest bookings to customer accounts

## Where things stand (checked 3 Dec 2026, read-only)

- `public.bookings.user_id` is `NOT NULL` and references `auth.users`, so a
  booking without an account can't be stored. Guest bookings attempted
  through earlier versions of the chat were rejected by the database and
  never saved.
- Production has 2 bookings. Both have a `user_id` that belongs to an
  existing account. **There are no guest bookings to link today.**
- Row-level security lets each customer see and change only rows where
  `user_id = auth.uid()`. A matching phone number grants nothing (covered by
  `supabase/tests/bookings_security.sql`).

## Rule

Never attach a booking to an account because the phone number, name or
email typed into it matches. Anyone can type someone else's number.
Ownership changes only after the customer proves they control the contact
details on the booking, or after staff verify them in person.

## If guest bookings ever need to be imported

For example, walk-in or phone bookings from a spreadsheet.

1. **Keep them apart.** Load them into a staff-only table
   (`public.guest_bookings`, RLS on with no policies, so only the dashboard
   and service role can read it). Never use `public.bookings` with a
   placeholder or shared `user_id`, which would put one account's RLS over
   everyone's bookings.
2. **Give each one a booking reference** (random, e.g. `TD-7K4Q-92XM`) and
   tell the customer at the showroom or by SMS.
3. **Link only after verification.** Two ways:
   - **At the showroom (no new infrastructure):** the customer signs in on
     the app. Staff check their ID against the booking and run the move in
     the dashboard. The move inserts into `public.bookings` with the
     customer's `user_id`, deletes the guest row, and writes an audit entry
     (who, when, which booking, which account).
   - **Self-service (needs SMS):** enable Supabase phone auth with an SMS
     provider. The signed-in customer verifies the booking's phone number on
     their account with an OTP (`auth.updateUser({phone})`, then
     `verifyOtp({type: 'phone_change'})`) and enters the booking reference.
     A `security definer` function `claim_guest_booking(reference)` moves the
     booking only when:
     - the reference matches;
     - the account's phone is confirmed (`auth.users.phone_confirmed_at`);
     - that confirmed phone equals the booking's phone.

     It also rate-limits attempts per account and records an audit entry.
4. **Don't merge silently.** After linking, the booking appears in My
   bookings and Rizz's booking panel like any other. It is then protected
   by the same RLS policies and booking rules.

The showroom route is the recommended default. Phone sign-in is turned off
in this project today, and the volume doesn't justify an SMS provider yet.
