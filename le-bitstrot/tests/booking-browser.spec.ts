import { test, expect } from '@playwright/test';

test('table save errors survive successful background refreshes until dismissed or corrected',async({page})=>{
  const now=Date.now(),uid='073295d2-5122-44a0-9e18-2bc07a8d0520';
  const access=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:uid,exp:Math.floor(now/1000)+3600,role:'authenticated'})).toString('base64url'),'test'].join('.');
  const table={id:1,seats:2,status:'available',version:0};let reject=true;
  await page.clock.install({time:now});
  await page.route('**/auth/v1/**',route=>route.fulfill({json:{access_token:access,refresh_token:'test',token_type:'bearer',expires_in:3600,user:{id:uid,email:'staff@example.com',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date(now).toISOString()}}}));
  await page.route('**/rest/v1/reservations*',route=>route.fulfill({json:[]}));
  await page.route('**/rest/v1/menu_items*',route=>route.fulfill({json:[]}));
  await page.route('**/rest/v1/restaurant_tables*',route=>{
    if(route.request().method()==='PATCH'){
      if(reject)return route.fulfill({status:409,json:{message:'Conflict'}});
      Object.assign(table,route.request().postDataJSON());
    }
    return route.fulfill({json:[table]});
  });
  await page.goto('staff.html');await page.getByLabel('Email',{exact:true}).fill('staff@example.com');await page.getByLabel('Palavra-passe').fill('test-password-only');await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await page.getByRole('button',{name:'Mesas',exact:true}).click();
  await page.locator('.staff-table').click();
  const save=page.locator('.staff-editor').getByRole('button',{name:'Reservada',exact:true});
  const error=page.getByRole('alert').filter({hasText:'Não foi possível guardar'});
  await save.click();await expect(error).toBeVisible();
  await page.clock.fastForward(10000);await expect(error).toBeVisible();
  await page.getByRole('button',{name:'Fechar aviso',exact:true}).click();await expect(error).toHaveCount(0);
  await save.click();await expect(error).toBeVisible();reject=false;
  await save.click();await expect(error).toHaveCount(0);
  await expect(page.locator('.staff-table')).toHaveClass(/reserved/);
});

test('all reservation pages are reachable; refusal/cancellation require confirmation and completed bookings are read-only',async({page})=>{
  const now=Date.now(),uid='073295d2-5122-44a0-9e18-2bc07a8d0520';
  const access=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:uid,exp:Math.floor(now/1000)+3600,role:'authenticated'})).toString('base64url'),'test'].join('.');
  const iso=(delta:number)=>new Date(now+delta).toISOString();
  const base={table_id:3,guests:2,phone:'+258841234567',notes:'',created_at:iso(-60000),starts_at:iso(86400000),ends_at:iso(91800000),hold_until:iso(1800000),whatsapp_consent:true,reservation_notifications:null as {status:string}|null};
  const rows=[...Array.from({length:300},(_,i)=>({...base,id:`old-${i}`,guest_name:'Archived',status:'declined',created_at:iso(-172800000)})),
    ...Array.from({length:302},(_,i)=>({...base,id:`pending-${i}`,guest_name:`Pending ${i}`,status:'pending'})),
    {...base,id:'failed',guest_name:'Failed notification',status:'approved',reservation_notifications:{status:'failed'}},
    {...base,id:'finished',guest_name:'Completed guest',status:'approved',starts_at:iso(-7200000),ends_at:iso(-1800000)},
    {...base,id:'uncertain',guest_name:'Unknown notification',status:'approved',reservation_notifications:{status:'sending',updated_at:iso(-180000)}}];
  const writes:{id:string;action:string}[]=[];
  await page.route('**/auth/v1/**',route=>route.fulfill({json:{access_token:access,refresh_token:'test',token_type:'bearer',expires_in:3600,user:{id:uid,email:'staff@example.com',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:iso(0)}}}));
  await page.route('**/rest/v1/restaurant_tables*',route=>route.fulfill({json:[]}));
  await page.route('**/rest/v1/menu_items*',route=>route.fulfill({json:[]}));
  await page.route('**/rest/v1/reservations*',route=>{
    const url=new URL(route.request().url());
    const offset=Number(url.searchParams.get('offset')||0),limit=Number(url.searchParams.get('limit')||rows.length);
    return route.fulfill({json:rows.slice(offset,offset+limit)});
  });
  await page.route('**/functions/v1/staff-reservations',route=>{
    const body=route.request().postDataJSON();writes.push(body);
    const row=rows.find(row=>row.id===body.id)!;
    if(body.action==='notify')row.reservation_notifications={status:'accepted'};else row.status=body.action;
    return route.fulfill({json:{ok:true,notification:body.action==='notify'?'accepted':undefined}});
  });
  await page.goto('staff.html');await page.getByLabel('Email',{exact:true}).fill('staff@example.com');await page.getByLabel('Palavra-passe').fill('test-password-only');await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await expect(page.getByLabel('Resumo dos pedidos em acompanhamento').locator('div').filter({hasText:'Pendentes'}).locator('strong')).toHaveText('302');
  await expect(page.locator('.staff-reservation')).toHaveCount(300);
  await page.getByRole('button',{name:'Seguinte',exact:true}).click();await expect(page.locator('.staff-reservation')).toHaveCount(2);
  await expect(page.getByText('Pending 301',{exact:true})).toBeVisible();
  const pending=page.locator('.staff-reservation').filter({hasText:'Pending 301'});
  await pending.getByRole('button',{name:'Recusar',exact:true}).click();expect(writes).toHaveLength(0);
  await pending.getByRole('button',{name:'Manter reserva',exact:true}).click();expect(writes).toHaveLength(0);
  await pending.getByRole('button',{name:'Recusar',exact:true}).click();await pending.getByRole('button',{name:'Sim, confirmar',exact:true}).click();
  await expect.poll(()=>writes.length).toBe(1);
  await page.getByRole('button',{name:'Confirmada',exact:true}).click();
  const failed=page.locator('.staff-reservation').filter({hasText:'Failed notification'});
  await failed.getByRole('button',{name:'Tentar enviar novamente',exact:true}).click();await expect.poll(()=>writes.length).toBe(2);
  await expect(failed.getByRole('button',{name:'Tentar enviar novamente',exact:true})).toHaveCount(0);
  await expect(page.locator('.staff-reservation').filter({hasText:'Unknown notification'}).getByRole('button',{name:'Tentar enviar novamente',exact:true})).toHaveCount(0);
  await expect(page.locator('.staff-reservation').filter({hasText:'Unknown notification'})).toContainText('Resultado incerto');
  await failed.getByRole('button',{name:'Cancelar reserva',exact:true}).click();expect(writes).toHaveLength(2);
  await failed.getByRole('button',{name:'Manter reserva',exact:true}).click();expect(writes).toHaveLength(2);
  await failed.getByRole('button',{name:'Cancelar reserva',exact:true}).click();await failed.getByRole('button',{name:'Sim, confirmar',exact:true}).click();await expect.poll(()=>writes.length).toBe(3);
  await page.getByRole('button',{name:'Todos',exact:true}).click();await page.getByRole('button',{name:'Seguinte',exact:true}).click();
  const completed=page.locator('.staff-reservation').filter({hasText:'Completed guest'});
  await expect(completed.getByText('Reserva concluída.',{exact:true})).toBeVisible();
  await expect(completed.getByRole('button',{name:'Cancelar reserva',exact:true})).toHaveCount(0);
});

test('staff counters reset at submission age and scheduled end without deleting history', async ({page}) => {
  const now = Date.now(), uid = '073295d2-5122-44a0-9e18-2bc07a8d0520';
  const access = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({sub:uid, exp:Math.floor(now/1000)+3600, role:'authenticated'})).toString('base64url'),'test'].join('.');
  const iso = (offset:number) => new Date(now+offset).toISOString();
  const base = {table_id:3,guest_name:'Timing test',phone:'+258841234567',guests:2,notes:'',created_at:iso(-86400000+1000),starts_at:iso(86400000),ends_at:iso(91800000),hold_until:iso(-1000),whatsapp_consent:false,reservation_notifications:null};
  const rows = [
    {...base,id:'declined',status:'declined'},
    {...base,id:'expired',status:'pending'},
    {...base,id:'confirmed',status:'approved',starts_at:iso(-5399000),ends_at:iso(1000)}
  ];
  await page.clock.install({time:now});
  await page.clock.pauseAt(now);
  await page.route('**/auth/v1/**',route=>route.fulfill({json:{access_token:access,refresh_token:'test',token_type:'bearer',expires_in:3600,user:{id:uid,email:'staff@example.com',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:iso(0)}}}));
  await page.route('**/rest/v1/restaurant_tables*',route=>route.fulfill({json:[2,2,4,4,4,6,6].map((seats,i)=>({id:i+1,seats,status:i===3?'occupied':'available',version:0}))}));
  await page.route('**/rest/v1/reservations*',route=>route.fulfill({json:rows}));
  await page.goto('staff.html');
  await page.getByLabel('Email',{exact:true}).fill('staff@example.com');
  await page.getByLabel('Palavra-passe').fill('test-password-only');
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
  const summary = page.getByLabel('Resumo dos pedidos em acompanhamento');
  for (const label of ['Confirmadas','Recusadas','Expiradas']) await expect(summary.locator('div').filter({hasText:label}).locator('strong')).toHaveText('1');
  await page.getByRole('button',{name:'Mesas',exact:true}).click();
  await expect(page.locator('.staff-table').filter({hasText:'Mesa 3'})).toHaveClass(/reserved/);
  await expect(page.locator('.staff-table').filter({hasText:'Mesa 4'})).toHaveClass(/occupied/);
  await page.clock.fastForward(5000);
  await expect(page.locator('.staff-table').filter({hasText:'Mesa 3'})).toHaveClass(/available/);
  await expect(page.locator('.staff-table').filter({hasText:'Mesa 4'})).toHaveClass(/occupied/);
  await page.getByRole('button',{name:'Reservas',exact:true}).click();
  for (const label of ['Confirmadas','Recusadas','Expiradas']) await expect(summary.locator('div').filter({hasText:label}).locator('strong')).toHaveText('0');
  await page.getByRole('button',{name:'Todos',exact:true}).click();
  await expect(page.locator('.staff-reservation')).toHaveCount(1);
  expect(rows).toHaveLength(3);
});

test('customer choices refresh when the manager changes table availability', async ({ page }) => {
  let tableStatus = 'available';
  await page.route('**/functions/v1/booking', route => route.fulfill({ json: { tables: [2,2,4,4,4,6,6].map((seats,i) => ({ id:i+1, seats, available:i !== 3 || tableStatus === 'available' })) } }));
  await page.goto('./');
  await page.getByRole('button', { name:'Reservar mesa', exact:true }).first().click();
  const dialog = page.getByRole('dialog');
  await page.clock.install();
  await dialog.getByLabel('Data', { exact:true }).fill(new Date(Date.now()+3*86400000).toISOString().slice(0,10));
  await dialog.getByLabel('Hora', { exact:true }).fill('19:00');
  const choice = dialog.getByRole('button', { name:/Mesa 4/ });
  await expect(choice).toBeEnabled(); await choice.click();
  await expect(choice).toHaveAttribute('aria-pressed','true');
  tableStatus = 'occupied';
  await page.clock.fastForward(5000);
  await expect(choice).toBeDisabled();
  await expect(choice).toHaveAttribute('aria-pressed','false');
  await expect(dialog.getByRole('button', { name:'Rever pedido' })).toBeDisabled();
  tableStatus = 'available';
  await page.clock.fastForward(5000);
  await expect(choice).toBeEnabled();
  await choice.click();
  await expect(choice).toHaveAttribute('aria-pressed','true');
});

for (const width of [320,390]) {
test(`customer books from the mobile reservation form (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  let payload: Record<string, unknown> | null = null;
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', route => route.fulfill({ contentType: 'application/javascript', body: 'window.turnstile={render:(el,options)=>{el.innerHTML=`<div style="width:${options.size==="compact"?150:300}px;height:65px;background:#e4eddf">Security verification</div>`;el.dataset.widgetSize=options.size;setTimeout(()=>options.callback("test-token"),0);return "test-widget"},remove:()=>{}};' }));
  await page.route('**/functions/v1/booking', async route => {
    const body = route.request().postDataJSON();
    if (body.action === 'availability') return route.fulfill({ json: { tables: [2,2,4,4,4,6,6].map((seats,i) => ({ id: i+1, seats, available: i !== 1 })) } });
    payload = body;
    return route.fulfill({ json: { id: body.id, status: 'pending', hold_until: new Date(Date.now()+1800000).toISOString() } });
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Reservar mesa', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  const choices = dialog.getByRole('group', { name: 'Escolha a sua mesa (1–7)' });
  await expect(choices.getByRole('button')).toHaveCount(7);
  await expect(choices.getByRole('button', { name: /Mesa 1 / })).toBeDisabled();
  await expect(choices.getByRole('button', { name: /Mesa 7 / })).toBeDisabled();
  const date = new Date(Date.now()+3*86400000).toISOString().slice(0,10);
  await dialog.getByLabel('Data', { exact: true }).fill(date);
  await dialog.getByLabel('Hora', { exact: true }).fill('19:00');
  await expect(dialog.getByRole('button', { name: /Mesa 2/ })).toBeDisabled();
  await dialog.getByRole('button', { name: /Mesa 3/ }).click();
  await dialog.getByLabel('Nome', { exact: true }).fill('Cliente Teste');
  await dialog.getByLabel('Telefone / WhatsApp').fill('+258841234567');
  await page.locator('.modal').evaluate(element => { element.scrollTop = 0; });
  await page.screenshot({ path: test.info().outputPath('customer-mobile.png') });
  await dialog.getByRole('button', { name: 'Rever pedido' }).click();
  await dialog.getByRole('checkbox').check();
  const checkbox = await dialog.getByRole('checkbox').boundingBox();
  expect(checkbox?.width).toBe(20);
  await expect(dialog.locator('[data-widget-size]')).toHaveAttribute('data-widget-size',width < 360 ? 'compact' : 'flexible');
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('customer-mobile-review.png') });
  await dialog.getByRole('button', { name: 'Enviar pedido de reserva' }).click();
  await expect(dialog.getByRole('heading', { name: 'Pedido recebido' })).toBeVisible();
  await expect(dialog.getByText(/Ainda não é uma reserva confirmada/)).toBeVisible();
  expect(payload).toMatchObject({ table: 3, guests: 2, consent: true, token: 'test-token' });
  expect(page.url()).toContain('127.0.0.1:5174');
});
}

for (const notification of ['accepted','not_configured']) {
test(`manager confirms a pending reservation on the website (${notification})`, async ({ page }) => {
  const now = Math.floor(Date.now()/1000);
  const uid = '073295d2-5122-44a0-9e18-2bc07a8d0520';
  const access = ['eyJhbGciOiJIUzI1NiJ9', Buffer.from(JSON.stringify({ sub: uid, exp: now+3600, role: 'authenticated' })).toString('base64url'), 'test'].join('.');
  const row = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', table_id: 3, guest_name: 'Cliente Teste', phone: '+258841234567', guests: 2, notes: '', starts_at: new Date(Date.now()+86400000).toISOString(), ends_at: new Date(Date.now()+91800000).toISOString(), hold_until: new Date(Date.now()+1800000).toISOString(), status: 'pending', whatsapp_consent: true, reservation_notifications: null as { status: string } | null };
  await page.route('**/auth/v1/**', route => route.fulfill({ json: { access_token: access, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: now+3600, user: { id: uid, email: 'staff@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } } }));
  await page.route('**/rest/v1/restaurant_tables*', route => route.fulfill({ json: [2,2,4,4,4,6,6].map((seats,i) => ({ id:i+1, seats, status:'available', version:0 })) }));
  await page.route('**/rest/v1/reservations*', route => route.fulfill({ json: [row] }));
  await page.route('**/functions/v1/staff-analytics', route => route.fulfill({ status: 503, json: { error: 'Not configured' } }));
  await page.route('**/functions/v1/staff-reservations', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ id: row.id, action: 'approved' });
    row.status = 'approved'; row.reservation_notifications = { status: notification === 'accepted' ? 'accepted' : 'queued' };
    await route.fulfill({ json: { ok: true, notification } });
  });
  await page.goto('staff.html');
  await page.getByLabel('Email', { exact: true }).fill('staff@example.com');
  await page.getByLabel('Palavra-passe').fill('test-password-only');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pedidos de reserva' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gestão do restaurante' })).toBeVisible();
  const navigation = page.getByRole('navigation', { name: 'Gestão do restaurante' });
  await expect(navigation.getByRole('button', { name:'Reservas', exact:true })).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('heading', { name:'Mesas', exact:true })).toBeHidden();
  await navigation.getByRole('button', { name:'Mesas', exact:true }).click();
  await expect(page.getByRole('heading', { name:'Mesas', exact:true })).toBeVisible();
  await navigation.getByRole('button', { name:'Reservas', exact:true }).click();
  await page.getByRole('button', { name: 'Confirmar reserva', exact: true }).click();
  await expect(page.getByText(notification === 'accepted' ? 'Reserva confirmada no site. Confirmação aceite pelo WhatsApp.' : 'Reserva confirmada no site. WhatsApp ainda não configurado; contacte o cliente diretamente.')).toBeVisible();
  await page.getByRole('button', { name: 'Confirmada', exact: true }).click();
  await expect(page.getByText(notification === 'accepted' ? 'WhatsApp: Aceite pelo WhatsApp (entrega não verificada)' : 'WhatsApp: Na fila')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('staff-approved.png'), fullPage: true });
});
}
