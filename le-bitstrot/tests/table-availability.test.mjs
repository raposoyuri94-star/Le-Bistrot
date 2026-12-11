import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
const source = readFileSync(new URL('../src/table-availability.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
const {hasCurrentBooking,serviceDayEnd,tableAvailability} = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const start = Date.parse('2026-12-08T17:00:00Z'), end = start + 5400000;
const row = {table_id:3,status:'approved',starts_at:new Date(start).toISOString(),ends_at:new Date(end).toISOString(),hold_until:new Date(start+1000).toISOString()};
test('bookings reserve their table from submission until the visit ends, for today only',()=>{
  // start = 19:00 Maputo on 2026-12-08
  assert.equal(hasCurrentBooking(3,[row],start-5*3600000),true); // booked earlier the same day
  assert.equal(hasCurrentBooking(3,[row],start),true);
  assert.equal(hasCurrentBooking(4,[row],start),false);
  assert.equal(hasCurrentBooking(3,[row],end-1),true);
  assert.equal(hasCurrentBooking(3,[row],end),false);
  const midnight = Date.parse('2026-12-07T22:00:00Z'); // 00:00 Maputo on the booking day
  assert.equal(hasCurrentBooking(3,[row],midnight-1),false); // previous day: not yet
  assert.equal(hasCurrentBooking(3,[row],midnight),true);
});
test('service day ends at Maputo midnight',()=>{
  assert.equal(serviceDayEnd(start),Date.parse('2026-12-08T22:00:00Z'));
  assert.equal(serviceDayEnd(Date.parse('2026-12-08T22:00:00Z')),Date.parse('2026-12-09T22:00:00Z'));
});
test('pending holds stop reserving at expiry; cancelled and declined never reserve',()=>{
  assert.equal(hasCurrentBooking(3,[{...row,status:'pending'}],start),true);
  assert.equal(hasCurrentBooking(3,[{...row,status:'pending'}],start-3600000),true);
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
