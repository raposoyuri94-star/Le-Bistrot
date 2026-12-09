import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import './booking.css';
import { reservationStatus, staysOnPanel, countsOnPanel } from './staff-reservation-window';
type Booking = { id: string; table_id: number; guest_name: string; phone: string; guests: number; notes: string; created_at: string; starts_at: string; ends_at: string; hold_until: string; status: string; whatsapp_consent: boolean; reservation_notifications: { status: string; updated_at: string } | null };
const labels: Record<string, string> = { pending: 'Pendente', approved: 'Confirmada', declined: 'Recusada', cancelled: 'Cancelada', expired: 'Expirada' };
const notifications: Record<string, string> = { queued: 'Na fila', sending: 'Em processamento — confirme antes de reenviar', accepted: 'Aceite pelo WhatsApp (entrega não verificada)', failed: 'Falha no envio — contacte o cliente', unknown: 'Resultado incerto — confirme antes de reenviar' };
export default function StaffReservations({ client, demo, onBusyChange }: { client: SupabaseClient | null; demo: boolean; onBusyChange:(busy:boolean)=>void }) {
  const [rows, setRows] = useState<Booking[]>([]);
  const [filter, setFilter] = useState('pending');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(!demo);
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(Date.now());
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(0);
  const [confirmation, setConfirmation] = useState<{id:string; action:string}|null>(null);
  useEffect(()=>{onBusyChange(!!busy);return()=>onBusyChange(false);},[busy,onBusyChange]);
  useEffect(() => {
    if (!client || demo) return;
    let active = true, pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const snapshot = new Date().toISOString();
        const since = new Date(Date.now() - 86400000).toISOString();
        const all: Booking[] = [];
        for(let offset=0;active;offset+=300){
          const {data,error}=await client.from('reservations').select('*,reservation_notifications(status,updated_at)').gte('starts_at',since).lte('created_at',snapshot).order('starts_at').order('id').range(offset,offset+299);
          if(!active)return;
          if(error)throw error;
          all.push(...data as Booking[]);
          if(data.length<300)break;
        }
        if (!active) return;
        setRows(all); setLoaded(true); setError(''); setTick(Date.now());
      } catch { if (active) { setLoaded(false); setError('Não foi possível consultar as reservas. Verifique a ligação e se a nova migração foi executada.'); } }
      finally { pending = false; if (active) setLoading(false); }
    };
    void refresh();
    const timer = window.setInterval(() => { setTick(Date.now()); void refresh(); }, 5000);
    const channel = client.channel('staff-reservations').on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => { void refresh(); }).on('postgres_changes', { event: '*', schema: 'public', table: 'reservation_notifications' }, () => { void refresh(); }).subscribe();
    return () => { active = false; clearInterval(timer); void client.removeChannel(channel); };
  }, [client, demo, refreshKey]);
  const decide = async (id: string, action: string) => {
    if (!client) return;
    setBusy(id); setNotice(''); setConfirmation(null);
    try {
      const { data, error } = await client.functions.invoke('staff-reservations', { body: { id, action },signal:AbortSignal.timeout(30000) });
      if (error) { let message = 'Não foi possível guardar. Atualize a lista antes de tentar novamente.'; try { message = (await error.context.json()).error || message; } catch { /* No response body. */ } throw new Error(message); }
      setNotice(data.notification === 'not_configured' ? 'Reserva confirmada no site. WhatsApp ainda não configurado; contacte o cliente diretamente.' : data.notification === 'no_consent' ? 'Reserva confirmada no site. O cliente não autorizou WhatsApp; contacte-o diretamente.' : data.notification === 'accepted' ? 'Reserva confirmada no site. Confirmação aceite pelo WhatsApp.' : action === 'approved' ? 'Reserva confirmada no site. Verifique o estado da notificação abaixo.' : action === 'notify' ? 'Verifique o estado da notificação abaixo.' : 'Decisão guardada.');
    } catch (error) { setNotice((error as Error).message); }
    finally { setBusy(null); setRefreshKey(value => value + 1); }
  };
  const status = (row: Booking) => reservationStatus(row, tick);
  const notificationStatus=(row:Booking)=>row.reservation_notifications?.status==='sending'&&Date.parse(row.reservation_notifications.updated_at)<=tick-120000?'unknown':row.reservation_notifications?.status||'queued';
  const visible = rows.filter(row => staysOnPanel(row, tick) && (filter === 'all' || (status(row) === filter && countsOnPanel(row, tick))));
  const lastPage = Math.max(0, Math.ceil(visible.length/300)-1);
  const currentPage = Math.min(page,lastPage);
  const pageRows = visible.slice(currentPage*300,(currentPage+1)*300);
  return (<section className="staff-reservations" aria-labelledby="reservations-title"><h2 id="reservations-title">Pedidos de reserva</h2>
    <p className="staff-help">Confirme ou recuse os novos pedidos. A confirmação por WhatsApp aparece em cada reserva.</p>
    {demo ? <p className="staff-notice">Os pedidos reais aparecem depois de ligar a base de dados e publicar as funções de reservas.</p> : <>
      <div className="staff-summary" aria-label="Resumo dos pedidos em acompanhamento">{(['pending','approved','declined','expired'] as const).map(value => <div key={value}><strong>{loaded ? rows.filter(row => status(row) === value && countsOnPanel(row, tick)).length : '—'}</strong><span>{value === 'pending' ? 'Pendentes' : value === 'approved' ? 'Confirmadas' : value === 'declined' ? 'Recusadas' : 'Expiradas'}</span></div>)}</div>
      <div className="staff-reservation-filter">{['pending','approved','all'].map(value => <button key={value} aria-pressed={filter === value} onClick={() => {setFilter(value);setPage(0);setConfirmation(null);}}>{value === 'all' ? 'Todos' : labels[value]}</button>)}<button onClick={() => setRefreshKey(value => value + 1)}>Atualizar</button></div>
      {loading && <p role="status">A carregar pedidos…</p>}{error && <p className="staff-error" role="alert">{error}</p>}{notice && <p role="status" className="staff-notice">{notice}</p>}
      {!loading && loaded && visible.length === 0 && <p className="staff-help">Nenhum pedido nesta lista.</p>}
      {visible.length>0&&<nav aria-label="Páginas de reservas"><button disabled={currentPage===0} onClick={()=>{setPage(currentPage-1);setConfirmation(null);}}>Anterior</button><span role="status"> Página {currentPage+1} de {lastPage+1} · {visible.length} pedidos </span><button disabled={currentPage===lastPage} onClick={()=>{setPage(currentPage+1);setConfirmation(null);}}>Seguinte</button></nav>}
      {pageRows.map(row => <article key={row.id} className="staff-reservation"><span className="staff-status">{labels[status(row)]}</span><h3>Mesa {row.table_id} · {row.guests} pessoas</h3>
        <p>{new Intl.DateTimeFormat('pt-MZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Maputo' }).format(new Date(row.starts_at))} · Moçambique</p>
        <p><strong>{row.guest_name}</strong> · <a href={`tel:${row.phone}`}>{row.phone}</a></p>{row.notes && <p>Observações: <span>{row.notes}</span></p>}
        {status(row) === 'pending' && <p>Decidir até {new Intl.DateTimeFormat('pt-MZ', { timeStyle: 'short', timeZone: 'Africa/Maputo' }).format(new Date(row.hold_until))}.</p>}
        {row.status === 'approved' && <p>WhatsApp: {!row.whatsapp_consent ? 'Sem autorização do cliente' : notifications[notificationStatus(row)]}</p>}
        <div className="staff-reservation-actions">
          {status(row) === 'pending' && <><button disabled={!!busy || !loaded} onClick={() => void decide(row.id, 'approved')}>{busy === row.id ? 'A guardar…' : 'Confirmar reserva'}</button><button disabled={!!busy || !loaded} onClick={() => setConfirmation({id:row.id,action:'declined'})}>Recusar</button></>}
          {row.status === 'approved' && Date.parse(row.ends_at)>tick && <button disabled={!!busy || !loaded} onClick={() => setConfirmation({id:row.id,action:'cancelled'})}>Cancelar reserva</button>}
          {row.status === 'approved' && Date.parse(row.ends_at)>tick && row.whatsapp_consent && ['queued','failed'].includes(row.reservation_notifications?.status||'') && <button disabled={!!busy || !loaded} onClick={() => void decide(row.id, 'notify')}>{row.reservation_notifications?.status==='failed'?'Tentar enviar novamente':'Enviar confirmação em fila'}</button>}
        </div>
        {confirmation?.id===row.id&&<div role="group" aria-label="Confirmar decisão"><p>{confirmation.action==='declined'?'Recusar este pedido?':'Cancelar esta reserva?'}</p><button disabled={!!busy||!loaded||(confirmation.action==='declined'?status(row)!=='pending':Date.parse(row.ends_at)<=tick)} onClick={()=>void decide(row.id,confirmation.action)}>Sim, confirmar</button><button disabled={!!busy} onClick={()=>setConfirmation(null)}>Manter reserva</button></div>}
        {row.status==='approved'&&Date.parse(row.ends_at)<=tick&&<p>Reserva concluída.</p>}
      </article>)}
      <details className="staff-guidance"><summary>Como funciona a lista de reservas?</summary><p>300 pedidos por página, desde ontem. Os totais incluem todas as páginas. Recusadas e expiradas saem do painel 24 horas após o envio do cliente. Confirmadas deixam de contar no fim da reserva e continuam em Todos durante este período de consulta. Os registos são conservados na base de dados. Recusas e cancelamentos não enviam mensagens automáticas; contacte o cliente. Mensagens com resultado incerto não são reenviadas automaticamente.</p></details>
    </>}
  </section>);
}
