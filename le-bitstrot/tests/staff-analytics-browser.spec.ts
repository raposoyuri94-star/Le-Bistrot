import {test,expect} from '@playwright/test';

for(const width of [1280,390])test(`automatic analytics refresh preserves layout and last report (${width}px)`,async({page})=>{
  await page.setViewportSize({width,height:900});
  const now=Date.now(),uid='073295d2-5122-44a0-9e18-2bc07a8d0520';
  const access=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:uid,exp:Math.floor(now/1000)+3600,role:'authenticated'})).toString('base64url'),'test'].join('.');
  await page.clock.install({time:now});await page.clock.pauseAt(now);
  await page.route('**/auth/v1/**',route=>route.fulfill({json:{access_token:access,refresh_token:'test',token_type:'bearer',expires_in:3600,user:{id:uid,email:'staff@example.com',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date(now).toISOString()}}}));
  for(const table of ['reservations','restaurant_tables','menu_items'])await page.route(`**/rest/v1/${table}*`,route=>route.fulfill({json:[]}));
  let calls=0,release:()=>void=()=>{};
  const blocked=new Promise<void>(resolve=>{release=resolve;});
  const report=(users:number)=>({users,sessions:250,views:600,engagementRate:0.6,reviewSessionRate:0.2,submissionSessionRate:0.1,realtimeUsers:4,today:{users:20,sessions:25,views:60},events:[],pages:[],devices:[],sources:[],generatedAt:new Date(now).toISOString()});
  await page.route('**/functions/v1/staff-analytics',async route=>{
    const call=++calls;if(call===2)await blocked;
    await route.fulfill(call===3?{status:502,json:{error:'Temporary outage'}}:{json:report(call===1?100:200)});
  });
  await page.goto('staff.html');await page.getByLabel('Email',{exact:true}).fill('staff@example.com');await page.getByLabel('Palavra-passe').fill('test-password-only');await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await page.getByRole('navigation',{name:'Gestão do restaurante'}).getByRole('button',{name:'Estatísticas',exact:true}).click();
  const users=page.locator('.staff-analytics .staff-summary>div').filter({hasText:'Utilizadores ativos'}).locator('strong');
  await expect(users).toHaveText('100');
  await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
  const position=()=>page.locator('.staff-traffic-now').evaluate(el=>el.getBoundingClientRect().top+scrollY);
  const top=await position();
  await page.clock.fastForward(179000);expect(calls).toBe(1);
  await page.clock.fastForward(1000);await expect.poll(()=>calls).toBe(2);
  await expect(page.getByRole('button',{name:'Atualizar relatório',exact:true})).toBeDisabled();expect(await position()).toBe(top);await expect(users).toHaveText('100');
  release();await expect(users).toHaveText('200');expect(await position()).toBe(top);
  await page.clock.fastForward(180000);await expect(page.locator('.staff-analytics [role=alert]')).toContainText('últimos dados');
  await expect(users).toHaveText('200');expect(await position()).toBe(top);
  await page.clock.fastForward(180000);await expect(page.locator('.staff-analytics [role=alert]')).toHaveCount(0);await expect(page.getByRole('button',{name:'Atualizar relatório',exact:true})).toBeEnabled();expect(await position()).toBe(top);
});

for(const staleFails of [false,true])test(`analytics ignores an older ${staleFails?'failed':'successful'} request after reopening`,async({page})=>{
  const now=Date.now(),uid='073295d2-5122-44a0-9e18-2bc07a8d0520';
  const access=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:uid,exp:Math.floor(now/1000)+3600,role:'authenticated'})).toString('base64url'),'test'].join('.');
  // Simulate an underlying transport which cannot cancel an already-started request.
  await page.addInitScript(()=>{window.AbortController=class extends AbortController{abort(){}};});
  await page.route('**/auth/v1/**',route=>route.fulfill({json:{access_token:access,refresh_token:'test',token_type:'bearer',expires_in:3600,user:{id:uid,email:'staff@example.com',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date(now).toISOString()}}}));
  for(const table of ['reservations','restaurant_tables','menu_items'])await page.route(`**/rest/v1/${table}*`,route=>route.fulfill({json:[]}));
  let release:()=>void=()=>{},calls=0,oldHandled=false;
  const blocked=new Promise<void>(resolve=>{release=resolve;});
  const report=(users:number)=>({users,sessions:250,views:600,engagementRate:0.6,reviewSessionRate:0.2,submissionSessionRate:0.1,realtimeUsers:4,today:{users:20,sessions:25,views:60},events:[{name:'reservation_submitted',count:25}],pages:[{path:'/Le-Bistrot/',views:600}],devices:[{name:'mobile',count:200}],sources:[{name:'Organic Search',count:100}],generatedAt:new Date(now).toISOString()});
  await page.route('**/functions/v1/staff-analytics',async route=>{
    const call=++calls;
    if(call===1)await blocked;
    await route.fulfill(call===1&&staleFails?{status:502,json:{error:'Old failed request'}}:{json:report(call===1?100:200)});
    if(call===1)oldHandled=true;
  });
  await page.goto('staff.html');await page.getByLabel('Email',{exact:true}).fill('staff@example.com');await page.getByLabel('Palavra-passe').fill('test-password-only');await page.getByRole('button',{name:'Entrar',exact:true}).click();
  const nav=page.getByRole('navigation',{name:'Gestão do restaurante'});
  await nav.getByRole('button',{name:'Estatísticas',exact:true}).click();await expect.poll(()=>calls).toBe(1);
  await nav.getByRole('button',{name:'Reservas',exact:true}).click();await nav.getByRole('button',{name:'Estatísticas',exact:true}).click();
  const users=page.locator('.staff-analytics .staff-summary>div').filter({hasText:'Utilizadores ativos'}).locator('strong');
  await expect(users).toHaveText('200');release();
  await expect.poll(()=>oldHandled).toBe(true);
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())));
  await expect(page.getByRole('button',{name:'Atualizar relatório',exact:true})).toBeEnabled();
  await expect(users).toHaveText('200');await expect(page.locator('.staff-analytics [role="alert"]')).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Visitantes nos últimos 30 minutos'})).toBeVisible();
  await expect(page.getByText('Organic Search',{exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.locator('.staff-analytics').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.screenshot({path:test.info().outputPath('staff-traffic-mobile.png'),fullPage:true});
});
