import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { http, readJson, PayloadTooLarge } from '../_shared/http.ts';

Deno.serve(async (request: Request) => {
  const { reply, rejected } = http(request);
  if (rejected) return rejected;
  const token = request.headers.get('Authorization')?.replace(/^Bearer /, '');
  if (!token) return reply({ error: 'Unauthorized' }, 401);
  try {
    const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
    const { data: { user }, error } = await client.auth.getUser(token);
    if (error || !user) return reply({ error: 'Unauthorized' }, 401);
    const { data: staff } = await client.from('staff_members').select('user_id').eq('user_id', user.id).maybeSingle();
    if (!staff) return reply({ error: 'Forbidden' }, 403);
    const { id, action } = await readJson(request, 2000);
    if (!/^[0-9a-f-]{36}$/i.test(id || '') || !['approved','declined','cancelled','notify'].includes(action)) return reply({ error: 'Pedido inválido.' }, 400);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const {error:recoveryError}=await admin.rpc('recover_reservation_notification',{p_id:id});
    if(recoveryError)return reply({error:'Não foi possível verificar a notificação. Tente novamente.'},503);
    if (action !== 'notify') {
      let change = client.from('reservations').update({ status: action }).eq('id', id).eq('status', action === 'cancelled' ? 'approved' : 'pending');
      if(action==='cancelled')change=change.gt('ends_at',new Date().toISOString());
      const { data, error } = await change.select('id');
      if (error || !data?.length) return reply({ error: 'O pedido mudou, expirou ou a mesa está indisponível. Atualize a lista.' }, 409);
    }
    if (action === 'declined' || action === 'cancelled') return reply({ ok: true });
    const { data: current, error: currentError } = await client.from('reservations').select('sms_consent,ends_at').eq('id', id).eq('status', 'approved').maybeSingle();
    if(currentError||!current||Date.parse(current.ends_at)<=Date.now())return reply({error:'Reserva concluída ou indisponível. Atualize a lista.'},409);
    if (!current.sms_consent) return reply({ ok: true, notification: 'no_consent' });
    const account = Deno.env.get('TWILIO_ACCOUNT_SID');
    const auth = Deno.env.get('TWILIO_AUTH_TOKEN');
    const service = Deno.env.get('TWILIO_MESSAGING_SERVICE_SID');
    if (!account || !/^AC[0-9a-f]{32}$/i.test(account) || !auth || !service || !/^MG[0-9a-f]{32}$/i.test(service)) {
      return reply({ ok: true, notification: 'not_configured' });
    }
    const { data: reservation, error: claimError } = await admin.rpc('claim_sms_notification', { p_id: id });
    if (claimError) return reply({ ok: true, notification: 'unavailable' });
    if (!reservation) return reply({ ok: true, notification: 'already_processed' });
    let status = 'unknown', messageId: string | null = null;
    try {
      const start = new Date(reservation.starts_at);
      const timeZone = 'Africa/Maputo';
      const date = start.toLocaleDateString('en-GB', { timeZone });
      const time = start.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
      const body = `Le Bistrot: reserva confirmada para ${date}, ${time}. Mesa ${reservation.table_id}. Pessoas: ${reservation.guests}.`;
      const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: 'Basic ' + btoa(account + ':' + auth) },
        body: new URLSearchParams({ To: reservation.phone, MessagingServiceSid: service, Body: body }),
      });
      const result = await response.json();
      if (response.ok && result.sid) {
        messageId = result.sid;
        status = ['failed', 'undelivered', 'canceled'].includes(result.status) ? 'failed' : 'accepted';
      }
      else status = !response.ok && response.status < 500 && response.status !== 408 ? 'failed' : 'unknown';
    } catch { /* An ambiguous timeout must not cause an automatic duplicate message. */ }
    const { error: saveError } = await admin.from('reservation_notifications').update({ status, provider_message_id: messageId, updated_at: new Date().toISOString() }).eq('reservation_id', id).eq('status', 'sending');
    return reply({ ok: true, notification: saveError ? 'unknown' : status });
  } catch (error) {
    if (error instanceof PayloadTooLarge) return reply({ error: 'Pedido demasiado grande.' }, 413);
    return reply({ error: 'Não foi possível processar. Atualize a lista antes de tentar novamente.' }, 500);
  }
});
