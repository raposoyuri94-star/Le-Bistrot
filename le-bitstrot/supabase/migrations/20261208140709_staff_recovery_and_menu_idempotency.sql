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
    if exists(select 1 from public.reservation_notifications where reservation_id=old.id and status='sending' and updated_at > now()-interval '2 minutes') then
      raise exception 'Confirmation in progress; wait before cancelling';
    end if;
  else raise exception 'Reservation already decided';
  end if;
  new.decided_at = now(); new.decided_by = auth.uid();
  return new;
end;
$$;

create function public.recover_reservation_notification(p_id uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.reservation_notifications set status='unknown',updated_at=now()
  where reservation_id=p_id and status='sending' and updated_at <= now()-interval '2 minutes';
$$;
revoke all on function public.recover_reservation_notification(uuid) from public,anon,authenticated;
grant execute on function public.recover_reservation_notification(uuid) to service_role;
commit;
