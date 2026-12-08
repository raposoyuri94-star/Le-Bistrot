begin;
set local search_path = public, extensions;
create extension if not exists btree_gist with schema extensions;
grant select, update on public.restaurant_tables to service_role;

create table public.booking_settings (
  id boolean primary key default true check (id),
  opens time not null default '09:00',
  closes time not null default '22:00',
  duration_minutes integer not null default 90 check (duration_minutes between 30 and 240),
  hold_minutes integer not null default 30 check (hold_minutes between 5 and 1440),
  check (closes > opens)
);
insert into public.booking_settings(id) values (true);
alter table public.booking_settings enable row level security;
revoke all on public.booking_settings from anon, authenticated;
grant select on public.booking_settings to authenticated;
grant all on public.booking_settings to service_role;
create policy staff_read_booking_settings on public.booking_settings for select to authenticated
using (exists(select 1 from public.staff_members where user_id = (select auth.uid())));

create table public.reservations (
  id uuid primary key,
  table_id integer not null references public.restaurant_tables(id),
  guest_name text not null check (length(btrim(guest_name)) between 2 and 100),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  guests integer not null check (guests between 1 and 20),
  notes text not null default '' check (length(notes) <= 500),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status text not null default 'pending' check (status in ('pending','approved','declined','cancelled','expired')),
  whatsapp_consent boolean not null default false,
  hold_until timestamptz not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  exclude using gist (table_id with =, tstzrange(starts_at, ends_at, '[)') with &&)
    where (status in ('pending','approved'))
);
create index reservations_upcoming on public.reservations(starts_at);
create index reservations_pending_expiry on public.reservations(hold_until) where status = 'pending';
alter table public.reservations enable row level security;
revoke all on public.reservations from anon, authenticated;
grant select on public.reservations to authenticated;
grant update(status) on public.reservations to authenticated;
grant all on public.reservations to service_role;
create policy staff_read_reservations on public.reservations for select to authenticated
using (exists(select 1 from public.staff_members where user_id = (select auth.uid())));
create policy staff_decide_reservations on public.reservations for update to authenticated
using (exists(select 1 from public.staff_members where user_id = (select auth.uid())))
with check (exists(select 1 from public.staff_members where user_id = (select auth.uid())));

create table public.reservation_notifications (
  reservation_id uuid primary key references public.reservations(id),
  status text not null default 'queued' check (status in ('queued','sending','accepted','failed','unknown')),
  provider_message_id text,
  updated_at timestamptz not null default now()
);
alter table public.reservation_notifications enable row level security;
revoke all on public.reservation_notifications from anon, authenticated;
grant select, insert on public.reservation_notifications to authenticated;
grant all on public.reservation_notifications to service_role;
create policy staff_read_notifications on public.reservation_notifications for select to authenticated
using (exists(select 1 from public.staff_members where user_id = (select auth.uid())));
create policy staff_queue_notifications on public.reservation_notifications for insert to authenticated
with check (status = 'queued' and provider_message_id is null
  and exists(select 1 from public.staff_members where user_id = (select auth.uid()))
  and exists(select 1 from public.reservations r where r.id = reservation_id and r.status = 'approved' and r.whatsapp_consent));

create function public.guard_reservation_decision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.status = 'pending' then
    if new.status not in ('approved','declined','expired') then raise exception 'Invalid decision'; end if;
    if new.status = 'approved' then
      if old.hold_until <= now() or old.starts_at <= now() then raise exception 'Request expired'; end if;
      perform 1 from public.restaurant_tables where id = old.table_id and status <> 'unavailable' for update;
      if not found then raise exception 'Table unavailable'; end if;
    end if;
  elsif old.status = 'approved' and new.status = 'cancelled' then
    if exists(select 1 from public.reservation_notifications where reservation_id=old.id and status='sending') then
      raise exception 'Confirmation in progress; wait before cancelling';
    end if;
  else raise exception 'Reservation already decided';
  end if;
  new.decided_at = now(); new.decided_by = auth.uid();
  return new;
end;
$$;
create trigger guard_reservation_decision before update of status on public.reservations
for each row execute function public.guard_reservation_decision();

create function public.queue_reservation_confirmation() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.status = 'approved' and new.whatsapp_consent then
    insert into public.reservation_notifications(reservation_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger queue_reservation_confirmation after update of status on public.reservations
for each row execute function public.queue_reservation_confirmation();

-- These RPCs are service-only. The public Edge Function is the validated boundary.
create function public.booking_availability(p_start timestamptz, p_guests integer)
returns table(id integer, seats integer, available boolean)
language sql stable security invoker set search_path = '' as $$
  select t.id, t.seats,
    t.status <> 'unavailable'
    and (t.status = 'available' or p_start > now() + make_interval(mins=>s.duration_minutes))
    and t.seats >= p_guests and p_start > now() and p_start < now() + interval '90 days'
    and (p_start at time zone 'Africa/Maputo')::time >= s.opens
    and ((p_start + make_interval(mins => s.duration_minutes)) at time zone 'Africa/Maputo')::time <= s.closes
    and (p_start at time zone 'Africa/Maputo')::date = ((p_start + make_interval(mins => s.duration_minutes)) at time zone 'Africa/Maputo')::date
    and not exists (select 1 from public.reservations r where r.table_id = t.id
      and (r.status = 'approved' or (r.status = 'pending' and r.hold_until > now()))
      and tstzrange(r.starts_at,r.ends_at,'[)') && tstzrange(p_start,p_start+make_interval(mins=>s.duration_minutes),'[)'))
  from public.restaurant_tables t cross join public.booking_settings s order by t.id;
$$;

create function public.submit_reservation(p_id uuid, p_table integer, p_name text, p_phone text,
  p_guests integer, p_notes text, p_start timestamptz, p_consent boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare settings public.booking_settings; existing public.reservations;
begin
  -- Serialize retries for the same opaque request ID; no guest data is returned.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into existing from public.reservations where id = p_id;
  if found then
    if existing.table_id <> p_table or existing.guest_name <> btrim(p_name) or existing.phone <> p_phone
      or existing.guests <> p_guests or existing.notes <> p_notes or existing.starts_at <> p_start
      or existing.whatsapp_consent <> p_consent then raise exception 'Request ID already used'; end if;
    return jsonb_build_object('id',p_id,'status',existing.status,'hold_until',existing.hold_until);
  end if;
  select * into strict settings from public.booking_settings;
  perform 1 from public.restaurant_tables where id = p_table for update;
  update public.reservations set status = 'expired' where table_id = p_table and status = 'pending' and hold_until <= now();
  if not exists(select 1 from public.booking_availability(p_start,p_guests) a where a.id=p_table and a.available) then
    raise exception 'Table no longer available' using errcode = '23P01';
  end if;
  insert into public.reservations(id,table_id,guest_name,phone,guests,notes,starts_at,ends_at,hold_until,whatsapp_consent)
  values(p_id,p_table,btrim(p_name),p_phone,p_guests,p_notes,p_start,p_start+make_interval(mins=>settings.duration_minutes),
    least(p_start,now()+make_interval(mins=>settings.hold_minutes)),p_consent)
  returning * into existing;
  return jsonb_build_object('id',p_id,'status','pending','hold_until',existing.hold_until);
end;
$$;
revoke all on function public.booking_availability(timestamptz,integer) from public, anon, authenticated;
revoke all on function public.submit_reservation(uuid,integer,text,text,integer,text,timestamptz,boolean) from public, anon, authenticated;
grant execute on function public.booking_availability(timestamptz,integer) to service_role;
grant execute on function public.submit_reservation(uuid,integer,text,text,integer,text,timestamptz,boolean) to service_role;
revoke all on function public.guard_reservation_decision() from public, anon, authenticated;
revoke all on function public.queue_reservation_confirmation() from public, anon, authenticated;

create function public.claim_reservation_notification(p_id uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare reservation public.reservations; claimed uuid;
begin
  select * into reservation from public.reservations where id=p_id for update;
  if not found or reservation.status <> 'approved' or not reservation.whatsapp_consent then return null; end if;
  update public.reservation_notifications set status='sending',updated_at=now()
    where reservation_id=p_id and status='queued' returning reservation_id into claimed;
  if claimed is null then return null; end if;
  return to_jsonb(reservation);
end;
$$;
revoke all on function public.claim_reservation_notification(uuid) from public,anon,authenticated;
grant execute on function public.claim_reservation_notification(uuid) to service_role;
alter publication supabase_realtime add table public.reservations;
alter publication supabase_realtime add table public.reservation_notifications;
commit;
