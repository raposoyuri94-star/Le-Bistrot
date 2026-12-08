import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source = readFileSync(new URL('../src/staff-reservation-window.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
const { reservationStatus, staysOnPanel, countsOnPanel } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
const submitted = Date.parse('2026-12-08T10:00:00Z');
const day = 86400000;
const row = { status: 'declined', created_at: new Date(submitted).toISOString(), hold_until: new Date(submitted + 1800000).toISOString(), starts_at: '2026-12-10T17:00:00Z', ends_at: '2026-12-10T18:30:00Z' };

test('declined and expired requests leave at exactly 24 hours from submission, regardless of scheduled start', () => {
  for (const status of ['declined', 'expired']) {
    const request = { ...row, status };
    assert.equal(staysOnPanel(request, submitted + day - 1), true);
    assert.equal(countsOnPanel(request, submitted + day - 1), true);
    assert.equal(staysOnPanel(request, submitted + day), false);
    assert.equal(countsOnPanel(request, submitted + day), false);
  }
});

test('pending requests whose hold elapsed use the same submission deadline', () => {
  const request = { ...row, status: 'pending' };
  assert.equal(reservationStatus(request, submitted), 'pending');
  assert.equal(reservationStatus(request, submitted + 1800000), 'expired');
  assert.equal(staysOnPanel(request, submitted + day - 1), true);
  assert.equal(staysOnPanel(request, submitted + day), false);
});

test('confirmed counts end at the scheduled end, while the record remains in history', () => {
  const request = { ...row, status: 'approved' };
  const end = Date.parse(request.ends_at);
  assert.equal(countsOnPanel(request, submitted + day), true);
  assert.equal(countsOnPanel(request, end - 1), true);
  assert.equal(countsOnPanel(request, end), false);
  assert.equal(staysOnPanel(request, end), true);
});

test('submission age does not hide a still-pending or cancelled request', () => {
  assert.equal(staysOnPanel({ ...row, status: 'pending', hold_until: '2026-12-10T17:00:00Z' }, submitted + day), true);
  assert.equal(staysOnPanel({ ...row, status: 'cancelled' }, submitted + day), true);
});
