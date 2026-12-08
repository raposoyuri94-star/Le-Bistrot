import { useEffect, useRef, useState } from 'react';
import { trackEvent } from './analytics';
import { restaurantNow, validateReservation, type Reservation } from './reservation';
import { supabase } from './supabase';
import Turnstile from './Turnstile';
import './booking.css';
import './booking-mobile.css';

type AvailableTable = { id: number; seats: number; available: boolean };
type Receipt = { id: string; status: string; hold_until: string; table_id: number };
async function callBooking(body: object) {
  if (!supabase) throw new Error('As reservas online ainda não estão configuradas.');
  const { data, error } = await supabase.functions.invoke('booking', { body });
  if (error) {
    let message = 'Não foi possível contactar o serviço de reservas. Tente novamente.';
    try { message = (await error.context.json()).error || message; } catch { /* Network failure. */ }
    throw Object.assign(new Error(message), { status: error.context?.status });
  }
  return data;
}
export default function ReservationForm() {
  const [request, setRequest] = useState<Reservation>({ name: '', phone: '', date: '', time: '', guests: 2, notes: '' });
  const [tables, setTables] = useState<AvailableTable[]>([]);
  const [table, setTable] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const id = useRef(crypto.randomUUID());
  const heading = useRef<HTMLHeadingElement>(null);
  const started = useRef(false);
  const attemptedTable = useRef<number | null>(null);
  const tableChoices = Array.from({ length: 7 }, (_, index) => tables.find(row => row.id === index + 1) ?? { id: index + 1, seats: 0, available: false });
  const start = request.date && request.time ? `${request.date}T${request.time}:00+02:00` : '';
  useEffect(() => { heading.current?.focus(); }, [review, receipt]);
  useEffect(() => {
    setLoaded(false); setAvailabilityError(''); setUpdatedAt(''); setTable(null);
    if (!start || !Number.isFinite(new Date(start).getTime()) || new Date(start) <= new Date() || receipt) return;
    let active = true, pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const data = await callBooking({ action: 'availability', start, guests: request.guests });
        if (!active) return;
        setTables(data.tables); setLoaded(true); setAvailabilityError('');
        setUpdatedAt(new Intl.DateTimeFormat('pt-MZ', { timeStyle: 'short', timeZone: 'Africa/Maputo' }).format(new Date()));
        setTable(current => current === attemptedTable.current || data.tables.some((row: AvailableTable) => row.id === current && row.available) ? current : null);
      } catch (error) { if (active) { setLoaded(false); setAvailabilityError((error as Error).message); } }
      finally { pending = false; }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    void refresh(); const timer = window.setInterval(() => { void refresh(); }, 5000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', onVisible); document.removeEventListener('visibilitychange', onVisible); };
  }, [start, request.guests, receipt]);
  const update = <K extends keyof Reservation>(key: K, value: Reservation[K]) => {
    if (!started.current) { trackEvent('reservation_start'); started.current = true; }
    attemptedTable.current = null; id.current = crypto.randomUUID(); setRequest(previous => ({ ...previous, [key]: value })); setError('');
  };
  const submit = async () => {
    const validation = validateReservation(request);
    if (validation || !table || !loaded) { setError(validation || 'Escolha uma mesa disponível.'); return; }
    if (!/^\+[1-9]\d{6,14}$/.test(request.phone.replace(/[\s().-]/g, ''))) { setError('Inclua + e o indicativo do país no telefone.'); return; }
    setBusy(true); setError('');
    attemptedTable.current = table;
    try {
      const saved = await callBooking({ action: 'submit', id: id.current, table, start, name: request.name.trim(), phone: request.phone.replace(/[\s().-]/g, ''), guests: request.guests, notes: request.notes.trim(), consent, token });
      setReceipt({ ...saved, table_id: table });
      if (saved.status === 'pending') trackEvent('reservation_submitted');
    } catch (error) {
      if ((error as Error & { status?: number }).status === 409) { attemptedTable.current = null; setTable(null); }
      setError((error as Error).message); setToken(''); setAttempt(value => value + 1);
    }
    finally { setBusy(false); }
  };
  if (receipt) return <>
    <h2 id="booking-title" ref={heading} tabIndex={-1}>{receipt.status === 'pending' ? 'Pedido recebido' : receipt.status === 'approved' ? 'Reserva aprovada' : 'Estado do pedido'}</h2>
    <p className="booking-intro">{receipt.status === 'pending' ? 'O pedido aguarda aprovação da equipa. Ainda não é uma reserva confirmada.' : receipt.status === 'approved' ? 'A equipa aprovou a sua reserva.' : 'Este pedido já não está pendente. Contacte o restaurante antes de fazer um novo pedido.'}</p>
    <dl className="reservation-summary"><div><dt>Referência</dt><dd>{receipt.id}</dd></div><div><dt>Mesa</dt><dd>{receipt.table_id}</dd></div><div><dt>Visita</dt><dd>{request.date} · {request.time} · {request.guests} pessoas</dd></div></dl>
    {receipt.status === 'pending' && <p className="booking-notice">A equipa deve decidir até {new Intl.DateTimeFormat('pt-MZ', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Maputo' }).format(new Date(receipt.hold_until))}, hora de Moçambique. Depois desse prazo, o pedido expira.</p>}
    <p className="field-help">{consent ? 'Se a equipa aprovar, a confirmação será enviada para o seu WhatsApp quando o serviço de mensagens estiver ativo.' : 'Não autorizou mensagens WhatsApp. Aguarde contacto direto da equipa.'}</p>
  </>;
  return <>
    <h2 id="booking-title" ref={heading} tabIndex={-1}>{review ? 'Rever o pedido' : 'Escolher uma mesa'}</h2>
    <p className="booking-intro">{review ? 'Confira os detalhes. A reserva depende da aprovação da equipa.' : 'Escolha a data, a hora e a sua mesa, de 1 a 7. Envie o pedido aqui no site.'}</p>
    {review ? <>
      <dl className="reservation-summary"><div><dt>Mesa</dt><dd>{table ?? 'Selecione outra mesa'}</dd></div><div><dt>Nome</dt><dd>{request.name}</dd></div><div><dt>Telefone</dt><dd>{request.phone}</dd></div><div><dt>Visita</dt><dd>{request.date} · {request.time} · Moçambique</dd></div><div><dt>Pessoas</dt><dd>{request.guests}</dd></div>{request.notes && <div><dt>Observações</dt><dd>{request.notes}</dd></div>}</dl>
      <label className="booking-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={event => { setConsent(event.target.checked); id.current = crypto.randomUUID(); }}/><span>Quero receber a confirmação desta reserva pelo WhatsApp após aprovação.</span></label>
      <Turnstile key={attempt} onToken={setToken}/>
      {(error || availabilityError) && <p role="alert" className="booking-error">{error || availabilityError}</p>}
      <div className="booking-actions"><button className="button olive" disabled={busy || !token || !loaded || !table} onClick={() => void submit()}>{busy ? 'A enviar…' : 'Enviar pedido de reserva'}</button><button className="booking-secondary" disabled={busy} onClick={() => { setReview(false); setToken(''); setError(''); }}>Editar pedido</button></div>
    </> : <form onSubmit={event => { event.preventDefault(); const message = validateReservation(request); setError(message); if (!message && table && loaded) { trackEvent('reservation_review'); setReview(true); } }}>
      <div className="form-row"><label>Data<input required type="date" min={restaurantNow().date} value={request.date} onChange={event => update('date', event.target.value)}/></label><label>Hora<input required type="time" value={request.time} onChange={event => update('time', event.target.value)}/></label></div>
      <p className="field-help">Hora de Moçambique. O horário e a duração da visita são verificados ao escolher a mesa.</p>
      <label>Pessoas<select value={request.guests} onChange={event => update('guests', Number(event.target.value))}>{Array.from({ length: 20 }, (_, i) => i + 1).map(count => <option key={count} value={count}>{count}</option>)}</select></label>
      <fieldset className="booking-tables"><legend>Escolha a sua mesa (1–7)</legend>{loaded && <p className="field-help" role="status">Atualizado às {updatedAt} · Moçambique. Atualização automática.</p>}<p className="field-help">A disponibilidade acompanha o estado das mesas atualizado pela equipa. Selecione uma mesa disponível.</p><div>{tableChoices.map(row => <button key={row.id} type="button" disabled={!loaded || !row.available} aria-pressed={loaded && table === row.id} onClick={() => { setTable(row.id); id.current = crypto.randomUUID(); }}><strong>Mesa {row.id}</strong>{row.seats > 0 && <span>{row.seats} lugares</span>}<span>{!loaded ? 'Por verificar' : row.available ? table === row.id ? 'Selecionada' : 'Disponível' : 'Indisponível'}</span></button>)}</div>{loaded ? !tableChoices.some(row => row.available) && <p>Nenhuma mesa disponível para este horário e grupo. Experimente outra hora.</p> : <p role="status">{availabilityError || (start ? 'A consultar disponibilidade…' : 'Escolha uma data e hora para consultar as mesas.')}</p>}</fieldset>
      <label>Nome<input required autoComplete="name" maxLength={100} value={request.name} onChange={event => update('name', event.target.value)}/></label>
      <label>Telefone / WhatsApp<input required type="tel" autoComplete="tel" maxLength={25} placeholder="+258…" value={request.phone} onChange={event => update('phone', event.target.value)}/></label>
      <label>Observações (opcional)<textarea maxLength={500} rows={3} value={request.notes} onChange={event => update('notes', event.target.value)}/></label>
      {error && <p className="booking-error" role="alert">{error}</p>}
      <button className="button olive" disabled={!loaded || !table} type="submit">Rever pedido</button>
      <p className="field-help">Os dados serão guardados para a equipa gerir o pedido. <a href={`${import.meta.env.BASE_URL}privacidade.html`}>Privacidade</a></p>
    </form>}
  </>;
}
