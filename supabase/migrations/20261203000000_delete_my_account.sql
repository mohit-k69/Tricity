-- Lets a signed-in user permanently delete their OWN account from the app.
--
-- Why a function: the browser only holds the publishable key, which cannot
-- delete auth users. This SECURITY DEFINER function runs with the owner's
-- rights, but can only ever touch the caller's own rows: the id comes from
-- auth.uid() (the verified JWT), never from an argument.
--
-- Run once: Supabase Dashboard -> SQL Editor -> paste -> Run.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  -- Their personal data first (also avoids a foreign-key block if bookings.user_id
  -- references auth.users without ON DELETE CASCADE).
  delete from public.bookings where user_id = uid;

  -- Removes the login; Supabase cascades to identities, sessions and refresh tokens.
  delete from auth.users where id = uid;
end;
$$;

-- Only signed-in users may call it (new functions are executable by anon/public by default).
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
