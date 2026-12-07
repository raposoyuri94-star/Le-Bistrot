import { useEffect, useRef, useState } from 'react';
import { trackEvent } from './analytics';
import { reservationMessage, reservationWhatsAppUrl, restaurantNow, validateReservation, type Reservation } from './reservation';

export default function ReservationForm() {
  const [request, setRequest] = useState<Reservation>({ name: '', phone: '', date: '', time: '', guests: 2, notes: '' });
  const [review, setReview] = useState(false);
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const [opened, setOpened] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const started = useRef(false);
  useEffect(() => { heading.current?.focus(); }, [review]);
  const update = <K extends keyof Reservation>(key: K, value: Reservation[K]) => {
    if (!started.current) { trackEvent('reservation_start'); started.current = true; }
    setRequest(previous => ({ ...previous, [key]: value }));
    setError('');
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(reservationMessage(request)); trackEvent('reservation_copy'); setCopyStatus('Pedido copiado. Pode colá-lo na conversa com o restaurante.'); }
    catch { setCopyStatus('Não foi possível copiar. Selecione e copie o texto do pedido abaixo.'); }
  };
  const openWhatsApp = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const message = validateReservation(request);
    if (message) { event.preventDefault(); setError(message); return; }
    setOpened(true);
    trackEvent('reservation_whatsapp_handoff');
  };
  return <>
    <h2 id="booking-title" ref={heading} tabIndex={-1}>{review ? 'Rever o pedido' : 'Reservar mesa'}</h2>
    <p className="booking-intro">{review ? 'Confira os detalhes antes de enviar ao restaurante.' : 'Escolha os detalhes da sua visita. O pedido será enviado por si através do WhatsApp.'}</p>
    {review ? <>
      <dl className="reservation-summary">
        <div><dt>Nome</dt><dd>{request.name.trim()}</dd></div>
        <div><dt>Telefone</dt><dd>{request.phone.trim()}</dd></div>
        <div><dt>Data</dt><dd>{new Intl.DateTimeFormat('pt-MZ', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${request.date}T12:00:00Z`))}</dd></div>
        <div><dt>Hora</dt><dd>{request.time} · Moçambique</dd></div>
        <div><dt>Pessoas</dt><dd>{request.guests}</dd></div>
        {request.notes.trim() && <div><dt>Observações</dt><dd>{request.notes.trim()}</dd></div>}
      </dl>
      <p className="booking-notice">A reserva só fica confirmada após resposta do restaurante. Os horários pedidos estão sujeitos a disponibilidade.</p>
      {error && <p className="booking-error" role="alert">{error}</p>}
      <div className="booking-actions"><a className="button olive" href={reservationWhatsAppUrl(request)} target="_blank" rel="noopener noreferrer" onClick={openWhatsApp}>Enviar pelo WhatsApp</a><button className="booking-secondary" onClick={() => { setReview(false); setOpened(false); setError(''); setCopyStatus(''); }}>Editar pedido</button></div>
      {opened && <p className="booking-notice" role="status">Envie a mensagem na conversa do WhatsApp e aguarde a confirmação. Se a aplicação não abriu, pode copiar o pedido abaixo.</p>}
      <details className="request-details"><summary>Copiar o pedido</summary><textarea aria-label="Texto do pedido para copiar" readOnly value={reservationMessage(request)} rows={10}/><button className="booking-secondary" onClick={copy}>Copiar texto</button><p role="status">{copyStatus}</p></details>
    </> : <form onSubmit={event => {
      event.preventDefault();
      const message = validateReservation(request);
      setError(message);
      if (!message) { trackEvent('reservation_review'); setReview(true); }
    }}>
      <label>Nome<input required autoComplete="name" maxLength={100} value={request.name} onChange={event => update('name', event.target.value)} placeholder="Nome completo"/></label>
      <label>Telefone / WhatsApp<input required type="tel" autoComplete="tel" maxLength={25} value={request.phone} onChange={event => update('phone', event.target.value)} placeholder="Número com indicativo do país"/></label>
      <div className="form-row"><label>Data<input required type="date" min={restaurantNow().date} value={request.date} onChange={event => update('date', event.target.value)}/></label><label>Hora pretendida<input required type="time" value={request.time} onChange={event => update('time', event.target.value)}/></label></div>
      <p className="field-help">Data e hora de Moçambique. A disponibilidade será confirmada pelo restaurante.</p>
      <label>Pessoas<select value={request.guests} onChange={event => update('guests', Number(event.target.value))}>{Array.from({ length: 20 }, (_, index) => index + 1).map(count => <option key={count} value={count}>{count} {count === 1 ? 'pessoa' : 'pessoas'}</option>)}</select></label>
      <label>Observações (opcional)<textarea maxLength={500} rows={3} value={request.notes} onChange={event => update('notes', event.target.value)} placeholder="Alergias, preferências ou ocasião especial"/></label>
      {error && <p className="booking-error" role="alert">{error}</p>}
      <button className="button olive" type="submit">Rever pedido</button>
      <p className="field-help">Os dados preenchidos só são partilhados com o WhatsApp quando abrir a conversa. Nenhuma mesa é reservada automaticamente.</p>
    </form>}
  </>;
}
