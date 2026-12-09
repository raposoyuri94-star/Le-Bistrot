import {test,expect} from '@playwright/test';
test('manager edits dishes/prices and public menu reflects saved and hidden items',async({context,page})=>{
  test.setTimeout(60000);
  const uid='073295d2-5122-44a0-9e18-2bc07a8d0520';
  const now=Math.floor(Date.now()/1000);
  const access=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:uid,exp:now+3600,role:'authenticated'})).toString('base64url'),'test'].join('.');
  const items=[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Bife com batatas fritas',description:'Bife e batatas',course:'Pratos principais',price:32,active:true,sort_order:0,version:0}];
  let loseCreationResponse=true;
  let failLogout=true;
  await context.route('**/auth/v1/**',route=>route.fulfill({json:{access_token:access,refresh_token:'test-refresh',token_type:'bearer',expires_in:3600,user:{id:uid,email:'staff@example.com',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}}}));
  await context.route('**/rest/v1/restaurant_tables*',route=>route.fulfill({json:[]}));
  await context.route('**/rest/v1/reservations*',route=>route.fulfill({json:[]}));
  await context.route('**/auth/v1/logout*',route=>failLogout?route.fulfill({status:400,json:{message:'Logout unavailable'}}):route.fulfill({json:{}}));
  await context.route('**/rest/v1/menu_items*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(request.method()==='PATCH'){
      const row=items.find(item=>'eq.'+item.id===url.searchParams.get('id'));
      if(!row||'eq.'+row.version!==url.searchParams.get('version'))return route.fulfill({json:[]});
      Object.assign(row,request.postDataJSON());return route.fulfill({json:[row]});
    }
    if(request.method()==='DELETE'){
      const index=items.findIndex(item=>'eq.'+item.id===url.searchParams.get('id')&&'eq.'+item.version===url.searchParams.get('version'));
      return route.fulfill({json:index<0?[]:items.splice(index,1)});
    }
    if(request.method()==='POST'){
      const existing=items.find(item=>item.id===request.postDataJSON().id);
      if(existing)return route.fulfill({json:[]});
      const row={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',version:0,...request.postDataJSON()};items.push(row);
      if(loseCreationResponse){loseCreationResponse=false;return route.abort('failed');}
      return route.fulfill({json:[row]});
    }
    if(url.searchParams.has('id'))return route.fulfill({json:items.filter(item=>'eq.'+item.id===url.searchParams.get('id'))});
    return route.fulfill({json:url.searchParams.has('active')?items.filter(item=>item.active):items});
  });
  await page.goto('staff.html');
  await page.getByLabel('Email',{exact:true}).fill('staff@example.com');await page.getByLabel('Palavra-passe').fill('test-password-only');await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await page.getByRole('navigation',{name:'Gestão do restaurante'}).getByRole('button',{name:'Menu',exact:true}).click();
  const editor=page.getByRole('form',{name:'Editar Bife com batatas fritas'});
  await editor.getByLabel('Nome do prato').fill('Bife especial');await editor.getByLabel('Preço (MZN)').fill('550.50');
  await page.getByRole('button',{name:'Atualizar menu',exact:true}).click();
  await page.getByRole('button',{name:'Continuar a editar',exact:true}).click();
  await expect(editor.getByLabel('Nome do prato')).toHaveValue('Bife especial');
  await page.getByRole('button',{name:'Terminar sessão',exact:true}).click();
  await page.getByRole('button',{name:'Continuar a editar',exact:true}).click();
  await expect(editor.getByLabel('Preço (MZN)')).toHaveValue('550.50');
  await page.getByRole('button',{name:'Terminar sessão',exact:true}).click();
  await page.getByRole('button',{name:'Sair e descartar',exact:true}).click();
  const logoutError=page.getByRole('alert').filter({hasText:'Não foi possível terminar a sessão'});
  await expect(logoutError).toBeVisible();
  await expect(editor.getByLabel('Nome do prato')).toHaveValue('Bife especial');
  await page.getByRole('button',{name:'Fechar aviso de sessão',exact:true}).click();
  failLogout=false;
  const other=await context.newPage();await other.goto('staff.html');
  await other.getByRole('button',{name:'Terminar sessão',exact:true}).click();
  await expect(page.getByText('A sessão terminou.',{exact:false})).toBeVisible();
  await expect(editor).toBeHidden();
  await page.getByLabel('Email',{exact:true}).fill('staff@example.com');await page.getByLabel('Palavra-passe').fill('test-password-only');
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await expect(editor.getByLabel('Nome do prato')).toHaveValue('Bife especial');
  await expect(editor.getByLabel('Preço (MZN)')).toHaveValue('550.50');await other.close();
  await expect(page.locator('html')).toHaveAttribute('lang','pt-MZ');
  let warned=false;
  page.once('dialog',async dialog=>{warned=dialog.type()==='beforeunload';await dialog.dismiss();});
  await page.reload({timeout:1500}).catch(()=>{});
  await expect.poll(()=>warned).toBe(true);
  await expect(editor.getByLabel('Nome do prato')).toHaveValue('Bife especial');
  const navigation=page.getByRole('navigation',{name:'Gestão do restaurante'});
  for(const tab of ['Reservas','Mesas','Estatísticas']){
    await navigation.getByRole('button',{name:tab,exact:true}).click();
    await expect(editor).toBeHidden();
    await navigation.getByRole('button',{name:'Menu',exact:true}).click();
    await expect(editor.getByLabel('Nome do prato')).toHaveValue('Bife especial');
    await expect(editor.getByLabel('Preço (MZN)')).toHaveValue('550.50');
    expect(items[0]).toMatchObject({name:'Bife com batatas fritas',price:32});
  }
  await editor.getByRole('button',{name:'Guardar alterações'}).click();
  await expect(page.getByText('Prato guardado. O menu será atualizado no website.')).toBeVisible();
  const customer=await context.newPage();await customer.goto('./');
  await expect(customer.locator('.dish').filter({hasText:'Bife especial'})).toContainText(/550[,.]5/);
  await page.getByRole('form',{name:'Editar Bife especial'}).getByLabel('Visível no menu do website').uncheck();
  await page.getByRole('form',{name:'Editar Bife especial'}).getByRole('button',{name:'Guardar alterações'}).click();
  await expect.poll(()=>items[0].active).toBe(false);await customer.reload();await expect(customer.locator('.dish')).toHaveCount(0);
  await page.getByRole('button',{name:'Novo prato',exact:true}).click();const add=page.getByRole('form',{name:'Adicionar prato'});
  await add.getByLabel('Nome do prato').fill('Salada da casa');await add.getByLabel('Preço (MZN)').fill('300');
  await navigation.getByRole('button',{name:'Reservas',exact:true}).click();
  await navigation.getByRole('button',{name:'Menu',exact:true}).click();
  await expect(add.getByLabel('Nome do prato')).toHaveValue('Salada da casa');
  await expect(add.getByLabel('Preço (MZN)')).toHaveValue('300');
  expect(items).toHaveLength(1);
  await add.getByRole('button',{name:'Adicionar prato',exact:true}).click();
  await expect(add.getByRole('status')).toContainText('Não foi possível guardar');
  expect(items).toHaveLength(2);
  await add.getByRole('button',{name:'Adicionar prato',exact:true}).click();
  expect(items).toHaveLength(2);
  await expect(page.getByRole('form',{name:'Editar Salada da casa'})).toBeVisible();
  await customer.reload();await customer.getByRole('tab',{name:'Entradas',exact:true}).click();await expect(customer.locator('.dish')).toContainText('Salada da casa');
  const salad=page.getByRole('form',{name:'Editar Salada da casa'});
  await salad.getByRole('button',{name:'Remover prato',exact:true}).click();
  await salad.getByRole('button',{name:'Cancelar',exact:true}).click();
  expect(items).toHaveLength(2);
  await salad.getByRole('button',{name:'Remover prato',exact:true}).click();
  // A concurrent edit must prevent deletion of a newer version.
  items[1].version++;
  await salad.getByRole('button',{name:'Sim, remover',exact:true}).click();
  await expect(salad.getByRole('status')).toContainText('N\u00e3o foi poss\u00edvel remover');
  expect(items).toHaveLength(2);
  await page.getByRole('button',{name:'Atualizar menu',exact:true}).click();
  await salad.getByRole('button',{name:'Remover prato',exact:true}).click();
  await salad.getByRole('button',{name:'Sim, remover',exact:true}).click();
  await expect(salad).toHaveCount(0);
  await expect(page.getByText('Prato removido do menu.',{exact:true})).toBeVisible();
  expect(items).toHaveLength(1);
  await customer.reload();await customer.getByRole('tab',{name:'Entradas',exact:true}).click();
  await expect(customer.locator('.dish')).toHaveCount(0);
  const retained=page.getByRole('form',{name:'Editar Bife especial'});
  await retained.getByLabel('Nome do prato').fill('Unsaved temporary change');
  await page.getByRole('button',{name:'Atualizar menu',exact:true}).click();
  await page.getByRole('button',{name:'Descartar e atualizar',exact:true}).click();
  await expect(retained.getByLabel('Nome do prato')).toHaveValue('Bife especial');
  await page.reload();await expect(page.getByRole('heading',{name:'Gestão do restaurante',exact:true})).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang','pt-MZ');
  await page.screenshot({path:test.info().outputPath('manager-menu.png'),fullPage:true});
});
