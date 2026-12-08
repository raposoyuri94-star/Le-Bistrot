import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('menu management permissions and public visibility',async t=>{
  const db=new PGlite();
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
      grant usage on schema public,auth to anon,authenticated,service_role;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      insert into auth.users values('073295d2-5122-44a0-9e18-2bc07a8d0520'),('11111111-1111-4111-8111-111111111111');
      create publication supabase_realtime;`);
    await db.exec(readFileSync(new URL('../supabase/migrations/001_staff_tables.sql',import.meta.url),'utf8'));
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208033631_editable_website_content.sql',import.meta.url),'utf8'));
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208131653_staff_remove_menu_items.sql',import.meta.url),'utf8'));
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208140727_menu_creation_request_ids.sql',import.meta.url),'utf8'));
    await db.exec("insert into public.staff_members values('073295d2-5122-44a0-9e18-2bc07a8d0520')");
    const role=async(name,uid='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec(`set role ${name}`);};
    await t.test('public can read nine active items but cannot change prices',async()=>{
      await role('anon');await assert.rejects(db.exec('delete from public.menu_items'),/permission denied/);assert.equal((await db.query('select * from public.menu_items')).rows.length,9);
      await assert.rejects(db.exec('update public.menu_items set price=0'),/permission denied/);
    });
    await t.test('non-staff cannot add or edit dishes',async()=>{
      await role('authenticated','11111111-1111-4111-8111-111111111111');
      assert.equal((await db.query('delete from public.menu_items returning id')).rows.length,0);
      assert.equal((await db.query('update public.menu_items set price=0,version=version+1 returning id')).rows.length,0);
      await assert.rejects(db.exec("insert into public.menu_items(name,course,price) values('Unauthorized','Entradas',1)"),/row-level security/);
    });
    await t.test('staff can edit a name, description, price and visibility without changing its ID',async()=>{
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      const {rows}=await db.query("update public.menu_items set name='Bife especial',description='Batatas e molho',price=550.50,active=false,version=1 where name='Bife com batatas fritas' and version=0 returning *");
      assert.equal(rows[0].price,'550.50');assert.equal(rows[0].name,'Bife especial');assert.ok(rows[0].id);
      assert.equal((await db.query("update public.menu_items set price=1,version=1 where id=$1 and version=0 returning id",[rows[0].id])).rows.length,0);
      await assert.rejects(db.exec('update public.menu_items set price=-1,version=version+1'),/check constraint/);
      await assert.rejects(db.exec("update public.menu_items set course='Invalid',version=version+1"),/check constraint/);

      const added=await db.query("insert into public.menu_items(name,course,price) values('Novo prato','Entradas',250) returning id");assert.ok(added.rows[0].id);
    });
    await t.test('inactive dishes disappear publicly but are retained for staff',async()=>{
      await role('anon');assert.equal((await db.query("select * from public.menu_items where name='Bife especial'")).rows.length,0);
      assert.equal((await db.query("select * from public.menu_items where name='Novo prato'")).rows.length,1);
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');assert.equal((await db.query("select * from public.menu_items where name='Bife especial'")).rows.length,1);
    });
    await t.test('creation retries reuse the ID without changing an existing dish',async()=>{
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      const sql="insert into public.menu_items(id,name,course,price) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',$1,'Entradas',123) on conflict(id) do nothing returning id";
      assert.equal((await db.query(sql,['Retry dish'])).rows.length,1);
      assert.equal((await db.query(sql,['Changed retry'])).rows.length,0);
      assert.equal((await db.query("select name from public.menu_items where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'")).rows[0].name,'Retry dish');
      await db.exec("delete from public.menu_items where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'");
      await role('authenticated','11111111-1111-4111-8111-111111111111');
      await assert.rejects(db.query(sql,['Unauthorized']),/row-level security/);
    });
    await t.test('staff removal checks versions and deletes active and hidden dishes',async()=>{
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      assert.equal((await db.query("delete from public.menu_items where name='Bife especial' and version=0 returning id")).rows.length,0);
      assert.equal((await db.query("delete from public.menu_items where name='Bife especial' and version=1 returning id")).rows.length,1);
      assert.equal((await db.query("delete from public.menu_items where name='Novo prato' and version=0 returning id")).rows.length,1);
      await role('anon');assert.equal((await db.query("select * from public.menu_items where name in ('Bife especial','Novo prato')")).rows.length,0);
      assert.equal((await db.query('select * from public.menu_items')).rows.length,8);
    });
  }finally{await db.close();}
});
