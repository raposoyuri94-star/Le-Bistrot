import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

async function invoke(options={}){
  let handler,sends=0,saved;
  const env={SITE_ORIGINS:'https://example.com',SUPABASE_URL:'https://test.supabase.co',SUPABASE_ANON_KEY:'public',SUPABASE_SERVICE_ROLE_KEY:'server',WHATSAPP_ACCESS_TOKEN:'test',WHATSAPP_PHONE_NUMBER_ID:'test',WHATSAPP_TEMPLATE_NAME:'test',WHATSAPP_TEMPLATE_LANGUAGE:'pt',WHATSAPP_GRAPH_VERSION:'v99.0'};
  const current={whatsapp_consent:true,ends_at:new Date(Date.now()+(options.completed?-1000:3600000)).toISOString()};
  const source=readFileSync(new URL('../supabase/functions/_shared/http.ts',import.meta.url),'utf8').replace(/\bexport /g,'')+'\n'+readFileSync(new URL('../supabase/functions/staff-reservations/index.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
  const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  vm.runInNewContext(code,{
    Deno:{env:{get:key=>env[key]},serve:fn=>handler=fn},Request,Response,URL,AbortSignal,Intl,TextDecoder,
    createClient:()=>({auth:{getUser:async()=>({data:{user:{id:'staff'}}})},
      from:table=>{
        const query={select:()=>query,eq:()=>query,maybeSingle:async()=>({data:table==='staff_members'?{user_id:'staff'}:current}),
          update:payload=>{if(table==='reservation_notifications')saved=payload;return query;},
          then:resolve=>Promise.resolve({error:null,data:[]}).then(resolve)};
        return query;
      },
      rpc:async name=>name==='recover_reservation_notification'?{error:options.recoveryError?{message:'Unavailable'}:null}:{data:options.claimed===false?null:{table_id:3,guests:2,phone:'+258841234567',starts_at:new Date(Date.now()+1800000).toISOString()}}
    }),
    fetch:async()=>{sends++;if(options.timeout)throw new Error('Timeout');return Response.json(options.status?{error:'Rejected'}:{messages:[{id:'provider-message'}]},{status:options.status||200});}
  });
  const response=await handler(new Request('https://test.supabase.co/functions/v1/staff-reservations',{method:'POST',headers:{Origin:'https://example.com',Authorization:'Bearer test'},body:JSON.stringify({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',action:'notify'})}));
  return {sends,saved,status:response.status,json:await response.json()};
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
