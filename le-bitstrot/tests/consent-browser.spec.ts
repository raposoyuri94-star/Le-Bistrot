import {test,expect} from '@playwright/test';

for(const width of [1280,320])test(`first-visit consent and remembered choices (${width}px)`,async({page})=>{
  await page.setViewportSize({width,height:800});
  let googleRequests=0;
  await page.route('https://www.googletagmanager.com/**',route=>{googleRequests++;return route.fulfill({body:'',contentType:'application/javascript'});});
  await page.goto('./');
  const dialog=page.getByRole('dialog',{name:'Podemos recolher dados de análise?'});
  await expect(dialog).toBeVisible();expect(googleRequests).toBe(0);
  await expect(dialog.getByRole('link',{name:'Política de privacidade'})).toHaveAttribute('href','/Le-Bistrot/privacidade.html');
  await expect(dialog.getByRole('link',{name:'Termos e condições'})).toHaveAttribute('href','/Le-Bistrot/condicoes.html');
  expect(await dialog.evaluate(el=>el.matches(':modal'))).toBe(true);
  await page.locator('.analytics-settings').evaluate(el=>(el as HTMLElement).focus());
  expect(await page.evaluate(()=>!!document.activeElement?.closest('.analytics-consent'))).toBe(true);
  await dialog.getByRole('button',{name:'Continuar sem aceitar'}).focus();await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button',{name:'Aceitar recolha de dados'})).toBeFocused();
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.screenshot({path:test.info().outputPath(`consent-${width}.png`),fullPage:true});
  await dialog.getByRole('button',{name:'Continuar sem aceitar'}).click();await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('le-bistrot-analytics'))).toBe('denied');
  await page.reload();await expect(dialog).not.toBeVisible();expect(googleRequests).toBe(0);
  await page.getByRole('button',{name:'Preferências de análise'}).click();await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Aceitar recolha de dados'}).click();
  await expect.poll(()=>googleRequests).toBe(1);await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('le-bistrot-analytics'))).toBe('granted');
  await page.reload();await expect(dialog).not.toBeVisible();await expect.poll(()=>googleRequests).toBe(2);
  await page.getByRole('button',{name:'Preferências de análise'}).click();await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();expect(await page.evaluate(()=>localStorage.getItem('le-bistrot-analytics'))).toBe('denied');
});
