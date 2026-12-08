begin;
create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(btrim(name)) between 2 and 100),
  description text not null default '' check(length(description)<=500),
  course text not null check(course in ('Entradas','Pratos principais','Sobremesas')),
  price numeric(10,2) not null check(price between 0 and 1000000),
  active boolean not null default true,
  sort_order integer not null default 0 check(sort_order>=0),
  version integer not null default 0 check(version>=0),
  updated_at timestamptz not null default now()
);
insert into public.menu_items(name,description,course,price,sort_order) values
('Sopa de cebola','Cebola cozinhada lentamente, caldo e tosta de Gruyère','Entradas',14,0),
('Burrata e citrinos','Laranja sanguínea, funcho e azeite de manjericão','Entradas',17,1),
('Tártaro de novilho','Novilho cortado à mão, alcaparras, cornichons e pão de fermentação natural','Entradas',19,2),
('Bife com batatas fritas','Bife de fraldinha, molho de pimenta e batatas fritas','Pratos principais',32,0),
('Frango assado','Manteiga de ervas, legumes da estação e molho do assado','Pratos principais',28,1),
('Risoto de cogumelos','Arroz arbório, parmesão curado e tomilho fresco','Pratos principais',26,2),
('Crème brûlée','Creme de baunilha com açúcar caramelizado','Sobremesas',11,0),
('Fondant de chocolate','Chocolate negro quente e gelado de baunilha','Sobremesas',13,1),
('Tarte fina de pera','Massa folhada, pera escalfada e crème fraîche','Sobremesas',12,2);
alter table public.menu_items enable row level security;
revoke all on public.menu_items from anon,authenticated;
grant select on public.menu_items to anon,authenticated;
grant insert(name,description,course,price,active,sort_order) on public.menu_items to authenticated;
grant update(name,description,course,price,active,sort_order,version) on public.menu_items to authenticated;
grant all on public.menu_items to service_role;
create policy public_read_active_menu on public.menu_items for select to anon,authenticated using(active);
create policy staff_read_menu on public.menu_items for select to authenticated
using(exists(select 1 from public.staff_members where user_id=(select auth.uid())));
create policy staff_add_menu on public.menu_items for insert to authenticated
with check(exists(select 1 from public.staff_members where user_id=(select auth.uid())));
create policy staff_edit_menu on public.menu_items for update to authenticated
using(exists(select 1 from public.staff_members where user_id=(select auth.uid())))
with check(exists(select 1 from public.staff_members where user_id=(select auth.uid())));
create function public.stamp_menu_item() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.version<>old.version+1 then raise exception 'Menu changed; reload before saving'; end if;
  new.updated_at=now();return new;
end;
$$;
revoke all on function public.stamp_menu_item() from public,anon,authenticated;
create trigger stamp_menu_item before update on public.menu_items for each row execute function public.stamp_menu_item();
commit;
