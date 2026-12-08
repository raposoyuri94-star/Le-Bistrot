begin;

create table public.staff_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.staff_members enable row level security;
revoke all on public.staff_members from anon, authenticated;
grant select on public.staff_members to authenticated;
create policy staff_own_membership on public.staff_members
  for select to authenticated using (user_id = (select auth.uid()));

create table public.restaurant_tables (
  id integer primary key check (id > 0),
  seats integer not null check (seats between 1 and 30),
  status text not null default 'available'
    check (status in ('available', 'reserved', 'occupied', 'unavailable')),
  version integer not null default 0 check (version >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.restaurant_tables(id, seats) values
  (1,2),(2,2),(3,4),(4,4),(5,4),(6,6),(7,6);

create function public.stamp_table_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.version <> old.version + 1 then
    raise exception 'Table version must increase by one';
  end if;
  new.updated_at = now();
  new.updated_by = auth.uid();
  return new;
end;
$$;
create trigger stamp_table_change before update on public.restaurant_tables
  for each row execute function public.stamp_table_change();

alter table public.restaurant_tables enable row level security;
revoke all on public.restaurant_tables from anon, authenticated;
grant select on public.restaurant_tables to authenticated;
grant update(status, version) on public.restaurant_tables to authenticated;
create policy staff_read_tables on public.restaurant_tables
  for select to authenticated using (
    exists (select 1 from public.staff_members where user_id = (select auth.uid()))
  );
create policy staff_update_tables on public.restaurant_tables
  for update to authenticated using (
    exists (select 1 from public.staff_members where user_id = (select auth.uid()))
  ) with check (
    exists (select 1 from public.staff_members where user_id = (select auth.uid()))
  );

alter publication supabase_realtime add table public.restaurant_tables;
commit;
