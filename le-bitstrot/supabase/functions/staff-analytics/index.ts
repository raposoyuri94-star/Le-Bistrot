import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import {http} from '../_shared/http.ts';

// This function is deployed to Supabase, never bundled into the public website.
Deno.serve(async (request: Request) => {
  const {reply,rejected}=http(request);
  if(rejected)return rejected;
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return reply({ error: 'Unauthorized' }, 401);
  try {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: { user }, error } = await client.auth.getUser(authorization.slice(7));
    if (error || !user) return reply({ error: 'Unauthorized' }, 401);
    const { data: staff, error: membershipError } = await client.from('staff_members').select('user_id').eq('user_id', user.id).maybeSingle();
    if (membershipError || !staff) return reply({ error: 'Forbidden' }, 403);

    const property = Deno.env.get('GA4_PROPERTY_ID') || '';
    const siteHost = Deno.env.get('GA4_HOSTNAME') || '';
    const sitePath = Deno.env.get('GA4_PATH_PREFIX') || '/Le-Bistrot/';
    if (!/^\d+$/.test(property) || !siteHost) return reply({ error: 'Analytics not configured' }, 503);
    const credentials = JSON.parse(Deno.env.get('GA4_SERVICE_ACCOUNT_JSON') || '{}');
    if (!credentials.client_email || !credentials.private_key) return reply({ error: 'Analytics not configured' }, 503);
    const encode = (value: string | Uint8Array) => {
      const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
      return btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    };
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${encode(JSON.stringify({ iss: credentials.client_email, scope: 'https://www.googleapis.com/auth/analytics.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }))}`;
    const pem = credentials.private_key.replace(/-----[^-]+-----|\s/g, '');
    const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), ch => ch.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${encode(new Uint8Array(signature))}` }), signal: AbortSignal.timeout(10000) });
    if (!tokenResponse.ok) return reply({ error: 'Analytics connection failed' }, 502);
    const token = await tokenResponse.json();
    const events = ['reservation_open', 'reservation_start', 'reservation_review', 'reservation_submitted', 'reservation_whatsapp_handoff', 'reservation_copy', 'menu_category', 'gallery_open', 'instagram_click', 'scroll_depth'];
    const siteFilter = { andGroup: { expressions: [
      { filter: { fieldName: 'hostName', stringFilter: { matchType: 'EXACT', value: siteHost } } },
      { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: sitePath } } },
      { notExpression: { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'ENDS_WITH', value: '/staff.html' } } } },
    ] } };
    const run = async (metrics: string[], dimensions: string[] = [], filter: unknown = siteFilter, limit = 100, today = false) => {
      const result = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`, {
        method: 'POST', headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateRanges: [{ startDate: today?'today':'7daysAgo', endDate: today?'today':'yesterday' }], metrics: metrics.map(name => ({ name })), dimensions: dimensions.map(name => ({ name })), dimensionFilter: filter, limit, orderBys: [{ metric: { metricName: metrics[0] }, desc: true }] }), signal: AbortSignal.timeout(15000),
      });
      if (!result.ok) throw new Error('Report failed');
      return result.json();
    };
    const eventFilter = { andGroup: { expressions: [siteFilter, { filter: { fieldName: 'eventName', inListFilter: { values: events } } }] } };
    const reviewFilter = { andGroup: { expressions: [siteFilter, { filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: 'reservation_review' } } }] } };
    const realtime=async()=>{
      const stream=Deno.env.get('GA4_STREAM_ID')||'';
      if(!/^\d+$/.test(stream))return null;
      try{
        const response=await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${property}:runRealtimeReport`,{method:'POST',headers:{Authorization:`Bearer ${token.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({metrics:[{name:'activeUsers'}],minuteRanges:[{startMinutesAgo:29,endMinutesAgo:0}],dimensionFilter:{filter:{fieldName:'streamId',stringFilter:{matchType:'EXACT',value:stream}}}}),signal:AbortSignal.timeout(10000)});
        if(!response.ok)return null;
        const result=await response.json();return Number(result.rows?.[0]?.metricValues?.[0]?.value||0);
      }catch{return null;}
    };
    const [overview, behavior, pages, reviews, submissions, today, devices, sources, realtimeUsers] = await Promise.all([
      run(['activeUsers', 'sessions', 'screenPageViews', 'engagementRate']), run(['eventCount'], ['eventName'], eventFilter),
      run(['screenPageViews'], ['pagePath'], siteFilter, 10), run(['sessions'], [], reviewFilter), run(['sessions'], [], { andGroup: { expressions: [siteFilter, { filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: 'reservation_submitted' } } }] } }),
      run(['activeUsers','sessions','screenPageViews'],[],siteFilter,100,true),
      run(['sessions'],['deviceCategory']),run(['sessions'],['sessionDefaultChannelGroup']),realtime(),
    ]);
    const values = overview.rows?.[0]?.metricValues || [];
    const number = (index: number) => Number(values[index]?.value || 0);
    const counts = new Map((behavior.rows || []).map((row: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }) => [row.dimensionValues[0].value, Number(row.metricValues[0].value)]));
    const reviewSessions = Number(reviews.rows?.[0]?.metricValues?.[0]?.value || 0);
    return reply({ users: number(0), sessions: number(1), views: number(2), engagementRate: number(3), reviewSessionRate: number(1) ? reviewSessions / number(1) : 0, submissionSessionRate: number(1) ? Number(submissions.rows?.[0]?.metricValues?.[0]?.value || 0) / number(1) : 0,
      realtimeUsers, today:{users:Number(today.rows?.[0]?.metricValues?.[0]?.value||0),sessions:Number(today.rows?.[0]?.metricValues?.[1]?.value||0),views:Number(today.rows?.[0]?.metricValues?.[2]?.value||0)},
      devices:(devices.rows||[]).map((row:{dimensionValues:{value:string}[];metricValues:{value:string}[]})=>({name:row.dimensionValues[0].value,count:Number(row.metricValues[0].value)})),
      sources:(sources.rows||[]).map((row:{dimensionValues:{value:string}[];metricValues:{value:string}[]})=>({name:row.dimensionValues[0].value,count:Number(row.metricValues[0].value)})),
      events: events.map(name => ({ name, count: counts.get(name) || 0 })),
      pages: (pages.rows || []).map((row: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }) => ({ path: row.dimensionValues[0].value, views: Number(row.metricValues[0].value) })), generatedAt: new Date().toISOString(),
    });
  } catch { return reply({ error: 'Analytics report unavailable' }, 502); }
});
