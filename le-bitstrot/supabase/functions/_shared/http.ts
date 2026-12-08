export function http(request: Request) {
  const origins = (Deno.env.get('SITE_ORIGINS') || Deno.env.get('SITE_ORIGIN') || '').split(',').map(value => value.trim());
  const origin = request.headers.get('Origin') || '';
  const allowed = origins.includes(origin) && !!origin;
  const headers = { 'Access-Control-Allow-Origin': allowed ? origin : 'null', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
  const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { headers, status });
  return { reply, rejected: !allowed ? reply({ error: 'Origin not allowed' }, 403) : request.method === 'OPTIONS' ? new Response(null, { headers }) : request.method !== 'POST' ? reply({ error: 'Method not allowed' }, 405) : null };
}

export class PayloadTooLarge extends Error {}

export async function readJson(request: Request, maxBytes: number) {
  if (Number(request.headers.get('Content-Length')) > maxBytes) throw new PayloadTooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Missing request body');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new PayloadTooLarge(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
