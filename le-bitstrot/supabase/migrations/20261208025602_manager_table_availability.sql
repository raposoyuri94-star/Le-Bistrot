begin;
create or replace function public.booking_availability(p_start timestamptz, p_guests integer)
returns table(id integer, seats integer, available boolean)
language sql stable security invoker set search_path = '' as $$
  select t.id, t.seats,
    t.status = 'available'
    and t.seats >= p_guests and p_start > now() and p_start < now() + interval '90 days'
    and (p_start at time zone 'Africa/Maputo')::time >= s.opens
    and ((p_start + make_interval(mins => s.duration_minutes)) at time zone 'Africa/Maputo')::time <= s.closes
    and (p_start at time zone 'Africa/Maputo')::date = ((p_start + make_interval(mins => s.duration_minutes)) at time zone 'Africa/Maputo')::date
    and not exists (select 1 from public.reservations r where r.table_id = t.id
      and (r.status = 'approved' or (r.status = 'pending' and r.hold_until > now()))
      and tstzrange(r.starts_at,r.ends_at,'[)') && tstzrange(p_start,p_start+make_interval(mins=>s.duration_minutes),'[)'))
  from public.restaurant_tables t cross join public.booking_settings s order by t.id;
$$;
commit;
