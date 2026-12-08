begin;
-- Keep a stable client-generated ID across creation retries. RLS still requires staff.
grant insert(id) on public.menu_items to authenticated;
commit;
