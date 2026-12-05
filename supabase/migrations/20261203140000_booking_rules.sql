-- Test-drive booking rules, enforced in the database for every signed-in
-- client (the Explore booking sheet, My bookings and Rizz's in-chat booking
-- panel all write through the same RLS-protected table).
--
-- Ownership stays with the existing RLS policies (auth.uid() = user_id).
-- This migration adds what RLS can't express:
--   * one confirmed test drive per car per day (a car is a single unit),
--     checked atomically by a unique index;
--   * bookings only for cars that are 'available', within the next 60 days
--     (India time), at one of the three showrooms, with a name;
--   * at most 5 upcoming confirmed test drives per customer;
--   * a customer can only reschedule or cancel a booking that is still
--     'confirmed', can't mark it 'completed', and can't move it to another
--     car or account;
--   * test_drive_availability(): lets a signed-in customer check a date
--     before confirming, without seeing anyone else's bookings.
-- Rules apply to the anon and authenticated roles only: staff working in
-- the dashboard (postgres) and server code (service_role) are not limited.
--
-- Additive only (customer_phone loses NOT NULL, if it had it). Rollback:
-- see docs/RELEASE_CHAT.md.

-- 0. New bookings carry no phone number.
alter table public.bookings alter column customer_phone drop not null;

-- 1. Stop if existing data would violate the one-per-car-per-day index.
do $$
begin
  if exists (
    select 1 from public.bookings
     where status = 'confirmed'
     group by car_id, preferred_date
    having count(*) > 1
  ) then
    raise exception 'Two confirmed bookings share a car and date; resolve them before this migration.';
  end if;
end
$$;

create unique index if not exists bookings_one_confirmed_per_car_day
  on public.bookings (car_id, preferred_date)
  where status = 'confirmed';

-- RLS filters every query by user_id.
create index if not exists bookings_user_id_idx on public.bookings (user_id);

-- 2. Shared checks for a confirmed booking's car, date and showroom.
--    Error codes (SQLSTATE) are read by the app: src/services/bookingService.ts.
create or replace function public.booking_check_slot(
  p_car_id text,
  p_date date,
  p_showroom_city text
)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  car_status text;
begin
  if p_date is null or p_date < today or p_date > today + 60 then
    raise exception 'Choose a date between today and the next 60 days.' using errcode = 'TD002';
  end if;
  if p_showroom_city is null or p_showroom_city not in ('Chandigarh', 'Mohali', 'Panchkula') then
    raise exception 'Choose a showroom: Chandigarh, Mohali or Panchkula.' using errcode = 'TD006';
  end if;
  select c.stock_status::text into car_status from public.cars c where c.id::text = p_car_id;
  if car_status is distinct from 'available' then
    raise exception 'This car is not available for test drives.' using errcode = 'TD001';
  end if;
end;
$$;

-- Called by the trigger as the signed-in user; it only reads public car data.
revoke all on function public.booking_check_slot(text, date, text) from public, anon;
grant execute on function public.booking_check_slot(text, date, text) to authenticated, service_role;

-- 3. The rules, before every insert and update from the app.
create or replace function public.bookings_enforce_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  upcoming integer;
begin
  -- Runs as the caller (security invoker), so current_user is the API role.
  -- Staff (dashboard) and server code are not limited by these rules.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status is distinct from 'confirmed' then
      raise exception 'New bookings start as confirmed.' using errcode = 'TD006';
    end if;
    if coalesce(btrim(new.customer_name), '') = '' then
      raise exception 'Enter your name.' using errcode = 'TD006';
    end if;
    perform public.booking_check_slot(new.car_id, new.preferred_date, new.showroom_city);

    select count(*) into upcoming
      from public.bookings b
     where b.user_id = new.user_id
       and b.status = 'confirmed'
       and b.preferred_date >= (now() at time zone 'Asia/Kolkata')::date;
    if upcoming >= 5 then
      raise exception 'You already have 5 upcoming test drives. Cancel one to book another.'
        using errcode = 'TD005';
    end if;
    return new;
  end if;

  -- UPDATE (customer_phone stays as it was: historical rows are never rewritten)
  if new.booking_id is distinct from old.booking_id
     or new.user_id is distinct from old.user_id
     or new.car_id is distinct from old.car_id
     or new.created_at is distinct from old.created_at
     or new.customer_name is distinct from old.customer_name
     or new.customer_phone is distinct from old.customer_phone then
    raise exception 'Only the date, showroom or status of a booking can be changed.'
      using errcode = 'TD004';
  end if;
  if old.status is distinct from 'confirmed' then
    raise exception 'This booking is % and can no longer be changed.', old.status
      using errcode = 'TD003';
  end if;
  if new.status not in ('confirmed', 'cancelled') then
    raise exception 'A booking can only be kept or cancelled.' using errcode = 'TD006';
  end if;
  if new.status = 'confirmed'
     and (new.preferred_date is distinct from old.preferred_date
          or new.showroom_city is distinct from old.showroom_city) then
    perform public.booking_check_slot(new.car_id, new.preferred_date, new.showroom_city);
  end if;
  return new;
end;
$$;

revoke all on function public.bookings_enforce_rules() from public, anon, authenticated;
-- (EXECUTE isn't checked when a trigger fires, so callers need no grant.)

drop trigger if exists bookings_enforce_rules on public.bookings;
create trigger bookings_enforce_rules
  before insert or update on public.bookings
  for each row execute function public.bookings_enforce_rules();

-- 4. Availability check for a signed-in customer, before they confirm.
--    Returns one of: available, slot_taken, car_unavailable, out_of_range,
--    invalid_showroom. Reveals nothing about who booked.
--    p_booking_id: the customer's own booking being rescheduled (its current
--    slot doesn't count as taken).
create or replace function public.test_drive_availability(
  p_car_id text,
  p_date date,
  p_showroom_city text,
  p_booking_id uuid default null
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    raise exception 'Sign in to check test-drive dates.' using errcode = '42501';
  end if;
  begin
    perform public.booking_check_slot(p_car_id, p_date, p_showroom_city);
  exception
    when sqlstate 'TD001' then return 'car_unavailable';
    when sqlstate 'TD002' then return 'out_of_range';
    when sqlstate 'TD006' then return 'invalid_showroom';
  end;
  if exists (
    select 1 from public.bookings b
     where b.car_id = p_car_id
       and b.preferred_date = p_date
       and b.status = 'confirmed'
       and not (p_booking_id is not null and b.booking_id = p_booking_id and b.user_id = caller)
  ) then
    return 'slot_taken';
  end if;
  return 'available';
end;
$$;

revoke all on function public.test_drive_availability(text, date, text, uuid)
  from public, anon, authenticated;
grant execute on function public.test_drive_availability(text, date, text, uuid) to authenticated;
