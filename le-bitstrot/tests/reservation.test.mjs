import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source = readFileSync(new URL('../src/reservation.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
const { restaurantNow, validateReservation, reservationMessage, reservationWhatsAppUrl } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const now = new Date('2026-11-29T23:30:00Z');
const request = { name: 'Ana Silva', phone: '+258 84 123 4567', date: '2026-12-01', time: '19:00', guests: 4, notes: 'Mesa na esplanada & alergia a frutos secos' };

test('uses the Mozambique date even across midnight UTC', () => {
  assert.deepEqual(restaurantNow(now), { date: '2026-11-30', time: '01:30' });
});
test('accepts a valid future enquiry', () => {
  assert.equal(validateReservation(request, now), '');
});
test('rejects past times including the current minute', () => {
  assert.ok(validateReservation({ ...request, date: '2026-11-30', time: '01:29' }, now));
  assert.ok(validateReservation({ ...request, date: '2026-11-30', time: '01:30' }, now));
  assert.equal(validateReservation({ ...request, date: '2026-11-30', time: '01:31' }, now), '');
});
test('rejects impossible dates, invalid times, contact details and party sizes', () => {
  for (const change of [{ date: '2027-02-30' }, { time: '25:00' }, { name: '  ' }, { phone: 'not a phone' }, { phone: '123' }, { guests: 0 }, { guests: 21 }, { guests: 1.5 }]) {
    assert.ok(validateReservation({ ...request, ...change }, now), JSON.stringify(change));
  }
});
test('opens the corrected recipient with an encoded enquiry, without sending it', () => {
  const url = new URL(reservationWhatsAppUrl(request));
  assert.equal(url.origin, 'https://wa.me');
  assert.equal(url.pathname, '/13855605576');
  assert.equal(url.searchParams.get('text'), reservationMessage(request));
  assert.match(url.searchParams.get('text'), /Pessoas: 4/);
  assert.match(url.searchParams.get('text'), /esplanada & alergia/);
  assert.match(url.searchParams.get('text'), /Aguardo a vossa confirmação/);
});
