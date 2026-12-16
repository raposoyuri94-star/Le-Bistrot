import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

async function invoke(options={}){
  let handler,sends=0,saved,payload,decision;
  const env={SITE_ORIGINS:'https://example.com',SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'public',SUPABASE_SERVICE_ROLE_KEY:'server',TWILIO_ACCOUNT_SID:'AC'+'a'.repeat(32),TWILIO_AUTH_TOKEN:'test',TWILIO_MESSAGING_SERVICE_SID:'MG'+'b'.repeat(32)};
  if(options.unconfigured) delete env.TWILIO_AUTH_TOKEN;
  const current={sms_consent:options.consent ?? true,ends_at:new Date(Date.now()+(options.completed?-1000:3600000)).toISOString()};
  const source=readFileSync(new URL('../supabase/functions/_shared/http.ts',import.meta.url),'utf8').replace(/\bexport /g,'')+'\n'+readFileSync(new URL('../supabase/functions/staff-reservations/index.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
  const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  vm.runInNewContext(code,{
    Deno:{env:{get:key=>env[key]},serve:fn=>handler=fn},Request,Response,URL,URLSearchParams,btoa,AbortSignal,Intl,TextDecoder,
    createClient:()=>({auth:{getUser:async()=>({data:{user:{id:'staff'}}})},
      from:table=>{
        const query={select:()=>query,eq:()=>query,gt:()=>query,maybeSingle:async()=>({data:table==='staff_members'?{user_id:'staff'}:current}),
          update:payload=>{if(table==='reservations')decision=payload.status;
            if(table==='reservation_notifications')saved=payload;return query;},
          then:resolve=>Promise.resolve({error:null,data:options.conflict?[]:[{id:1}]}).then(resolve)};
        return query;
      },
      rpc:async name=>name==='recover_reservation_notification'?{error:options.recoveryError?{message:'Unavailable'}:null}:{data:options.claimed===false?null:{table_id:3,guests:2,phone:'+258841234567',starts_at:'2030-05-12T22:30:00Z'}}
    }),
    fetch:async(url,init)=>{sends++;payload=Object.fromEntries(init.body);if(options.timeout)throw new Error('Timeout');return Response.json(options.status?{error:'Rejected'}:{sid:'provider-message',status:'queued'},{status:options.status||200});}
  });
  const response=await handler(new Request('https://test.supabase.co/functions/v1/staff-reservations',{method:'POST',headers:{Origin:'https://example.com',Authorization:'Bearer test'},body:JSON.stringify({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',action:options.action ?? 'notify'})}));
  return {sends,saved,payload,decision,status:response.status,json:await response.json()};
}

test('only clear provider rejection becomes retryable; timeouts and server failures stay uncertain',async()=>{
  for(const options of [{status:400},{status:500},{status:408},{timeout:true},{}]){
    const result=await invoke(options);
    assert.equal(result.sends,1);
    assert.equal(result.saved.status,options.status===400?'failed':!options.status&&!options.timeout?'accepted':'unknown');
  }
});
test('completed and already claimed bookings never contact the notification provider',async()=>{
  const completed=await invoke({completed:true});assert.equal(completed.status,409);assert.equal(completed.sends,0);
  const claimed=await invoke({claimed:false});assert.equal(claimed.json.notification,'already_processed');assert.equal(claimed.sends,0);
  const recoveryError=await invoke({recoveryError:true});assert.equal(recoveryError.status,503);assert.equal(recoveryError.sends,0);
});

test('approval sends one confirmation with the Maputo date, time, table and party size', async () => {
  const result = await invoke({ action: 'approved' });
  assert.equal(result.decision, 'approved');
  assert.equal(result.sends, 1);
  assert.equal(result.json.notification, 'accepted');
  assert.equal(result.saved.provider_message_id, 'provider-message');
  assert.deepEqual(result.payload, {
    To: '+258841234567',
    MessagingServiceSid: 'MG' + 'b'.repeat(32),
    Body: 'Le Bistrot: reserva confirmada para 13/05/2030, 00:30. Mesa 3. Pessoas: 2.',
  });
});

test('approval respects consent, configuration and conflicts, and other decisions never send', async () => {
  for (const [options, status, notice] of [
    [{ consent: false }, 200, 'no_consent'],
    [{ unconfigured: true }, 200, 'not_configured'],
    [{ conflict: true }, 409, undefined],
    [{ action: 'declined' }, 200, undefined],
    [{ action: 'cancelled' }, 200, undefined],
  ]) {
    const result = await invoke({ action: 'approved', ...options });
    assert.equal(result.status, status);
    assert.equal(result.json.notification, notice);
    assert.equal(result.sends, 0);
  }
});
