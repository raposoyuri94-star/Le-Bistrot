import type {SupabaseClient} from '@supabase/supabase-js';
import type {MenuItem} from './menu';

export type MenuDraft=Pick<MenuItem,'name'|'description'|'course'|'price'|'active'|'sort_order'>;
type Attempt={payload:MenuDraft;version:number|null};
export type MenuWrite={current:Attempt|null};
const fields: (keyof MenuDraft)[]=['name','description','course','price','active','sort_order'];
const matches=(row:MenuItem,payload:MenuDraft)=>fields.every(key=>row[key]===payload[key]);
export class MenuConflict extends Error {}
const conflict=()=>new MenuConflict('Este prato foi alterado por outra pessoa. As suas alterações continuam neste formulário. Copie-as antes de atualizar o menu.');

// Reconcile uncertain writes against the exact payload and version we sent.
// Never use an arbitrary newer row as permission to overwrite someone else's work.
export async function saveMenuItem(client:SupabaseClient,id:string,item:MenuItem|undefined,payload:MenuDraft,attempt:MenuWrite):Promise<MenuItem>{
  const read=async()=>{
    const result=await client.from('menu_items').select('*').eq('id',id).abortSignal(AbortSignal.timeout(15000));
    if(result.error)throw result.error;
    return result.data?.[0] as MenuItem|undefined;
  };
  const create=async(value:MenuDraft)=>{
    attempt.current={payload:value,version:null};
    const result=await client.from('menu_items').upsert({id,...value},{onConflict:'id',ignoreDuplicates:true}).select().abortSignal(AbortSignal.timeout(15000));
    if(result.error)throw result.error;
    const row=(result.data?.[0] as MenuItem|undefined)||await read();
    if(!row||row.version!==0||!matches(row,value))throw conflict();
    return row;
  };
  let base=item;
  const previous=attempt.current;
  if(previous){
    const row=await read();
    if(previous.version===null){
      if(!row)base=await create(previous.payload);
      else if(row.version===0&&matches(row,previous.payload))base=row;
      else throw conflict();
    }else if(row&&((row.version===previous.version+1&&matches(row,previous.payload))||row.version===previous.version))base=row;
    else throw conflict();
  }
  let saved:MenuItem;
  if(!base)saved=await create(payload);
  else if(matches(base,payload))saved=base;
  else{
    attempt.current={payload,version:base.version};
    const result=await client.from('menu_items').update({...payload,version:base.version+1}).eq('id',id).eq('version',base.version).select().abortSignal(AbortSignal.timeout(15000));
    if(result.error)throw result.error;
    if(!result.data?.length)throw conflict();
    saved=result.data[0] as MenuItem;
  }
  attempt.current=null;
  return saved;
}
