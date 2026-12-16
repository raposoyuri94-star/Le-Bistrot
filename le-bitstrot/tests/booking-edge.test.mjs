import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

async function invoke(file, body, options = {}) {
  let handler, writes = 0, verifications = 0;
  const env = { SITE_ORIGINS: 'https://example.com', SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'server-only', TURNSTILE_SECRET_KEY: 'captcha-secret', ...options.env };
  const shared = readFileSync(new URL('../supabase/functions/_shared/http.ts', import.meta.url), 'utf8').replace(/\bexport /g, '');
  const source = readFileSync(new URL(`../supabase/functions/${file}/index.ts`, import.meta.url), 'utf8').replace(/^import .*;\r?\n/gm, '');
  const code = ts.transpileModule(shared + '\n' + source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(code, {
    Deno: { env: { get: name => env[name] }, serve: fn => { handler = fn; } }, Request, Response, URL, URLSearchParams, AbortSignal, Intl, TextDecoder,
    console: { warn() {} },
    createClient: () => ({
      auth: { getUser: async () => ({ data: { user: options.user || null }, error: null }) },
      rpc: async (name) => { if (name === 'submit_sms_reservation') writes++; return { data: name === 'booking_availability' ? [{ id: 1, seats: 2, available: true }] : { id: body.id, status: 'pending', hold_until: new Date(Date.now()+1800000).toISOString() }, error: null }; },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: options.staff || null }) }) }) }),
    }),
    fetch: async () => { verifications++; return Response.json({ success: options.challenge !== false, action: options.action || 'booking', hostname: options.hostname || 'example.com', 'error-codes': options.codes || (options.challenge === false ? ['invalid-input-response'] : []) }, { status: options.httpStatus || 200 }); },
  });
  const response = await handler(new Request('https://test.supabase.co/functions/v1/' + file, { method: 'POST', headers: { Origin: options.origin || 'https://example.com', ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}) }, body: JSON.stringify(body) }));
  return { response, writes, verifications, json: await response.json() };
}
const booking = { action: 'submit', id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', table: 1, name: 'Ana', phone: '+258841234567', guests: 2, notes: '', start: new Date(Date.now()+3*86400000).toISOString(), smsConsent: true, token: 'challenge-token' };
test('public availability returns table information without writing', async () => {
  const result = await invoke('booking', { action: 'availability', start: booking.start, guests: 2 });
  assert.equal(result.response.status, 200); assert.deepEqual(result.json.tables, [{ id: 1, seats: 2, available: true }]); assert.equal(result.writes,0);
});
test('submission requires valid challenge, matching hostname and booking action', async () => {
  for (const options of [{ challenge: false }, { hostname: 'wrong.example' }, { action: 'other' }]) {
    const result = await invoke('booking', booking, options);
    assert.equal(result.response.status, 400); assert.equal(result.writes, 0);
  }
});
test('missing anti-bot configuration fails closed', async () => {
  const result = await invoke('booking', booking, { env: { TURNSTILE_SECRET_KEY: '' } });
  assert.equal(result.response.status, 503); assert.equal(result.writes, 0);
});
test('Cloudflare HTTP 400 errors are parsed without treating expired tokens as server failures', async () => {
  const expired = await invoke('booking', booking, { challenge: false, httpStatus: 400, codes: ['timeout-or-duplicate'] });
  assert.equal(expired.response.status,400); assert.equal(expired.writes,0);
  const misconfigured = await invoke('booking', booking, { challenge:false, httpStatus:400, codes:['invalid-input-secret'] });
  assert.equal(misconfigured.response.status,503); assert.equal(misconfigured.writes,0);
});
test('valid submission saves once and returns pending status, not approval', async () => {
  const result = await invoke('booking', booking);
  assert.equal(result.response.status, 200); assert.equal(result.writes, 1); assert.equal(result.json.status,'pending');
});
test('invalid phone and unapproved origins cannot write', async () => {
  const phone = await invoke('booking', { ...booking, phone: '12345' });
  assert.equal(phone.response.status,400); assert.equal(phone.writes,0);
  const origin = await invoke('booking', booking, { origin: 'https://untrusted.example' });
  assert.equal(origin.response.status,403); assert.equal(origin.writes,0);
});
test('staff decisions require a verified staff identity', async () => {
  for (const options of [{}, { token: 'invalid' }, { token: 'valid', user: { id: 'non-staff' } }]) {
    const result = await invoke('staff-reservations', { id: booking.id, action: 'approved' }, options);
    assert.equal(result.response.status,options.user ? 403 : 401);
    assert.equal(result.writes,0); assert.equal(result.verifications,0);
  }
});
test('oversized request streams are rejected before booking or staff mutations', async () => {
  for (const notes of ['x'.repeat(9000),'🌴'.repeat(2500)]) {
    const result=await invoke('booking',{...booking,notes});
    assert.equal(result.response.status,413);assert.equal(result.writes,0);assert.equal(result.verifications,0);
  }
  const staff=await invoke('staff-reservations',{id:booking.id,action:'approved',padding:'x'.repeat(3000)},{token:'valid',user:{id:'staff'},staff:{user_id:'staff'}});
  assert.equal(staff.response.status,413);
});
