-- PikminWish v0.4: single-admin flower management + manual monthly publishing
begin;
alter table public.flowers add column if not exists month_key text;
alter table public.flowers add column if not exists month_category text not null default 'regular'
  check (month_category in ('regular','new','sub'));

create table if not exists public.flower_month_publication (
  singleton boolean primary key default true check (singleton),
  published_month text,
  published_at timestamptz,
  published_by uuid references auth.users(id)
);
insert into public.flower_month_publication(singleton) values(true) on conflict(singleton) do nothing;
alter table public.flower_month_publication enable row level security;
drop policy if exists "published flower month readable" on public.flower_month_publication;
create policy "published flower month readable" on public.flower_month_publication
  for select to anon, authenticated using (true);
grant select on public.flower_month_publication to anon, authenticated;

-- Existing rows remain regular, always visible. Month-specific rows are visible only after publishing.
drop policy if exists "flowers readable" on public.flowers;
create policy "flowers readable" on public.flowers for select to anon,authenticated
using (
  (is_active = true and month_key is null)
  or
  (is_active = true and month_key = (select published_month from public.flower_month_publication where singleton=true))
  or exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_admin=true)
);

create or replace function public.admin_save_flower(
  p_id uuid, p_name text, p_color text, p_nectar integer, p_petals integer,
  p_month_key text, p_month_category text, p_is_active boolean, p_sort_order integer
) returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and is_admin=true) then
    raise exception '只有管理員可以管理花種';
  end if;
  if nullif(trim(p_name),'') is null then raise exception '花種名稱不可空白'; end if;
  if p_month_category not in ('regular','new','sub') then raise exception '花種分類錯誤'; end if;
  if p_month_category <> 'regular' and coalesce(p_month_key,'') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then
    raise exception '月份格式需為 YYYY-MM';
  end if;
  if p_month_category = 'regular' then p_month_key := null; end if;
  if p_id is null then
    insert into public.flowers(name,color,nectar,petals,month_key,month_category,is_active,sort_order,is_month_new,is_month_sub)
    values(trim(p_name),coalesce(p_color,'混色'),greatest(0,coalesce(p_nectar,0)),greatest(0,coalesce(p_petals,0)),p_month_key,p_month_category,p_is_active,coalesce(p_sort_order,0),false,false)
    returning id into v_id;
  else
    update public.flowers set name=trim(p_name),color=coalesce(p_color,'混色'),nectar=greatest(0,coalesce(p_nectar,0)),
      petals=greatest(0,coalesce(p_petals,0)),month_key=p_month_key,month_category=p_month_category,
      is_active=p_is_active,sort_order=coalesce(p_sort_order,0)
    where id=p_id returning id into v_id;
    if v_id is null then raise exception '找不到要修改的花種'; end if;
  end if;
  return v_id;
end; $$;

create or replace function public.admin_delete_flower(p_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and is_admin=true) then raise exception '只有管理員可以管理花種'; end if;
  if exists(select 1 from public.wishes where flower_id=p_id) then
    update public.flowers set is_active=false where id=p_id;
  else
    delete from public.flowers where id=p_id;
  end if;
end; $$;

create or replace function public.admin_publish_flower_month(p_month_key text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and is_admin=true) then raise exception '只有管理員可以發布月份'; end if;
  if coalesce(p_month_key,'') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception '月份格式需為 YYYY-MM'; end if;
  if not exists(select 1 from public.flowers where month_key=p_month_key and is_active=true) then raise exception '這個月份沒有啟用中的花種，無法發布'; end if;
  update public.flowers set is_month_new=(month_key=p_month_key and month_category='new'),
    is_month_sub=(month_key=p_month_key and month_category='sub');
  update public.flower_month_publication set published_month=p_month_key,published_at=now(),published_by=auth.uid() where singleton=true;
end; $$;

revoke all on function public.admin_save_flower(uuid,text,text,integer,integer,text,text,boolean,integer) from public;
revoke all on function public.admin_delete_flower(uuid) from public;
revoke all on function public.admin_publish_flower_month(text) from public;
grant execute on function public.admin_save_flower(uuid,text,text,integer,integer,text,text,boolean,integer) to authenticated;
grant execute on function public.admin_delete_flower(uuid) to authenticated;
grant execute on function public.admin_publish_flower_month(text) to authenticated;
commit;
