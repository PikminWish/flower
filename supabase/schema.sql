-- PikminWish Rebuild v0.1
-- Run in Supabase SQL Editor. Review policies before opening the site to users.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default '',
  platform text not null default 'LINE' check (platform in ('LINE','DC')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.flowers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color text not null default '混色',
  nectar integer not null default 0 check (nectar >= 0),
  petals integer not null default 0 check (petals >= 0),
  is_month_new boolean not null default false,
  is_month_sub boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique(name,color)
);

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  flower_id uuid not null references public.flowers(id),
  requester_id uuid not null references public.profiles(id),
  farmer_id uuid references public.profiles(id),
  source text not null default 'LINE' check (source in ('LINE','DC')),
  start_time text,
  end_time text,
  note text not null default '',
  status text not null default 'open' check (status in ('open','accepted','completed','cancelled','expired')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '3 days')
);
create index if not exists wishes_status_created_idx on public.wishes(status,created_at desc);
create index if not exists wishes_requester_idx on public.wishes(requester_id);
create index if not exists wishes_farmer_idx on public.wishes(farmer_id);

create table if not exists public.harvest_shares (
  id uuid primary key default gen_random_uuid(),
  wish_id uuid not null references public.wishes(id) on delete cascade,
  farmer_id uuid not null references public.profiles(id),
  harvest_note text not null default '',
  coordinates text not null default '',
  created_at timestamptz not null default now(),
  delete_after timestamptz not null default (now() + interval '1 hour')
);
create index if not exists harvest_shares_delete_after_idx on public.harvest_shares(delete_after);

create table if not exists public.wish_history (
  id uuid primary key default gen_random_uuid(),
  original_wish_id uuid,
  flower_id uuid references public.flowers(id),
  requester_id uuid references public.profiles(id),
  farmer_id uuid references public.profiles(id),
  source text,
  final_status text not null check (final_status in ('completed','cancelled','expired')),
  wish_note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists wish_history_created_idx on public.wish_history(created_at desc);

create table if not exists public.flower_inventory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  flower_id uuid not null references public.flowers(id) on delete cascade,
  nectar integer not null default 0 check (nectar >= 0),
  petals integer not null default 0 check (petals >= 0),
  updated_at timestamptz not null default now(),
  unique(user_id,flower_id)
);

create table if not exists public.update_logs (
  id uuid primary key default gen_random_uuid(),
  version text not null,
  title text not null,
  body text not null default '',
  published_at timestamptz not null default now()
);

-- Helper: profile row is created automatically after Google sign-in.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,nickname,platform)
  values(new.id,coalesce(new.raw_user_meta_data->>'name',''), 'LINE')
  on conflict(id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Atomic claim: row lock prevents two farmers accepting the same wish.
create or replace function public.accept_wish(p_wish_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception '請先登入'; end if;
  update public.wishes
    set status='accepted', farmer_id=v_uid, accepted_at=now()
    where id=p_wish_id and status='open' and requester_id <> v_uid and expires_at > now();
  if not found then raise exception '此願望已被接單、已過期或無法接單'; end if;
end; $$;

create or replace function public.cancel_wish(p_wish_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_uid uuid := auth.uid(); v_w public.wishes%rowtype;
begin
  select * into v_w from public.wishes where id=p_wish_id for update;
  if not found then raise exception '找不到願望'; end if;
  if v_w.requester_id <> v_uid and v_w.farmer_id <> v_uid then raise exception '沒有權限取消'; end if;
  if v_w.status not in ('open','accepted') then raise exception '此願望目前不能取消'; end if;
  insert into public.wish_history(original_wish_id,flower_id,requester_id,farmer_id,source,final_status,wish_note)
  values(v_w.id,v_w.flower_id,v_w.requester_id,v_w.farmer_id,v_w.source,'cancelled',v_w.note);
  update public.wishes set status='cancelled' where id=p_wish_id;
end; $$;

create or replace function public.complete_wish(p_wish_id uuid,p_harvest_note text,p_coordinates text)
returns void language plpgsql security definer set search_path=public as $$
declare v_uid uuid := auth.uid(); v_w public.wishes%rowtype;
begin
  select * into v_w from public.wishes where id=p_wish_id for update;
  if not found or v_w.status <> 'accepted' then raise exception '願望不存在或不是待完成狀態'; end if;
  if v_w.farmer_id <> v_uid then raise exception '只有接單花農可以完成分享'; end if;
  insert into public.harvest_shares(wish_id,farmer_id,harvest_note,coordinates)
  values(v_w.id,v_uid,coalesce(p_harvest_note,''),coalesce(p_coordinates,''));
  insert into public.wish_history(original_wish_id,flower_id,requester_id,farmer_id,source,final_status,wish_note)
  values(v_w.id,v_w.flower_id,v_w.requester_id,v_w.farmer_id,v_w.source,'completed',v_w.note);
  update public.wishes set status='completed',completed_at=now() where id=p_wish_id;
end; $$;

-- Admin import: restrict execution to users whose profile has is_admin=true.
alter table public.profiles add column if not exists is_admin boolean not null default false;
create or replace function public.admin_import_flowers(p_rows jsonb)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and is_admin=true) then
    raise exception '只有管理員可以匯入圖鑑';
  end if;
  insert into public.flowers(name,color,nectar,petals,is_active,sort_order)
  select x.name,x.color,coalesce(x.nectar,0),coalesce(x.petals,0),coalesce(x.is_active,true),coalesce(x.sort_order,0)
  from jsonb_to_recordset(p_rows) as x(name text,color text,nectar integer,petals integer,is_active boolean,sort_order integer)
  on conflict(name,color) do update set nectar=excluded.nectar,petals=excluded.petals,is_active=excluded.is_active,sort_order=excluded.sort_order;
end; $$;

-- RLS
alter table public.profiles enable row level security;
alter table public.flowers enable row level security;
alter table public.wishes enable row level security;
alter table public.harvest_shares enable row level security;
alter table public.wish_history enable row level security;
alter table public.flower_inventory enable row level security;
alter table public.update_logs enable row level security;

create policy "profiles readable to authenticated" on public.profiles for select to authenticated using (true);
create policy "users update own profile" on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
create policy "flowers readable" on public.flowers for select to anon,authenticated using (is_active=true or exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_admin));
create policy "wishes readable" on public.wishes for select to authenticated using (true);
create policy "users create own wishes" on public.wishes for insert to authenticated with check (requester_id=auth.uid() and status='open' and farmer_id is null);
create policy "shares readable" on public.harvest_shares for select to authenticated using (true);
create policy "history readable" on public.wish_history for select to authenticated using (true);
create policy "users manage own inventory" on public.flower_inventory for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "logs readable" on public.update_logs for select to anon,authenticated using (true);

grant usage on schema public to anon,authenticated;
grant select on public.flowers,public.update_logs to anon,authenticated;
grant select,insert,update on public.profiles to authenticated;
grant select,insert on public.wishes to authenticated;
grant select on public.harvest_shares,public.wish_history to authenticated;
grant select,insert,update,delete on public.flower_inventory to authenticated;
grant execute on function public.accept_wish(uuid) to authenticated;
grant execute on function public.cancel_wish(uuid) to authenticated;
grant execute on function public.complete_wish(uuid,text,text) to authenticated;
grant execute on function public.admin_import_flowers(jsonb) to authenticated;

-- Schedule cleanup using Supabase Cron (enable pg_cron first in Dashboard > Integrations).
-- Run these statements after enabling pg_cron:
-- select cron.schedule('pikminwish-clean-shares','*/5 * * * *',
--   $$delete from public.harvest_shares where delete_after <= now()$$);
-- select cron.schedule('pikminwish-expire-wishes','*/15 * * * *',
--   $$insert into public.wish_history(original_wish_id,flower_id,requester_id,source,final_status,wish_note)
--     select id,flower_id,requester_id,source,'expired',note from public.wishes
--     where status='open' and expires_at <= now();
--     update public.wishes set status='expired' where status='open' and expires_at <= now()$$);
