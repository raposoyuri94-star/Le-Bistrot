import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
const source = readFileSync(new URL('../src/table-availability.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
const {hasCurrentBooking,tableAvailability} = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const start = Date.parse('2026-12-08T17:00:00Z'), end = start + 5400000;
const row = {table_id:3,status:'approved',starts_at:new Date(start).toISOString(),ends_at:new Date(end).toISOString(),hold_until:new Date(start+1000).toISOString()};
test('confirmed bookings reserve only their table during the scheduled 90-minute interval',()=>{
  assert.equal(hasCurrentBooking(3,[row],start-1),false);
  assert.equal(hasCurrentBooking(3,[row],start),true);
  assert.equal(hasCurrentBooking(4,[row],start),false);
  assert.equal(hasCurrentBooking(3,[row],end-1),true);
  assert.equal(hasCurrentBooking(3,[row],end),false);
});
test('pending holds stop reserving at expiry; cancelled and declined never reserve',()=>{
  assert.equal(hasCurrentBooking(3,[{...row,status:'pending'}],start),true);
  assert.equal(hasCurrentBooking(3,[{...row,status:'pending'}],start+1000),false);
  for(const status of ['declined','cancelled','expired']) assert.equal(hasCurrentBooking(3,[{...row,status}],start),false);
});
test('manual occupancy and unavailable states survive booking completion',()=>{
  assert.equal(tableAvailability('available',true),'reserved');
  assert.equal(tableAvailability('available',false),'available');
  for(const status of ['reserved','occupied','unavailable']) {
    assert.equal(tableAvailability(status,true),status);
    assert.equal(tableAvailability(status,false),status);
  }
});
