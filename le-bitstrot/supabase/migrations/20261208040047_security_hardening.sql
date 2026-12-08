begin;
-- Supabase's automatic RLS helper is an event trigger, not a client API.
-- Leave its event-trigger behavior and its owner's privileges intact.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;
commit;
