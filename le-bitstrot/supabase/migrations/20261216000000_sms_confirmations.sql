begin;
-- Existing reservations retain their original consent only.
alter table public.reservations add column sms_consent boolean not null default false;
drop policy staff_queue_notifications on public.reservation_notifications;
create policy staff_queue_notifications on public.reservation_notifications for insert to authenticated
with check (status = 'queued' and provider_message_id is null
  and exists(select 1 from public.staff_members where user_id = (select auth.uid()))
  and exists(select 1 from public.reservations r where r.id = reservation_id and r.status = 'approved' and r.sms_consent));
create or replace function public.queue_reservation_confirmation() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.status = 'approved' and new.sms_consent then
    insert into public.reservation_notifications(reservation_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;
create function public.submit_sms_reservation(p_id uuid, p_table integer, p_name text, p_phone text,
  p_guests integer, p_notes text, p_start timestamptz, p_sms_consent boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare settings public.booking_settings; existing public.reservations;
begin
  -- Serialize retries for the same opaque request ID; no guest data is returned.
  perform pg_advisory_xact_lock(hashtextextended(p_id::text, 0));
  select * into existing from public.reservations where id = p_id;
  if found then
    if existing.table_id <> p_table or existing.guest_name <> btrim(p_name) or existing.phone <> p_phone
      or existing.guests <> p_guests or existing.notes <> p_notes or existing.starts_at <> p_start
      or existing.sms_consent <> p_sms_consent then raise exception 'Request ID already used'; end if;
    return jsonb_build_object('id',p_id,'status',existing.status,'hold_until',existing.hold_until);
  end if;
  select * into strict settings from public.booking_settings;
  perform 1 from public.restaurant_tables where id = p_table for update;
  update public.reservations set status = 'expired' where table_id = p_table and status = 'pending' and hold_until <= now();
  if not exists(select 1 from public.booking_availability(p_start,p_guests) a where a.id=p_table and a.available) then
    raise exception 'Table no longer available' using errcode = '23P01';
  end if;
  insert into public.reservations(id,table_id,guest_name,phone,guests,notes,starts_at,ends_at,hold_until,sms_consent)
  values(p_id,p_table,btrim(p_name),p_phone,p_guests,p_notes,p_start,p_start+make_interval(mins=>settings.duration_minutes),
    least(p_start,now()+make_interval(mins=>settings.hold_minutes)),p_sms_consent)
  returning * into existing;
  return jsonb_build_object('id',p_id,'status','pending','hold_until',existing.hold_until);
end;
$$;
revoke all on function public.submit_sms_reservation(uuid,integer,text,text,integer,text,timestamptz,boolean) from public, anon, authenticated;
grant execute on function public.submit_sms_reservation(uuid,integer,text,text,integer,text,timestamptz,boolean) to service_role;
create or replace function public.claim_sms_notification(p_id uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare reservation public.reservations; claimed uuid;
begin
  select * into reservation from public.reservations where id=p_id for update;
  if not found or reservation.status <> 'approved' or not reservation.sms_consent or reservation.ends_at <= now() then return null; end if;
  update public.reservation_notifications set status='sending',updated_at=now()
    where reservation_id=p_id and status in ('queued','failed') returning reservation_id into claimed;
  if claimed is null then return null; end if;
  return to_jsonb(reservation);
end;
$$;
revoke all on function public.claim_sms_notification(uuid) from public,anon,authenticated;
grant execute on function public.claim_sms_notification(uuid) to service_role;
commit;
