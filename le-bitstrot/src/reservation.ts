export const reservationPhone = '13855605576';
export const restaurantTimeZone = 'Africa/Maputo';

export type Reservation = {
  name: string;
  phone: string;
  date: string;
  time: string;
  guests: number;
  notes: string;
};

export function restaurantNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: restaurantTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: string) => parts.find(part => part.type === type)?.value;
  return { date: `${value('year')}-${value('month')}-${value('day')}`, time: `${value('hour')}:${value('minute')}` };
}

export function validateReservation(request: Reservation, now = new Date()) {
  if (request.name.trim().length < 2) return 'Indique o seu nome.';
  if (!/^\+?[\d\s().-]+$/.test(request.phone) || request.phone.replace(/\D/g, '').length < 7 || request.phone.replace(/\D/g, '').length > 15) return 'Indique um número de telefone válido, com indicativo do país.';
  const parsed = new Date(`${request.date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(request.date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== request.date) return 'Escolha uma data válida.';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(request.time)) return 'Escolha uma hora válida.';
  const current = restaurantNow(now);
  if (`${request.date}T${request.time}` <= `${current.date}T${current.time}`) return 'Escolha uma data e hora futuras, no horário de Moçambique.';
  if (!Number.isInteger(request.guests) || request.guests < 1 || request.guests > 20) return 'Escolha entre 1 e 20 pessoas. Para grupos maiores, contacte-nos pelo WhatsApp.';
  return '';
}

export function reservationMessage(request: Reservation) {
  const date = new Intl.DateTimeFormat('pt-MZ', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${request.date}T12:00:00Z`));
  return [
    'Olá, Le Bistrot! Gostaria de pedir uma reserva.', '',
    `Nome: ${request.name.trim()}`, `Telefone: ${request.phone.trim()}`,
    `Data: ${date}`, `Hora: ${request.time} (Moçambique)`, `Pessoas: ${request.guests}`,
    ...(request.notes.trim() ? [`Observações: ${request.notes.trim()}`] : []), '',
    'Podem confirmar a disponibilidade? Aguardo a vossa confirmação.',
  ].join('\n');
}

export function reservationWhatsAppUrl(request: Reservation) {
  return `https://wa.me/${reservationPhone}?text=${encodeURIComponent(reservationMessage(request))}`;
}
