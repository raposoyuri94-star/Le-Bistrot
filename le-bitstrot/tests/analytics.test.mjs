import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';

function harness(prod = true, measurement = 'G-TEST123') {
  const scripts = [], events = [], storage = new Map();
  const window = { location: { origin: 'https://example.com', pathname: '/Le-Bistrot/', hostname: 'example.com', search: '?phone=private' }, innerHeight: 100, scrollY: 0, addEventListener() {}, removeEventListener() {} };
  const document = { title: 'Le Bistrot', referrer: 'https://search.example/private?q=secret', cookie: '', documentElement: { scrollHeight: 1000 }, head: { appendChild: script => scripts.push(script) }, createElement: () => ({}) };
  Object.defineProperty(window, 'dataLayer', { get: () => events, set: () => {} });
  const source = readFileSync(new URL('../src/analytics.ts', import.meta.url), 'utf8').replaceAll('import.meta.env', JSON.stringify({ PROD: prod, VITE_GA4_MEASUREMENT_ID: measurement, BASE_URL: '/Le-Bistrot/' }));
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, window, document, URL, localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } });
  return { api: exports, scripts, events, window };
}
test('no tag or events before consent or after refusal', () => {
  const { api, scripts, events } = harness();
  api.trackEvent('reservation_open'); api.setAnalyticsConsent('denied');
  assert.equal(scripts.length, 0); assert.equal(events.length, 0);
});
test('acceptance initializes once with sanitized page metadata', () => {
  const { api, scripts, events } = harness();
  api.setAnalyticsConsent('granted'); api.setAnalyticsConsent('granted');
  assert.equal(scripts.length, 1);
  const views = events.map(args => Array.from(args)).filter(args => args[1] === 'page_view');
  assert.equal(views.length, 1);
  assert.equal(views[0][2].page_location, 'https://example.com/Le-Bistrot/');
  assert.equal(views[0][2].page_referrer, 'https://search.example');
  assert.ok(!JSON.stringify(events).includes('secret'));
});
test('arbitrary events and personal properties are dropped; withdrawal disables tracking', () => {
  const { api, events, window } = harness();
  api.setAnalyticsConsent('granted');
  const before = events.length;
  api.trackEvent('customer_name', 'Ana');
  assert.equal(events.length, before);
  api.trackEvent('reservation_review', { name: 'Ana', phone: '123456789' });
  assert.ok(!JSON.stringify(events).includes('Ana'));
  api.setAnalyticsConsent('denied');
  const after = events.length;
  api.trackEvent('reservation_open');
  assert.equal(events.length, after);
  assert.equal(window['ga-disable-G-TEST123'], true);
});
test('development builds and missing IDs never load Google', () => {
  for (const args of [[false, 'G-TEST123'], [true, '']]) {
    const { api, scripts, events } = harness(...args);
    api.setAnalyticsConsent('granted'); api.trackEvent('reservation_open');
    assert.equal(scripts.length, 0); assert.equal(events.length, 0);
  }
});

const edgeSource = readFileSync(new URL('../supabase/functions/_shared/http.ts',import.meta.url),'utf8').replace(/\bexport /g,'')+'\n'+readFileSync(new URL('../supabase/functions/staff-analytics/index.ts', import.meta.url), 'utf8').replace(/^import .*;\r?\n/gm, '');
const edgeCode = ts.transpileModule(edgeSource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
async function endpoint({ user = null, staff = null, auth = 'Bearer test', env = {}, reportFetch = null } = {}) {
  let handler, calls = 0;
  vm.runInNewContext(edgeCode, {
    Deno: { env: { get: name => ({SITE_ORIGINS:'https://example.com',...env})[name]||'' }, serve: callback => { handler = callback; } },
    createClient: () => ({ auth: { getUser: async () => ({ data: { user }, error: null }) }, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: staff }) }) }) }) }),
    Response, Request,TextEncoder,TextDecoder,URLSearchParams,AbortSignal,btoa,atob,
    crypto:{subtle:{importKey:async()=>({}),sign:async()=>new Uint8Array([1])}},
    fetch: async (...args) => { calls++;if(reportFetch)return reportFetch(...args); throw new Error('Must not reach Google'); },
  });
  const response = await handler(new Request('https://example.com/functions/staff-analytics', { method: 'POST', headers: {Origin:'https://example.com',...(auth ? { Authorization: auth } : {})} }));
  return { response, calls };
}
test('private report rejects missing and invalid sessions before contacting Google', async () => {
  for (const args of [{ auth: '' }, { user: null }]) {
    const { response, calls } = await endpoint(args);
    assert.equal(response.status, 401); assert.equal(calls, 0);
  }
});
test('signed-in non-staff cannot access reports', async () => {
  const { response, calls } = await endpoint({ user: { id: 'non-staff' } });
  assert.equal(response.status, 403); assert.equal(calls, 0);
});
test('approved staff get an honest disconnected state without analytics credentials', async () => {
  const { response, calls } = await endpoint({ user: { id: 'staff' }, staff: { user_id: 'staff' } });
  assert.equal(response.status, 503); assert.equal(calls, 0);
});

test('staff report includes scoped historical, today and stream realtime visitor counts',async()=>{
  const requests=[];
  const result=await endpoint({user:{id:'staff'},staff:{user_id:'staff'},env:{GA4_PROPERTY_ID:'123',GA4_HOSTNAME:'example.com',GA4_STREAM_ID:'99',GA4_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'test@example.com',private_key:'AA=='})},reportFetch:async(url,options)=>{
    if(url.includes('oauth2'))return Response.json({access_token:'test-token'});
    const body=JSON.parse(options.body);requests.push(body);
    if(url.includes('runRealtimeReport')){assert.equal(body.dimensionFilter.filter.fieldName,'streamId');return Response.json({rows:[{metricValues:[{value:'7'}]}]});}
    assert.match(JSON.stringify(body.dimensionFilter),/hostName/);assert.match(JSON.stringify(body.dimensionFilter),/staff.html/);
    const dimension=body.dimensions[0]?.name;
    if(dimension)return Response.json({rows:[{dimensionValues:[{value:dimension==='pagePath'?'/Le-Bistrot/':dimension==='eventName'?'reservation_submitted':dimension==='deviceCategory'?'mobile':'Organic Search'}],metricValues:[{value:'20'}]}]});
    return Response.json({rows:[{metricValues:(body.dateRanges[0].startDate==='today'?['3','4','5']:['16','20','40','0.5']).map(value=>({value}))}]});
  }});
  assert.equal(result.response.status,200);const data=await result.response.json();
  assert.equal(data.users,16);assert.equal(data.realtimeUsers,7);assert.deepEqual(data.today,{users:3,sessions:4,views:5});
  assert.equal(data.devices[0].name,'mobile');assert.equal(data.sources[0].name,'Organic Search');assert.equal(requests.length,9);
});

test('realtime outage does not turn unavailable data into a zero or hide historical reports',async()=>{
  const result=await endpoint({user:{id:'staff'},staff:{user_id:'staff'},env:{GA4_PROPERTY_ID:'123',GA4_HOSTNAME:'example.com',GA4_STREAM_ID:'99',GA4_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'test@example.com',private_key:'AA=='})},reportFetch:async url=>url.includes('oauth2')?Response.json({access_token:'test-token'}):url.includes('runRealtimeReport')?Response.json({error:'Unavailable'},{status:503}):Response.json({rows:[]})});
  assert.equal(result.response.status,200);const data=await result.response.json();assert.equal(data.realtimeUsers,null);assert.equal(data.users,0);
});
