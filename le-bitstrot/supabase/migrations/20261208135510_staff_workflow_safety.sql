begin;
create or replace function public.guard_reservation_decision() returns trigger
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
    if old.ends_at <= now() then raise exception 'Completed reservations cannot be cancelled'; end if;
    if exists(select 1 from public.reservation_notifications where reservation_id=old.id and status='sending') then
      raise exception 'Confirmation in progress; wait before cancelling';
    end if;
  else raise exception 'Reservation already decided';
  end if;
  new.decided_at = now(); new.decided_by = auth.uid();
  return new;
end;
$$;

create or replace function public.claim_reservation_notification(p_id uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare reservation public.reservations; claimed uuid;
begin
  select * into reservation from public.reservations where id=p_id for update;
  if not found or reservation.status <> 'approved' or not reservation.whatsapp_consent or reservation.ends_at <= now() then return null; end if;
  update public.reservation_notifications set status='sending',updated_at=now()
    where reservation_id=p_id and status in ('queued','failed') returning reservation_id into claimed;
  if claimed is null then return null; end if;
  return to_jsonb(reservation);
end;
$$;
revoke all on function public.claim_reservation_notification(uuid) from public,anon,authenticated;
grant execute on function public.claim_reservation_notification(uuid) to service_role;
commit;
