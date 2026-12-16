import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { http, readJson, PayloadTooLarge } from '../_shared/http.ts';

Deno.serve(async (request: Request) => {
  const { reply, rejected } = http(request);
  if (rejected) return rejected;
  try {
    const body = await readJson(request, 8000);
    const start = new Date(body.start);
    if (typeof body.start !== 'string' || !Number.isFinite(start.getTime()) || start <= new Date()
      || start.getTime() > Date.now() + 90 * 86400000 || !Number.isInteger(body.guests) || body.guests < 1 || body.guests > 20) return reply({ error: 'Escolha uma data futura e um número de pessoas válido.' }, 400);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    if (body.action === 'availability') {
      const { data, error } = await admin.rpc('booking_availability', { p_start: start.toISOString(), p_guests: body.guests });
      if (error) return reply({ error: 'A disponibilidade ainda não está configurada.' }, 503);
      return reply({ tables: data });
    }
    if (body.action !== 'submit') return reply({ error: 'Pedido inválido.' }, 400);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.id || '')
      || !Number.isInteger(body.table) || typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.length > 100
      || typeof body.phone !== 'string' || !/^\+[1-9]\d{6,14}$/.test(body.phone)
      || typeof body.notes !== 'string' || body.notes.length > 500 || typeof body.smsConsent !== 'boolean') return reply({ error: 'Verifique os dados. Inclua + e o indicativo do país no telefone.' }, 400);
    const secret = Deno.env.get('TURNSTILE_SECRET_KEY')?.trim();
    if (!secret) return reply({ error: 'A verificação de segurança ainda não está configurada.' }, 503);
    if (typeof body.token !== 'string' || body.token.length > 2048 || !body.token) return reply({ error: 'Conclua a verificação de segurança.' }, 400);
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret, response: body.token, idempotency_key: body.id }), signal: AbortSignal.timeout(10000),
    });
    const challenge = await verification.json().catch(() => null);
    if (!verification.ok || !challenge?.success) {
      const knownCodes = ['missing-input-secret','invalid-input-secret','missing-input-response','invalid-input-response','bad-request','timeout-or-duplicate','internal-error'];
      const codes = Array.isArray(challenge?.['error-codes']) ? challenge['error-codes'].filter((code: unknown) => typeof code === 'string' && knownCodes.includes(code)) : [];
      console.warn('turnstile_verification_failed', JSON.stringify({ http_status: verification.status, codes }));
      if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) return reply({ error: 'O serviço de reservas está temporariamente indisponível. Contacte o restaurante.' }, 503);
      if (codes.includes('invalid-input-response') || codes.includes('timeout-or-duplicate') || codes.includes('missing-input-response')) return reply({ error: 'A verificação expirou. Conclua a nova verificação e envie novamente.' }, 400);
      return reply({ error: 'Não foi possível verificar o pedido. Tente novamente dentro de instantes.' }, 503);
    }
    if (!challenge.success || challenge.action !== 'booking' || challenge.hostname !== new URL(request.headers.get('Origin')!).hostname) return reply({ error: 'A verificação expirou. Tente novamente.' }, 400);
    const { data, error } = await admin.rpc('submit_sms_reservation', { p_id: body.id, p_table: body.table, p_name: body.name, p_phone: body.phone, p_guests: body.guests, p_notes: body.notes, p_start: start.toISOString(), p_sms_consent: body.smsConsent });
    if (error) return reply({ error: error.code === '23P01' ? 'Esta mesa deixou de estar disponível. Escolha outra mesa.' : 'Não foi possível guardar. Verifique os dados e tente novamente.' }, error.code === '23P01' ? 409 : 400);
    return reply(data);
  } catch (error) {
    if (error instanceof PayloadTooLarge) return reply({ error: 'Pedido demasiado grande.' }, 413);
    return reply({ error: 'Não foi possível processar o pedido. Tente novamente.' }, 400);
  }
});
