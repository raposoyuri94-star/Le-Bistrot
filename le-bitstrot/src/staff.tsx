import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { type Session } from '@supabase/supabase-js';
import { supabase as db } from './supabase';
import './staff.css';
import './staff-dashboard.css';
import StaffAnalytics from './StaffAnalytics';
import StaffReservations from './StaffReservations';
import StaffMenu from './StaffMenu';
import { hasCurrentBooking, serviceDayEnd, tableAvailability, todaysBookings, type TableBooking } from './table-availability';

type Status = 'available' | 'reserved' | 'occupied' | 'unavailable';
type Table = { id: number; seats: number; status: Status; version: number };
const labels: Record<Status, string> = { available: 'Disponível', reserved: 'Reservada', occupied: 'Ocupada', unavailable: 'Indisponível' };
const seed = (): Table[] => [2, 2, 4, 4, 4, 6, 6].map((seats, i) => ({ id: i + 1, seats, status: 'available', version: 0 }));

function Staff() {
  const [session, setSession] = useState<Session | null>(null);
  const [ownerId,setOwnerId]=useState<string|null>(null);
  const [logoutError,setLogoutError]=useState('');
  const [authReady, setAuthReady] = useState(!db);
  const [demo, setDemo] = useState(false);
  const [tables, setTables] = useState<Table[]>([]);
  const [bookings, setBookings] = useState<TableBooking[]>([]);
  const [clock, setClock] = useState(Date.now());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saveError,setSaveError]=useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [updated, setUpdated] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [view, setView] = useState<'reservations' | 'tables' | 'analytics' | 'menu'>('reservations');
  const [menuDirty,setMenuDirty]=useState(false);
  const [menuBusy,setMenuBusy]=useState(false);
  const [reservationBusy,setReservationBusy]=useState(false);
  const writesPending=busy||menuBusy||reservationBusy;
  const [confirmLeave,setConfirmLeave]=useState(false);
  useEffect(()=>{
    if(!menuDirty&&!writesPending)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',warn);
    return()=>window.removeEventListener('beforeunload',warn);
  },[menuDirty,writesPending]);
  useEffect(() => {
    if (!db) return;
    let active = true;
    void db.auth.getSession().then(({ data, error }) => {
      if (active) { setSession(data.session);if(data.session)setOwnerId(data.session.user.id); setAuthReady(true); if (error) setError('Não foi possível verificar a sessão.'); }
    });
    const { data } = db.auth.onAuthStateChange((_event, next) => { setSession(next);if(next)setOwnerId(next.user.id); setAuthReady(true); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    const check = () => setOnline(navigator.onLine);
    window.addEventListener('online', check); window.addEventListener('offline', check);
    return () => { window.removeEventListener('online', check); window.removeEventListener('offline', check); };
  }, []);
  useEffect(() => {
    if (demo || !session || !db) return;
    const client = db;
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const now = Date.now();
        const [{ data, error }, reservations] = await Promise.all([
          client.from('restaurant_tables').select('*').order('id'),
          client.from('reservations').select('table_id,status,starts_at,ends_at,hold_until').in('status', ['approved','pending']).lt('starts_at', new Date(serviceDayEnd(now)).toISOString()).gt('ends_at', new Date(now).toISOString())
        ]);
        if (!active) return;
        if (error || reservations.error || !data?.length) { setLoaded(false); setError('Não foi possível verificar as mesas e reservas. Verifique a ligação e a autorização da conta.'); }
        else { setTables(previous=>(data as Table[]).map(row=>{const current=previous.find(item=>item.id===row.id);return current&&current.version>row.version?current:row;})); setBookings(reservations.data as TableBooking[]); setClock(now); setLoaded(true); setError(''); setUpdated(new Date().toLocaleTimeString('pt-MZ',{timeZone:'Africa/Maputo'})); }
      } catch { if (active) { setLoaded(false); setError('Não foi possível atualizar as mesas.'); } }
      finally { pending = false; }
    };
    void refresh();
    const channel = client.channel('staff-tables').on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_tables' }, () => { void refresh(); }).on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => { void refresh(); }).subscribe();
    const timer = window.setInterval(() => { void refresh(); }, 5000);
    return () => { active = false; clearInterval(timer); void client.removeChannel(channel); };
  }, [session, demo, view]);
  const change = async (table: Table, status: Status) => {
    setBusy(true);
    try {
      if (demo) setTables(previous => previous.map(row => row.id === table.id ? { ...row, status, version: row.version + 1 } : row));
      else if (db) {
        const { data, error } = await db.from('restaurant_tables').update({ status, version: table.version + 1 }).eq('id', table.id).eq('version', table.version).select().abortSignal(AbortSignal.timeout(15000));
        if (error || !data?.length) { setSaveError('Não foi possível guardar. Outra pessoa pode ter alterado esta mesa. Aguarde a atualização e tente novamente.'); return; }
        setTables(previous => previous.map(row => row.id === table.id && row.version<=(data[0] as Table).version ? data[0] as Table : row));
      }
      setSelected(null);setSaveError('');
    } catch { setSaveError('Falha de ligação. Confirme o estado da mesa antes de tentar novamente.'); }
    finally { setBusy(false); }
  };
  const leave = async () => {
    if(writesPending)return;
    setConfirmLeave(false);
    try{
      if (db && !demo) { const { error } = await db.auth.signOut(); if (error) throw error; }
    }catch{setLogoutError('Não foi possível terminar a sessão. Tente novamente.');return;}
    setOwnerId(null);setLogoutError('');
    setDemo(false); setTables([]); setLoaded(false); setSelected(null); setError(''); setSaveError(''); setView('reservations');
  };
  const active = demo || !!session;
  const booked = (id: number) => !demo && hasCurrentBooking(id, bookings, clock);
  const displayStatus = (row: Table) => tableAvailability(row.status, booked(row.id));
  const bookingTimes = (id: number) => demo ? '' : todaysBookings(id, bookings, clock).map(row => new Date(row.starts_at).toLocaleTimeString('pt-MZ', { timeZone: 'Africa/Maputo', hour: '2-digit', minute: '2-digit' })).join(', ');
  const table = tables.find(row => row.id === selected);
  return (<div className="staff-shell">
    <header className="staff-header"><a href={import.meta.env.BASE_URL}>Le Bistrot</a><span>Área da equipa</span>{active && <button disabled={writesPending} onClick={() => menuDirty?setConfirmLeave(true):void leave()}>{demo ? 'Sair da demonstração' : 'Terminar sessão'}</button>}</header>
    {active&&confirmLeave&&<div className="staff-notice" role="group" aria-label="Confirmar saída"><p>Existem alterações ao menu por guardar. Sair vai descartá-las.</p><button disabled={writesPending} onClick={()=>void leave()}>Sair e descartar</button><button onClick={()=>setConfirmLeave(false)}>Continuar a editar</button></div>}
    {logoutError&&<div role="alert" className="staff-error">{logoutError}<button onClick={()=>setLogoutError('')}>Fechar aviso de sessão</button></div>}
    {!active && <main className="staff-login"><p>Gestão da sala</p><h1>Bem-vindo à equipa.</h1><p>Consulte e atualize a disponibilidade das mesas.</p>
      {ownerId&&menuDirty&&<p role="status">A sessão terminou. Entre novamente com a mesma conta para continuar as alterações ao menu. Mantenha esta página aberta.</p>}
      {db ? <form onSubmit={async event => {
        if (!db) return;
        event.preventDefault(); setBusy(true); setError('');
        try { const { error } = await db.auth.signInWithPassword({ email, password }); if (error) setError('Não foi possível entrar. Verifique o email e a palavra-passe.'); else setPassword(''); }
        catch { setError('Não foi possível ligar ao serviço.'); } finally { setBusy(false); }
      }}><label>Email<input autoComplete="username" type="email" required value={email} onChange={event => setEmail(event.target.value)}/></label><label>Palavra-passe<input autoComplete="current-password" type="password" required value={password} onChange={event => setPassword(event.target.value)}/></label><button disabled={busy || !authReady}>{busy ? 'A entrar…' : 'Entrar'}</button><p>Acesso apenas para membros autorizados.</p></form>
      : <div className="staff-notice">O acesso privado ainda não está configurado. Pode experimentar as sete mesas com dados de demonstração.</div>}
      {error && <p role="alert" className="staff-error">{error}</p>}
      {!db && <button onClick={() => { setDemo(true); setTables(seed()); setLoaded(true); }}>Experimentar demonstração</button>}
    </main>}
    {(ownerId||demo)&&<main className="staff-board" hidden={!active} key={ownerId||'demo'}>
      {demo && <aside className="staff-notice">Demonstração · 7 mesas de teste. As alterações são temporárias e não são partilhadas com outros dispositivos.</aside>}
      <div className="staff-dashboard-intro"><h1>Gestão do restaurante</h1><p>Reservas, mesas e menu num só lugar.</p></div>
      <nav className="staff-dashboard-nav" aria-label="Gestão do restaurante">{([['reservations','Reservas'],['tables','Mesas'],['analytics','Estatísticas'],['menu','Menu']] as const).map(([value,label]) => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}</nav>
      <section hidden={view !== 'tables'} aria-label="Disponibilidade das mesas">
      <div className="staff-title"><h2>Mesas</h2><p role="status">{demo ? 'Modo de demonstração' : !online ? 'Sem ligação · dados podem estar desatualizados' : loaded ? `Última atualização: ${updated}` : 'A verificar disponibilidade…'}</p></div>
      {error && <p role="alert" className="staff-error">{error}</p>}
      <div className="staff-summary">{(Object.keys(labels) as Status[]).map(status => <div key={status}><strong>{loaded ? tables.filter(row => displayStatus(row) === status).length : '—'}</strong><span>{labels[status]}</span></div>)}</div>
      {saveError&&<div role="alert" className="staff-error">{saveError}<button onClick={()=>setSaveError('')}>Fechar aviso</button></div>}
      <p className="staff-help">Escolha uma mesa para alterar o estado. As reservas de hoje marcam a mesa como reservada automaticamente.</p>
      <div className="staff-grid">{tables.map(row => <button key={row.id} className={`staff-table ${displayStatus(row)}`} disabled={busy || (!demo && (!online || !loaded))} onClick={() => setSelected(row.id)} aria-label={`Mesa ${row.id}, ${row.seats} lugares, ${loaded ? labels[displayStatus(row)] : 'A verificar'}`}><span className="staff-status">{loaded ? labels[displayStatus(row)] : 'A verificar'}</span><strong>Mesa {row.id}</strong><span>{row.seats} lugares</span>{loaded&&bookingTimes(row.id)&&<span>Reserva às {bookingTimes(row.id)}</span>}<span className="staff-edit">Atualizar estado</span></button>)}</div>
      {table && <section className="staff-editor" aria-labelledby="table-title"><h2 id="table-title">Mesa {table.id}</h2><p>{table.seats} lugares · {loaded ? labels[displayStatus(table)] : 'A verificar'}</p>{booked(table.id)&&<p>Reserva hoje às {bookingTimes(table.id)}. Alterar o estado manual não cancela a reserva; use Reservas para a gerir.</p>}<p>Estado manual: {labels[table.status]}</p><div>{(Object.keys(labels) as Status[]).map(status => <button key={status} disabled={busy || status === table.status || (!demo && (!loaded || !online))} onClick={() => void change(table, status)}>{labels[status]}</button>)}<button disabled={busy} onClick={() => setSelected(null)}>Cancelar</button></div></section>}
      </section>
      <div hidden={view !== 'reservations'}><StaffReservations client={active?db:null} demo={demo} onBusyChange={setReservationBusy}/></div>
      <div hidden={view !== 'analytics'}><StaffAnalytics client={active&&view === 'analytics' ? db : null} demo={demo}/></div>
      <div hidden={view !== 'menu'}><StaffMenu client={db} demo={demo} sessionActive={active} onDirtyChange={setMenuDirty} onBusyChange={setMenuBusy}/></div>
    </main>}
  </div>);
}
createRoot(document.getElementById('root')!).render(<Staff/>);
