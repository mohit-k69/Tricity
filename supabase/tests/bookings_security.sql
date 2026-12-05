-- Security tests for test-drive bookings: production's table and RLS
-- policies (copied from the live project on 3 Dec 2026), plus the
-- booking-rules migration, exercised as the real API roles.
--
-- Run against an EMPTY scratch Postgres (15+), never a real project:
--   createdb bookings_test
--   psql -v ON_ERROR_STOP=1 -d bookings_test -f supabase/tests/bookings_security.sql
-- It prints "ok - ..." per check and stops at the first failure.

\set ON_ERROR_STOP 1
set client_min_messages = notice;
\o /dev/null

do $$
begin
  if to_regclass('public.bookings') is not null or to_regclass('auth.users') is not null then
    raise exception 'This script builds its own schema: run it on an empty scratch database only.';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- Supabase stand-ins: API roles, auth.users, auth.uid() from the JWT claims.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end
$$;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Production tables (relevant columns) and the bookings RLS policies as-is.
-- ---------------------------------------------------------------------------
create table public.cars (
  id text primary key,
  make text,
  model text,
  city text,
  stock_status text
);
alter table public.cars enable row level security;
create policy "Public can read cars" on public.cars for select to anon, authenticated using (true);

create table public.bookings (
  booking_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  car_id text not null references public.cars (id) on delete restrict,
  preferred_date date not null,
  status text not null default 'confirmed'
    check (status = any (array['confirmed', 'cancelled', 'completed'])),
  created_at timestamptz default now(),
  customer_name text,
  customer_phone text,
  showroom_city text
);
alter table public.bookings enable row level security;
create policy "Users can create own bookings" on public.bookings for insert to authenticated
  with check (auth.uid() = user_id);
create policy "Users can update own bookings" on public.bookings for update to authenticated
  using (auth.uid() = user_id);
create policy "Users can view own bookings" on public.bookings for select to authenticated
  using (auth.uid() = user_id);
create policy "Users create own bookings" on public.bookings for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users delete own bookings" on public.bookings for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users read own bookings" on public.bookings for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users update own bookings" on public.bookings for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- The migration under test.
-- ---------------------------------------------------------------------------
\ir ../migrations/20261203140000_booking_rules.sql

-- ---------------------------------------------------------------------------
-- Fixtures: customer A, customer B, and a "legacy" account holding an old
-- booking made with A's phone number (as a historical guest booking would be).
-- Historical rows keep their phone numbers; the app never sends one.
-- ---------------------------------------------------------------------------
create schema t;
grant usage on schema t to anon, authenticated, service_role;

create table t.ids (name text primary key, id uuid);
grant select on t.ids to anon, authenticated;
insert into t.ids values
  ('A', '00000000-0000-0000-0000-00000000000a'),
  ('B', '00000000-0000-0000-0000-00000000000b'),
  ('legacy', '00000000-0000-0000-0000-0000000000ff');
insert into auth.users select id, lower(name) || '@example.com' from t.ids;

insert into public.cars values
  ('CAR-CRETA', 'Hyundai', 'Creta', 'Mohali', 'available'),
  ('CAR-CITY', 'Honda', 'City', 'Chandigarh', 'available'),
  ('CAR-NEXON', 'Tata', 'Nexon EV', 'Panchkula', 'reserved');

create function t.today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;
create function t.id(p_name text) returns uuid language sql stable as $$
  select id from t.ids where name = p_name
$$;
grant execute on all functions in schema t to anon, authenticated, service_role;

-- As postgres (staff): existing bookings, bypassing the API rules.
insert into public.bookings (booking_id, user_id, car_id, preferred_date, customer_name, customer_phone, showroom_city) values
  ('10000000-0000-0000-0000-00000000000a', t.id('A'), 'CAR-CRETA', t.today() + 3, 'Asha', '9876543210', 'Mohali'),
  ('20000000-0000-0000-0000-00000000000a', t.id('A'), 'CAR-CITY', t.today() + 5, 'Asha', '9876543210', 'Chandigarh'),
  ('10000000-0000-0000-0000-00000000000b', t.id('B'), 'CAR-CITY', t.today() + 7, 'Bala', '9123456780', 'Chandigarh'),
  ('f0000000-0000-0000-0000-0000000000ff', t.id('legacy'), 'CAR-CRETA', t.today() + 9, 'Asha', '9876543210', 'Mohali');

-- Runs `sql` and checks it fails with `code` (SQLSTATE).
create function t.expect_error(label text, sql text, code text) returns void
language plpgsql as $$
begin
  execute sql;
  raise exception 'FAIL - %: expected error %, but it succeeded', label, code;
exception
  when others then
    if sqlstate = 'P0001' and sqlerrm like 'FAIL - %' then raise; end if;
    if sqlstate <> code then
      raise exception 'FAIL - %: expected %, got % (%)', label, code, sqlstate, sqlerrm;
    end if;
    raise notice 'ok - %', label;
end;
$$;

-- Checks a condition.
create function t.ok(label text, condition boolean) returns void
language plpgsql as $$
begin
  if condition is not true then raise exception 'FAIL - %', label; end if;
  raise notice 'ok - %', label;
end;
$$;

-- Rows changed by an UPDATE/DELETE (0 when RLS hides the row).
create function t.affected(sql text) returns integer
language plpgsql as $$
declare n integer;
begin
  execute sql;
  get diagnostics n = row_count;
  return n;
end;
$$;
grant execute on all functions in schema t to anon, authenticated, service_role;

-- ===========================================================================
-- 2. Unauthenticated callers (anon key, no user JWT)
-- ===========================================================================
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);

select t.ok('anon: sees no bookings', (select count(*) from public.bookings) = 0);
select t.ok('anon: cannot update any booking',
  t.affected($$update public.bookings set status = 'cancelled'$$) = 0);
select t.ok('anon: cannot delete any booking', t.affected($$delete from public.bookings$$) = 0);
select t.expect_error('anon: cannot create a booking',
  $$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
    values (t.id('A'), 'CAR-CRETA', t.today() + 1, 'X', 'Mohali')$$, '42501');
select t.expect_error('anon: cannot check availability',
  $$select public.test_drive_availability('CAR-CRETA', t.today() + 1, 'Mohali')$$, '42501');
reset role;

-- ===========================================================================
-- 1 & 8. Signed-in customer A (a valid session: no password needed again)
-- ===========================================================================
set role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', t.id('A'), 'role', 'authenticated')::text, false);

select t.ok('A: sees exactly their own 2 bookings',
  (select count(*) from public.bookings) = 2
  and not exists (select 1 from public.bookings where user_id <> t.id('A')));

-- ===========================================================================
-- 4. A tries to reach B's booking (by id, by phone, by user_id)
-- ===========================================================================
select t.ok('A: cannot read B''s booking by id',
  not exists (select 1 from public.bookings where booking_id = '10000000-0000-0000-0000-00000000000b'));
select t.ok('A: cannot reschedule B''s booking',
  t.affected($$update public.bookings set preferred_date = t.today() + 20
               where booking_id = '10000000-0000-0000-0000-00000000000b'$$) = 0);
select t.ok('A: cannot cancel B''s booking',
  t.affected($$update public.bookings set status = 'cancelled'
               where booking_id = '10000000-0000-0000-0000-00000000000b'$$) = 0);
select t.ok('A: cannot delete B''s booking',
  t.affected($$delete from public.bookings where booking_id = '10000000-0000-0000-0000-00000000000b'$$) = 0);
select t.expect_error('A: cannot create a booking in B''s name',
  $$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
    values (t.id('B'), 'CAR-CRETA', t.today() + 11, 'Asha', 'Mohali')$$, '42501');
select t.expect_error('A: cannot move their booking to B''s account',
  $$update public.bookings set user_id = t.id('B') where booking_id = '10000000-0000-0000-0000-00000000000a'$$, 'TD004');
select t.ok('A: availability check does not free B''s slot (B''s booking id ignored)',
  public.test_drive_availability('CAR-CITY', t.today() + 7, 'Chandigarh',
    '10000000-0000-0000-0000-00000000000b') = 'slot_taken');

-- ===========================================================================
-- 7. Historical bookings: phone number never grants access
-- ===========================================================================
select t.ok('A: cannot see the legacy booking that has A''s phone number',
  not exists (select 1 from public.bookings where customer_phone = '9876543210' and user_id <> t.id('A')));
select t.ok('A: cannot claim the legacy booking by updating it',
  t.affected($$update public.bookings set status = 'cancelled'
               where booking_id = 'f0000000-0000-0000-0000-0000000000ff'$$) = 0);
reset role;
select t.expect_error('schema: a booking without user_id cannot exist',
  $$insert into public.bookings (car_id, preferred_date) values ('CAR-CRETA', t.today() + 1)$$, '23502');
select t.ok('data: no booking without a user_id', not exists (select 1 from public.bookings where user_id is null));

-- ===========================================================================
-- Availability and new bookings (A)
-- ===========================================================================
set role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', t.id('A'), 'role', 'authenticated')::text, false);

select t.ok('availability: a free day is available',
  public.test_drive_availability('CAR-CRETA', t.today() + 1, 'Mohali') = 'available');
select t.ok('availability: a booked day is taken (whoever booked it)',
  public.test_drive_availability('CAR-CRETA', t.today() + 9, 'Mohali') = 'slot_taken');
select t.ok('availability: own booking''s current slot counts as free when rescheduling it',
  public.test_drive_availability('CAR-CRETA', t.today() + 3, 'Mohali',
    '10000000-0000-0000-0000-00000000000a') = 'available');
select t.ok('availability: reserved car', public.test_drive_availability('CAR-NEXON', t.today() + 1, 'Panchkula') = 'car_unavailable');
select t.ok('availability: unknown car', public.test_drive_availability('CAR-NOPE', t.today() + 1, 'Mohali') = 'car_unavailable');
select t.ok('availability: past date', public.test_drive_availability('CAR-CRETA', t.today() - 1, 'Mohali') = 'out_of_range');
select t.ok('availability: beyond 60 days', public.test_drive_availability('CAR-CRETA', t.today() + 61, 'Mohali') = 'out_of_range');
select t.ok('availability: unknown showroom', public.test_drive_availability('CAR-CRETA', t.today() + 1, 'Delhi') = 'invalid_showroom');

select t.ok('book: A books a free day',
  t.affected($$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
               values (t.id('A'), 'CAR-CRETA', t.today() + 1, 'Asha', 'Mohali')$$) = 1);
select t.expect_error('book: a day someone else holds is refused',
  $$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
    values (t.id('A'), 'CAR-CITY', t.today() + 7, 'Asha', 'Chandigarh')$$, '23505');
select t.expect_error('book: reserved car refused',
  $$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
    values (t.id('A'), 'CAR-NEXON', t.today() + 2, 'Asha', 'Panchkula')$$, 'TD001');
select t.expect_error('book: past date refused',
  $$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
    values (t.id('A'), 'CAR-CRETA', t.today() - 1, 'Asha', 'Mohali')$$, 'TD002');
select t.expect_error('book: cannot start as completed',
  $$insert into public.bookings (user_id, car_id, preferred_date, status, customer_name, showroom_city)
    values (t.id('A'), 'CAR-CRETA', t.today() + 2, 'completed', 'Asha', 'Mohali')$$, 'TD006');
select t.expect_error('book: a name is still required',
  $$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
    values (t.id('A'), 'CAR-CRETA', t.today() + 2, ' ', 'Mohali')$$, 'TD006');
select t.ok('book: created without a phone number (customer_phone left empty)',
  (select customer_phone is null from public.bookings
    where user_id = t.id('A') and car_id = 'CAR-CRETA' and preferred_date = t.today() + 1));

-- ===========================================================================
-- 5. A reschedules their own booking
-- ===========================================================================
select t.ok('reschedule: own booking to a free day and another showroom',
  t.affected($$update public.bookings set preferred_date = t.today() + 4, showroom_city = 'Panchkula'
               where booking_id = '10000000-0000-0000-0000-00000000000a' and status = 'confirmed'$$) = 1);
select t.ok('reschedule: change is stored',
  (select preferred_date = t.today() + 4 and showroom_city = 'Panchkula'
     from public.bookings where booking_id = '10000000-0000-0000-0000-00000000000a'));
select t.expect_error('reschedule: onto a taken day is refused',
  $$update public.bookings set preferred_date = t.today() + 9
    where booking_id = '10000000-0000-0000-0000-00000000000a'$$, '23505');
select t.expect_error('reschedule: into the past is refused',
  $$update public.bookings set preferred_date = t.today() - 2
    where booking_id = '10000000-0000-0000-0000-00000000000a'$$, 'TD002');
select t.expect_error('reschedule: unknown showroom refused',
  $$update public.bookings set showroom_city = 'Delhi'
    where booking_id = '10000000-0000-0000-0000-00000000000a'$$, 'TD006');
select t.expect_error('reschedule: cannot switch to another car',
  $$update public.bookings set car_id = 'CAR-CITY'
    where booking_id = '10000000-0000-0000-0000-00000000000a'$$, 'TD004');
select t.expect_error('reschedule: cannot mark it completed',
  $$update public.bookings set status = 'completed'
    where booking_id = '10000000-0000-0000-0000-00000000000a'$$, 'TD006');

-- ===========================================================================
-- 6. A cancels their own booking
-- ===========================================================================
select t.ok('cancel: own confirmed booking',
  t.affected($$update public.bookings set status = 'cancelled'
               where booking_id = '20000000-0000-0000-0000-00000000000a' and status = 'confirmed'$$) = 1);
select t.ok('cancel: a second cancel changes nothing (status checked)',
  t.affected($$update public.bookings set status = 'cancelled'
               where booking_id = '20000000-0000-0000-0000-00000000000a' and status = 'confirmed'$$) = 0);
select t.expect_error('cancel: a cancelled booking cannot be rescheduled',
  $$update public.bookings set status = 'confirmed', preferred_date = t.today() + 12
    where booking_id = '20000000-0000-0000-0000-00000000000a'$$, 'TD003');
select t.ok('cancel: the freed day is available again',
  public.test_drive_availability('CAR-CITY', t.today() + 5, 'Chandigarh') = 'available');

-- Booking cap: A now has 2 upcoming confirmed (+3 allowed).
select t.affected(format($$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
  values (t.id('A'), 'CAR-CITY', t.today() + %s, 'Asha', 'Chandigarh')$$, d))
  from generate_series(20, 22) d;
select t.expect_error('cap: a 6th upcoming test drive is refused',
  $$insert into public.bookings (user_id, car_id, preferred_date, customer_name, showroom_city)
    values (t.id('A'), 'CAR-CITY', t.today() + 30, 'Asha', 'Chandigarh')$$, 'TD005');
select t.ok('delete: My bookings can still remove an own booking',
  t.affected($$delete from public.bookings where booking_id = '20000000-0000-0000-0000-00000000000a'$$) = 1);
reset role;

-- ===========================================================================
-- Staff and server code are not limited by the app rules
-- ===========================================================================
select t.ok('legacy: historical phone numbers are preserved, not erased (incl. a rescheduled one)',
  (select count(*) from public.bookings
    where booking_id in ('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000b',
                         'f0000000-0000-0000-0000-0000000000ff')
      and customer_phone is not null) = 3);
select t.ok('staff: can mark a booking completed',
  t.affected($$update public.bookings set status = 'completed'
               where booking_id = '10000000-0000-0000-0000-00000000000b'$$) = 1);
set role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', t.id('B'), 'role', 'authenticated')::text, false);
select t.expect_error('B: a completed booking can no longer be changed',
  $$update public.bookings set status = 'cancelled'
    where booking_id = '10000000-0000-0000-0000-00000000000b'$$, 'TD003');
reset role;

\echo 'all booking security checks passed'
