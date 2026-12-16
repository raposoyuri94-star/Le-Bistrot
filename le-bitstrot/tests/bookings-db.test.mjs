import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

test('reservation PostgreSQL constraints, staff permissions and notification queue', async t => {
  const db = new PGlite({ extensions: { btree_gist } });
  try {
    await db.exec(`create schema extensions; create schema auth;
      create role anon; create role authenticated; create role service_role bypassrls;
      grant usage on schema public,auth to anon,authenticated,service_role;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      insert into auth.users values ('073295d2-5122-44a0-9e18-2bc07a8d0520'),('11111111-1111-4111-8111-111111111111');
      create publication supabase_realtime;
    `);
    await db.exec(readFileSync(new URL('../supabase/migrations/001_staff_tables.sql', import.meta.url), 'utf8'));
    await db.exec(readFileSync(new URL('../supabase/migrations/20261207195138_reservation_requests.sql', import.meta.url), 'utf8'));
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208025602_manager_table_availability.sql', import.meta.url), 'utf8'));
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208135510_staff_workflow_safety.sql', import.meta.url), 'utf8'));
    await db.exec(readFileSync(new URL('../supabase/migrations/20261208140709_staff_recovery_and_menu_idempotency.sql', import.meta.url), 'utf8'));
    await db.exec(readFileSync(new URL('../supabase/migrations/20261216000000_sms_confirmations.sql', import.meta.url), 'utf8'));
    await db.exec(`insert into public.staff_members values ('073295d2-5122-44a0-9e18-2bc07a8d0520');`);
    const start = new Date(Date.now() + 3 * 86400000); start.setUTCHours(10,0,0,0);
    const request = ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 'Ana', '+258841234567', 2, '', start.toISOString(), true];
    const submit = (changes = {}) => db.query('select public.submit_sms_reservation($1,$2,$3,$4,$5,$6,$7,$8) as receipt', Object.assign([...request], changes));
    const role = async (name, uid = '') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]); await db.exec(`set role ${name}`); };
    await t.test('manager statuses directly control public availability and final booking validation', async () => {
      await role('service_role');
      for (const status of ['occupied','reserved','unavailable','available']) {
        await db.query('update public.restaurant_tables set status=$1,version=version+1 where id=7', [status]);
        const { rows } = await db.query('select * from public.booking_availability($1,2) where id=7', [start.toISOString()]);
        assert.equal(rows[0].available, status === 'available');
        if (status !== 'available') await assert.rejects(submit({ 0: '77777777-7777-4777-8777-777777777777', 1: 7 }), /no longer available/);
      }
    });
    await t.test('service-only submission is pending and creates no confirmation', async () => {
      await role('service_role');
      const saved = await submit(); assert.equal(saved.rows[0].receipt.status, 'pending');
      assert.equal((await db.query('select count(*)::int as n from public.reservation_notifications')).rows[0].n, 0);
    });
    await t.test('repeat submission is idempotent; changed payload cannot reuse reference', async () => {
      await submit();
      assert.equal((await db.query('select count(*)::int as n from public.reservations')).rows[0].n, 1);
      await assert.rejects(submit({ 2: 'Other name' }), /Request ID already used/);
    });
    await t.test('pending overlap is rejected; adjacent visits are allowed', async () => {
      await assert.rejects(db.query(`insert into public.reservations(id,table_id,guest_name,phone,guests,starts_at,ends_at,hold_until)
        values('88888888-8888-4888-8888-888888888888',1,'Other guest','+258841234568',2,$1,$1::timestamptz+interval '90 minutes',now()+interval '30 minutes')`, [start.toISOString()]), /exclusion constraint/);
      await assert.rejects(submit({ 0: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' }), /no longer available/);
      const adjacent = new Date(start.getTime() + 90 * 60000).toISOString();
      assert.equal((await submit({ 0: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 6: adjacent })).rows[0].receipt.status, 'pending');
    });
    await t.test('capacity, opening hours and blocked tables are validated on the server', async () => {
      await assert.rejects(submit({ 0: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 1: 2, 4: 3 }), /no longer available/);
      const late = new Date(start); late.setUTCHours(20,45);
      await assert.rejects(submit({ 0: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 1: 2, 6: late.toISOString() }), /no longer available/);
      await db.exec("update public.restaurant_tables set status='unavailable',version=version+1 where id=2");
      await assert.rejects(submit({ 0: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 1: 2 }), /no longer available/);
    });
    await t.test('anonymous callers cannot read guest data or invoke submission RPC', async () => {
      await role('anon');
      await assert.rejects(db.query('select * from public.reservations'), /permission denied/);
      await assert.rejects(submit(), /permission denied/);
      await assert.rejects(db.query('select * from public.reservation_notifications'), /permission denied/);
    });
    await t.test('signed-in non-staff cannot see or decide reservations', async () => {
      await role('authenticated','11111111-1111-4111-8111-111111111111');
      assert.equal((await db.query('select * from public.reservations')).rows.length, 0);
      assert.equal((await db.query("update public.reservations set status='approved' returning id")).rows.length, 0);
    });
    await t.test('staff approval is atomic with a single queued confirmation', async () => {
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await db.query("update public.reservations set status='approved' where id=$1", [request[0]]);
      assert.equal((await db.query('select status from public.reservation_notifications')).rows[0].status, 'queued');
      await assert.rejects(db.query("update public.reservations set status='approved' where id=$1", [request[0]]), /already decided/);
      await assert.rejects(db.query("update public.reservations set guest_name='Changed'"), /permission denied/);
      await assert.rejects(db.query("update public.reservation_notifications set status='accepted'"), /permission denied/);
    });
    await t.test('declining frees the slot and does not queue a message', async () => {
      await db.query("update public.reservations set status='declined' where id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'");
      assert.equal((await db.query('select count(*)::int as n from public.reservation_notifications')).rows[0].n, 1);
      await role('service_role');
      const data = await db.query('select * from public.booking_availability($1,2)', [new Date(start.getTime() + 90 * 60000).toISOString()]);
      assert.equal(data.rows.find(row => row.id === 1).available, true);
    });
    await t.test('expired requests cannot be approved and can be replaced', async () => {
      await submit({ 0: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 1: 3 });
      await db.exec("update public.reservations set hold_until=now()-interval '1 minute' where id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'");
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await assert.rejects(db.exec("update public.reservations set status='approved' where id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'"), /expired/);
      await role('service_role');
      await submit({ 0: 'ffffffff-ffff-4fff-8fff-ffffffffffff', 1: 3 });
      assert.equal((await db.query("select status from public.reservations where id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'")).rows[0].status, 'expired');
    });
    await t.test('approval without SMS consent creates no message', async () => {
      await submit({ 0: '99999999-9999-4999-8999-999999999999', 1: 4, 7: false });
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await db.exec("update public.reservations set status='approved' where id='99999999-9999-4999-8999-999999999999'");
      assert.equal((await db.query('select count(*)::int as n from public.reservation_notifications')).rows[0].n, 1);
    });
    await t.test('failed sends can be retried once while uncertain and accepted sends cannot', async () => {
      await role('service_role');
      for(const status of ['unknown','accepted','sending']){
        await db.query('update public.reservation_notifications set status=$1 where reservation_id=$2',[status,request[0]]);
        assert.equal((await db.query('select public.claim_sms_notification($1) as claimed',[request[0]])).rows[0].claimed,null);
      }
      await db.query("update public.reservation_notifications set status='failed' where reservation_id=$1",[request[0]]);
      assert.ok((await db.query('select public.claim_sms_notification($1) as claimed',[request[0]])).rows[0].claimed);
      assert.equal((await db.query('select public.claim_sms_notification($1) as claimed',[request[0]])).rows[0].claimed,null);
      await db.query("update public.reservation_notifications set status='queued' where reservation_id=$1",[request[0]]);
    });
    await t.test('only one worker claims a notification; in-flight confirmations block cancellation', async () => {
      await role('service_role');
      assert.ok((await db.query('select public.claim_sms_notification($1) as claimed', [request[0]])).rows[0].claimed);
      assert.equal((await db.query('select public.claim_sms_notification($1) as claimed', [request[0]])).rows[0].claimed, null);
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await assert.rejects(db.query("update public.reservations set status='cancelled' where id=$1", [request[0]]), /in progress/);
      await role('service_role');
      await db.query("update public.reservation_notifications set status='accepted' where reservation_id=$1", [request[0]]);
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await db.query("update public.reservations set status='cancelled' where id=$1", [request[0]]);
      assert.equal((await db.query('select status from public.reservations where id=$1',[request[0]])).rows[0].status,'cancelled');
    });
    await t.test('stale sends recover to unknown and stop blocking cancellation without permitting a resend',async()=>{
      const id='55555555-5555-4555-8555-555555555555';
      await role('service_role');await submit({0:id,1:5});
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await db.query("update public.reservations set status='approved' where id=$1",[id]);
      await assert.rejects(db.query('select public.recover_reservation_notification($1)',[id]),/permission denied/);
      await role('service_role');
      assert.ok((await db.query('select public.claim_sms_notification($1) as claimed',[id])).rows[0].claimed);
      await db.query('select public.recover_reservation_notification($1)',[id]);
      assert.equal((await db.query('select status from public.reservation_notifications where reservation_id=$1',[id])).rows[0].status,'sending');
      await db.query("update public.reservation_notifications set updated_at=now()-interval '3 minutes' where reservation_id=$1",[id]);
      await db.exec('begin');
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await db.query("update public.reservations set status='cancelled' where id=$1",[id]);
      await db.exec('rollback');await role('service_role');
      await db.query('select public.recover_reservation_notification($1)',[id]);
      assert.equal((await db.query('select status from public.reservation_notifications where reservation_id=$1',[id])).rows[0].status,'unknown');
      assert.equal((await db.query('select public.claim_sms_notification($1) as claimed',[id])).rows[0].claimed,null);
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await db.query("update public.reservations set status='cancelled' where id=$1",[id]);
    });
    await t.test('completed bookings cannot be cancelled or send confirmations, including direct staff writes',async()=>{
      await role('service_role');
      const id='99999999-9999-4999-8999-999999999999';
      await db.query("update public.reservations set starts_at=now()-interval '2 hours',ends_at=now()-interval '30 minutes',sms_consent=true where id=$1",[id]);
      await db.query("insert into public.reservation_notifications(reservation_id,status) values($1,'failed')",[id]);
      assert.equal((await db.query('select public.claim_sms_notification($1) as claimed',[id])).rows[0].claimed,null);
      await role('authenticated','073295d2-5122-44a0-9e18-2bc07a8d0520');
      await assert.rejects(db.query("update public.reservations set status='cancelled' where id=$1",[id]),/Completed reservations/);
      await assert.rejects(db.query('select public.claim_sms_notification($1)',[id]),/permission denied/);
    });
  } finally { await db.close(); }
});
