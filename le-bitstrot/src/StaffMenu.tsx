import {useCallback,useEffect,useRef,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {courses,type MenuItem} from './menu';
import './staff-menu.css';
type Draft=Pick<MenuItem,'name'|'description'|'course'|'price'|'active'|'sort_order'>;
const blank:Draft={name:'',description:'',course:'Entradas',price:0,active:true,sort_order:0};
function MenuEditor({item,client,onSave,onCancel,onRemove,onDirty,onBusy}:{item?:MenuItem;client:SupabaseClient;onSave:(item:MenuItem)=>void;onCancel?:()=>void;onRemove?:(id:string)=>void;onDirty:(id:string,dirty:boolean)=>void;onBusy:(id:string,busy:boolean)=>void}){
  const [draft,setDraft]=useState<Draft>(item||blank),[price,setPrice]=useState(String(item?.price||0));
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [confirmRemoval,setConfirmRemoval]=useState(false);
  const [creationId]=useState(()=>crypto.randomUUID());
  const creationAttempt=useRef<Draft|null>(null);
  useEffect(()=>{onBusy(item?.id||'new',busy);return()=>onBusy(item?.id||'new',false);},[busy,item?.id,onBusy]);
  const original=item||blank;
  const dirty=(Object.keys(blank) as (keyof Draft)[]).some(key=>draft[key]!==original[key])||price!==String(original.price);
  useEffect(()=>{onDirty(item?.id||'new',dirty);return()=>onDirty(item?.id||'new',false);},[dirty,item?.id,onDirty]);
  const remove=async()=>{
    if(!item||!onRemove||busy)return;
    setBusy(true);setMessage('');
    try{
      const result=await client.from('menu_items').delete().eq('id',item.id).eq('version',item.version).select('id');
      if(result.error||!result.data?.length)throw new Error();
      onRemove(item.id);
    }catch{setMessage('Não foi possível remover. Verifique a ligação e atualize o menu se outra pessoa editou este prato.');}
    finally{setBusy(false);}
  };
  const update=<K extends keyof Draft>(key:K,value:Draft[K])=>{setDraft(previous=>({...previous,[key]:value}));setMessage('');};
  return (<form className="content-menu-item" aria-label={item?`Editar ${item.name}`:'Adicionar prato'} onSubmit={async event=>{
    event.preventDefault();if(busy)return;const amount=Number(price);
    if(!price.trim()||!Number.isFinite(amount)||amount<0||amount>1000000||Math.abs(amount*100-Math.round(amount*100))>0.00001){setMessage('Indique um preço válido com até duas casas decimais.');return;}
    setBusy(true);setMessage('');
    const payload={name:draft.name.trim(),description:draft.description.trim(),course:draft.course,price:amount,active:draft.active,sort_order:draft.sort_order};
    if(!item&&!creationAttempt.current)creationAttempt.current=payload;
    try{
      let result=item
        ?await client.from('menu_items').update({...payload,version:item.version+1}).eq('id',item.id).eq('version',item.version).select()
        :await client.from('menu_items').upsert({id:creationId,...payload},{onConflict:'id',ignoreDuplicates:true}).select();
      if(!item&&!result.error&&!result.data?.length){
        result=await client.from('menu_items').select('*').eq('id',creationId);
        const recovered=result.data?.[0] as MenuItem|undefined;
        if(!result.error&&recovered&&(recovered.version!==0||(Object.keys(payload) as (keyof Draft)[]).some(key=>creationAttempt.current?.[key]!==recovered[key]))){
          setMessage('Este prato foi alterado por outra pessoa. As suas alterações continuam neste formulário. Copie-as antes de atualizar o menu.');return;
        }
        if(!result.error&&recovered&&(Object.keys(payload) as (keyof typeof payload)[]).some(key=>payload[key]!==recovered[key])){
          result=await client.from('menu_items').update({...payload,version:recovered.version+1}).eq('id',creationId).eq('version',recovered.version).select();
        }
      }
      if(result.error||!result.data?.length)throw new Error();
      const saved=result.data[0] as MenuItem;setDraft(saved);setPrice(String(saved.price));onSave(saved);setMessage('Prato guardado. O menu será atualizado no website.');
    }catch{setMessage('Não foi possível guardar. Verifique a ligação e atualize o menu se outra pessoa editou este prato.');}finally{setBusy(false);}
  }}><h3>{item?item.name:'Novo prato'}</h3><fieldset disabled={busy}>
    <label>Nome do prato<input required minLength={2} maxLength={100} value={draft.name} onChange={event=>update('name',event.target.value)}/></label>
    <div className="content-menu-row"><label>Categoria<select value={draft.course} onChange={event=>update('course',event.target.value as Draft['course'])}>{courses.map(course=><option key={course}>{course}</option>)}</select></label><label>Preço (MZN)<input type="number" min="0" max="1000000" step="0.01" inputMode="decimal" required value={price} onChange={event=>{setPrice(event.target.value);setMessage('');}}/></label></div>
    <label>Descrição<textarea maxLength={500} rows={3} value={draft.description} onChange={event=>update('description',event.target.value)}/></label>
    <label className="content-menu-visible"><input type="checkbox" checked={draft.active} onChange={event=>update('active',event.target.checked)}/>Visível no menu do website</label>
    <div className="content-menu-actions"><button type="submit" disabled={confirmRemoval||!!item&&!dirty}>{busy?'A guardar…':item?'Guardar alterações':'Adicionar prato'}</button>{onCancel&&<button type="button" onClick={onCancel}>Cancelar</button>}{item&&onRemove&&!confirmRemoval&&<button type="button" className="content-menu-remove" onClick={()=>{setConfirmRemoval(true);setMessage('');}}>Remover prato</button>}</div>
    {confirmRemoval&&<div className="content-menu-confirm" role="group" aria-label="Confirmar remoção"><p>Remover definitivamente “<span>{item?.name}</span>”? Para ocultar temporariamente, desmarque a opção de visibilidade.</p><div className="content-menu-actions"><button type="button" className="content-menu-remove" onClick={()=>void remove()}>{busy?'A remover…':'Sim, remover'}</button><button type="button" onClick={()=>setConfirmRemoval(false)}>Cancelar</button></div></div>}
  </fieldset><p role="status">{message}</p></form>);
}
export default function StaffMenu({client,demo,sessionActive,onDirtyChange,onBusyChange}:{client:SupabaseClient|null;demo:boolean;sessionActive:boolean;onDirtyChange:(dirty:boolean)=>void;onBusyChange:(busy:boolean)=>void}){
  const [items,setItems]=useState<MenuItem[]>([]),[adding,setAdding]=useState(false);
  const [notice,setNotice]=useState('');
  const [loading,setLoading]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0);
  const [dirtyItems,setDirtyItems]=useState<Record<string,boolean>>({});
  const [confirmRefresh,setConfirmRefresh]=useState(false);
  const [busyItems,setBusyItems]=useState<Record<string,boolean>>({});
  const busy=Object.values(busyItems).some(Boolean);
  const loadedRevision=useRef(-1);
  const trackBusy=useCallback((id:string,value:boolean)=>setBusyItems(previous=>previous[id]===value?previous:{...previous,[id]:value}),[]);
  useEffect(()=>{onBusyChange(busy);return()=>onBusyChange(false);},[busy,onBusyChange]);
  const dirty=Object.values(dirtyItems).some(Boolean);
  const trackDirty=useCallback((id:string,value:boolean)=>setDirtyItems(previous=>previous[id]===value?previous:{...previous,[id]:value}),[]);
  useEffect(()=>{onDirtyChange(dirty);return()=>onDirtyChange(false);},[dirty,onDirtyChange]);
  const refresh=()=>{if(busy)return;setConfirmRefresh(false);setAdding(false);setRevision(value=>value+1);};
  useEffect(()=>{
    if(!client||demo||!sessionActive||loadedRevision.current===revision)return;let active=true;setLoading(true);setError('');
    void client.from('menu_items').select('*').order('course').order('sort_order').order('name').then(({data,error})=>{
      if(!active)return;if(error){setError('Não foi possível carregar o menu. Verifique a ligação e a configuração da base de dados.');}else {setItems(data as MenuItem[]);loadedRevision.current=revision;}
      setLoading(false);
    });return()=>{active=false;};
  },[client,demo,sessionActive,revision]);
  return (<section className="staff-content" aria-labelledby="content-title"><div className="staff-title"><div><h2 id="content-title">Menu e preços</h2><p>Adicione pratos, altere os detalhes e atualize os preços em meticais.</p></div><button disabled={!client||!sessionActive||loading||busy} onClick={()=>dirty?setConfirmRefresh(true):refresh()}>Atualizar menu</button></div>
    {busy&&<p role="status">A guardar o menu. Aguarde antes de atualizar ou sair.</p>}
    {dirty&&<p role="status">Existem alterações por guardar.</p>}
    {confirmRefresh&&<div className="staff-notice" role="group" aria-label="Descartar alterações"><p>Atualizar o menu vai descartar as alterações por guardar.</p><button disabled={busy} onClick={refresh}>Descartar e atualizar</button><button onClick={()=>setConfirmRefresh(false)}>Continuar a editar</button></div>}
    {demo?<p className="staff-notice">A edição do menu requer uma conta autorizada e a base de dados ligada.</p>:<>
      {loading&&<p role="status">A carregar menu…</p>}{error&&<p role="alert" className="staff-error">{error}</p>}
      {!loading&&!error&&client&&<><p className="staff-help">Guarde cada prato para publicar no site. Para o ocultar, desmarque a visibilidade.</p><button disabled={adding} onClick={()=>setAdding(true)}>Novo prato</button>
        {adding&&<MenuEditor client={client} onBusy={trackBusy} onDirty={trackDirty} onCancel={()=>setAdding(false)} onSave={saved=>{setItems(previous=>[...previous,saved]);setAdding(false);}}/>}
        <p role="status">{notice}</p>
        {!items.length&&<p>Ainda não existem pratos. Use “Novo prato” para adicionar.</p>}
        <div className="content-menu-grid">{items.map(item=><MenuEditor key={`${item.id}-${revision}`} item={item} client={client} onBusy={trackBusy} onDirty={trackDirty} onRemove={id=>{setItems(previous=>previous.filter(row=>row.id!==id));setNotice('Prato removido do menu.');}} onSave={saved=>{setNotice('');setItems(previous=>previous.map(row=>row.id===saved.id?saved:row));}}/>)}</div>
      </>}
    </>}
  </section>);
}
