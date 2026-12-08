import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('automatic RLS helper is not client-executable and still runs as an event trigger',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`create role anon;create role authenticated;
      create table public.event_log(event text);
      create function public.rls_auto_enable() returns event_trigger language plpgsql security definer as $$begin insert into public.event_log values('fired');end;$$;
      create event trigger ensure_rls on ddl_command_end execute function public.rls_auto_enable();`);
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208040047_security_hardening.sql',import.meta.url),'utf8'));
    const {rows}=await db.query("select has_function_privilege('anon','public.rls_auto_enable()','execute') as anon,has_function_privilege('authenticated','public.rls_auto_enable()','execute') as authenticated");
    assert.equal(rows[0].anon,false);assert.equal(rows[0].authenticated,false);
    await db.exec('truncate public.event_log;create table public.new_table(id integer)');
    assert.ok((await db.query('select * from public.event_log')).rows.length>0);
  }finally{await db.close();}
});
