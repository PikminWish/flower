-- PikminWish v0.2 database upgrade
-- Run this AFTER the original v0.1 schema.sql has succeeded.
-- Safe to re-run: policies/functions are dropped or replaced where appropriate.

-- 1) Allow a signed-in user to create/update only their own profile.
drop policy if exists "users insert own profile" on public.profiles;
create policy "users insert own profile"
on public.profiles for insert to authenticated
with check (id = auth.uid());

-- Ensure own-profile update remains constrained.
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

-- 2) Tighten cancellation permissions:
-- requester may cancel an open wish; assigned farmer may cancel an accepted wish.
-- Other users cannot cancel; all cancellations are recorded in history.
create or replace function public.cancel_wish(p_wish_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_w public.wishes%rowtype;
begin
  if v_uid is null then raise exception '請先登入'; end if;

  select * into v_w
  from public.wishes
  where id = p_wish_id
  for update;

  if not found then raise exception '找不到願望'; end if;

  if v_w.status = 'open' and v_w.requester_id = v_uid then
    null;
  elsif v_w.status = 'accepted' and v_w.farmer_id = v_uid then
    null;
  else
    raise exception '只有許願者可取消待接單願望，接單花農可取消已接單願望';
  end if;

  insert into public.wish_history
    (original_wish_id, flower_id, requester_id, farmer_id, source,
     final_status, wish_note)
  values
    (v_w.id, v_w.flower_id, v_w.requester_id, v_w.farmer_id, v_w.source,
     'cancelled', v_w.note);

  update public.wishes
  set status = 'cancelled'
  where id = p_wish_id;
end;
$$;

-- 3) Centralized cleanup functions.
-- Expired open wishes are moved to history before being marked expired.
create or replace function public.cleanup_expired_wishes()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  with expired as (
    select w.*
    from public.wishes w
    where w.status = 'open'
      and w.expires_at <= now()
    for update
  ),
  archived as (
    insert into public.wish_history
      (original_wish_id, flower_id, requester_id, farmer_id, source,
       final_status, wish_note)
    select
      e.id, e.flower_id, e.requester_id, e.farmer_id, e.source,
      'expired', e.note
    from expired e
    returning original_wish_id
  )
  update public.wishes w
  set status = 'expired'
  where w.id in (select original_wish_id from archived);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.cleanup_expired_harvest_shares()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from public.harvest_shares
  where delete_after <= now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.cleanup_expired_wishes() from public, anon, authenticated;
revoke all on function public.cleanup_expired_harvest_shares() from public, anon, authenticated;

-- 4) Keep direct INSERT because the current v0.1 frontend creates wishes
-- with .insert(). Prevent direct UPDATE/DELETE from bypassing workflow RPCs.
revoke update, delete on public.wishes from authenticated;
grant select, insert on public.wishes to authenticated;
grant execute on function public.cancel_wish(uuid) to authenticated;

-- 5) Keep RPC execution explicit.
grant execute on function public.accept_wish(uuid) to authenticated;
grant execute on function public.complete_wish(uuid, text, text) to authenticated;

-- 6) Optional scheduled jobs.
-- First enable pg_cron in Supabase Dashboard > Database > Extensions.
-- Then run the following statements separately in SQL Editor:
--
-- select cron.schedule(
--   'pikminwish-expire-open-wishes',
--   '*/15 * * * *',
--   $$select public.cleanup_expired_wishes();$$
-- );
--
-- select cron.schedule(
--   'pikminwish-delete-harvest-shares',
--   '*/5 * * * *',
--   $$select public.cleanup_expired_harvest_shares();$$
-- );

-- 7) Admin promotion is intentionally NOT automatic.
-- After the first Google login, run this with the exact account email:
-- update public.profiles p
-- set is_admin = true
-- from auth.users u
-- where p.id = u.id
--   and lower(u.email) = lower('YOUR_GOOGLE_EMAIL');
--
-- Never expose service_role keys in frontend code.
