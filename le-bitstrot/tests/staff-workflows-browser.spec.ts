import {test,expect,type Page} from '@playwright/test';

async function setup(page:Page){
  const uid='073295d2-5122-44a0-9e18-2bc07a8d0520',now=Date.now();
  const access=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:uid,exp:Math.floor(now/1000)+3600,role:'authenticated'})).toString('base64url'),'test'].join('.');
  await page.route('**/auth/v1/**',route=>route.fulfill({json:{access_token:access,refresh_token:'test',token_type:'bearer',expires_in:3600,user:{id:uid,email:'staff@example.com',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date(now).toISOString()}}}));
  for(const table of ['reservations','restaurant_tables','menu_items'])await page.route(`**/rest/v1/${table}*`,route=>route.fulfill({json:[]}));
}
async function login(page:Page){
  await page.goto('staff.html');await page.getByLabel('Email',{exact:true}).fill('staff@example.com');await page.getByLabel('Palavra-passe').fill('test-password-only');await page.getByRole('button',{name:'Entrar',exact:true}).click();
}
test('creation retry preserves edits after a lost response',async({page})=>{
  await setup(page);let saved:any=null,first=true;
  await page.route('**/rest/v1/menu_items*',async route=>{
    const req=route.request();
    if(req.method()==='POST'){
      if(saved)return route.fulfill({json:[]});
      saved={...req.postDataJSON(),version:0};
      if(first){first=false;return route.abort('failed');}
    }
    if(req.method()==='PATCH')Object.assign(saved,req.postDataJSON());
    return route.fulfill({json:saved?[saved]:[]});
  });
  await login(page);await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Novo prato',exact:true}).click();
  const form=page.getByRole('form',{name:'Adicionar prato'});
  await form.getByLabel('Nome do prato').fill('Salada da casa');await form.getByLabel('Preço (MZN)').fill('300');await form.getByRole('button',{name:'Adicionar prato',exact:true}).click();
  await expect(form.getByRole('status')).toContainText('Não foi possível guardar');
  await form.getByLabel('Preço (MZN)').fill('350');await form.getByRole('button',{name:'Adicionar prato',exact:true}).click();
  await expect(page.getByRole('form',{name:'Editar Salada da casa'}).getByLabel('Preço (MZN)')).toHaveValue('350');expect(saved.price).toBe(350);
});
test('older table refresh cannot overwrite a saved status',async({page})=>{
  await setup(page);let calls=0,release:()=>void=()=>{},oldHandled=false;
  const blocked=new Promise<void>(resolve=>{release=resolve;});
  const row={id:1,seats:2,status:'available',version:0};
  await page.route('**/rest/v1/restaurant_tables*',async route=>{
    if(route.request().method()==='PATCH'){Object.assign(row,route.request().postDataJSON());return route.fulfill({json:[row]});}
    const snapshot={...row};const call=++calls;
    if(call===3)await blocked;
    await route.fulfill({json:[snapshot]});if(call===3)oldHandled=true;
  });
  await login(page);await page.getByRole('navigation').getByRole('button',{name:'Mesas',exact:true}).click();
  const table=page.locator('.staff-table');await expect(table).toContainText('Disponível');
  await expect.poll(()=>calls,{timeout:10000}).toBe(3);
  await table.click();await page.locator('.staff-editor').getByRole('button',{name:'Ocupada',exact:true}).click();await expect(table).toContainText('Ocupada');
  release();await expect.poll(()=>oldHandled).toBe(true);await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  expect(await table.textContent()).toContain('Ocupada');
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:test.info().outputPath('management-mobile.png'),fullPage:true});
});
