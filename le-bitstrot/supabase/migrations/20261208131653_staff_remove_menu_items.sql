begin;
grant delete on public.menu_items to authenticated;
create policy staff_remove_menu on public.menu_items for delete to authenticated
using (exists(select 1 from public.staff_members where user_id=(select auth.uid())));
commit;
