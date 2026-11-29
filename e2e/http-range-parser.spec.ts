import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { locales } from '../src/i18n/config';
const id='http-range-parser', path=`/tools/${id}`;
const messagesFor=(locale:string)=>JSON.parse(readFileSync(`src/i18n/messages/http-range-additions/${locale}.json`,'utf8'));
const invalid: [string,string,string,number?][]=[
 ['', '10000','empty'],['items=0-1','10000','syntax'],['bytes=0-1,','10000','syntax'],
 ['bytes=9-8','10000','order',1],['bytes=0-1,10-9','10000','order',2],
 ['bytes=١-٢','10000','syntax'],['bytes=0-1\nX: a','10000','syntax'],
 ['bytes=-'+'1'.repeat(31),'10000','digits',1],['bytes='+Array(51).fill('0-0').join(','),'10','rangeLimit'],
 ['x'.repeat(2001),'10','inputLimit'],['bytes=0-1','','size'],['bytes=0-1','-1','size'],
 ['bytes=0-1','1e3','size'],['bytes=0-1','1.5','size'],['bytes=0-1','1'.repeat(31),'size'],
];
let errors:string[], requests:string[];
test.beforeEach(async({page,baseURL})=>{
 errors=[];requests=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin===new URL(baseURL!).origin&&!url.pathname.startsWith('/api/'))return route.continue();
  if(!['https://analytics.ahrefs.com/analytics.js','https://www.googletagmanager.com/gtag/js?id=G-8Q613219YV'].includes(url.href))requests.push(url.href);
  return route.abort();
 });
});
test.afterEach(()=>{expect(errors).toEqual([]);expect(requests).toEqual([]);});

test('search, exact range resolution, keyboard, export, favorites and history',async({page},info)=>{
 await page.goto('/');await page.getByTestId('tool-search').fill('partial content');
 await page.getByTestId(`favorite-${id}`).click();await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
 await expect(page).toHaveURL(new RegExp(`${path}$`));
 await expect(page.locator('[data-slot="sidebar-container"] a[aria-current="page"]')).toHaveAttribute('href',path);
 const tool=page.locator(`[data-tool="${id}"]`),input=tool.getByLabel('Range request header',{exact:true}),size=tool.getByLabel('Representation size in bytes',{exact:true});
 const run=tool.getByRole('button',{name:'Analyze ranges',exact:true}),output=tool.getByLabel('Analysis JSON',{exact:true});
 await tool.getByRole('button',{name:'Load example',exact:true}).click();await expect(input).toBeFocused();
 await expect(size).toHaveValue('10000');await page.keyboard.press('Control+Enter');
 await expect(tool.getByTestId('range-row')).toHaveCount(3);await expect(tool.getByTestId('range-total')).toHaveText('1250');
 const summary=await output.inputValue(), parsed=JSON.parse(summary);
 expect(parsed.status).toBe(206);expect(parsed.contentRange).toBeNull();
 expect(parsed.ranges.map((r:{contentRange:string})=>r.contentRange)).toEqual(['bytes 0-499/10000','bytes 9500-9999/10000','bytes 9750-9999/10000']);
 await tool.getByRole('button',{name:'Copy',exact:true}).click();await expect(tool.getByRole('status')).toHaveText('Copied');
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(summary);
 const downloading=page.waitForEvent('download');await tool.getByRole('button',{name:'Download',exact:true}).click();
 const download=await downloading;expect(download.suggestedFilename()).toBe('http-ranges.json');
 expect(readFileSync((await download.path())!,'utf8')).toBe(summary);
 for(const [header,length,status,total,content] of [
  ['bytes=0-0','1','206','1','bytes 0-0/1'],['bytes=8-99','10','206','2','bytes 8-9/10'],
  ['bytes=-999','10','206','10','bytes 0-9/10'],['bytes=10-, -0','10','416','0','bytes */10'],
  ['bytes=0-0, -1','0','416','0','bytes */0'],['bytes=99-, 2-','10','206','8','bytes 2-9/10'],
 ]){
  await input.fill(header);await expect(output).toHaveCount(0);await size.fill(length);await run.click();
  await expect(tool.getByTestId('range-status')).toContainText(status);await expect(tool.getByTestId('range-total')).toHaveText(total);
  await expect(tool.getByTestId('range-content')).toHaveText(`Content-Range: ${content}`);await expect(tool.getByRole('status')).toBeEmpty();
 }
 const started=Date.now();await size.fill('999999999999999999999999999999');
 await input.fill('bytes='+Array(50).fill('-1').join(','));await run.click();
 await expect(tool.getByTestId('range-row')).toHaveCount(50);await expect(tool.getByTestId('range-total')).toHaveText('50');
 expect(JSON.parse(await output.inputValue()).ranges[0].start).toBe('999999999999999999999999999998');
 await info.attach('boundary-metrics.json',{body:JSON.stringify({interactionMilliseconds:Date.now()-started,ranges:50,sizeDigits:30}),contentType:'application/json'});
 for(const [header,length,code,index=0]of invalid){
  await input.fill(header);await size.fill(length);await run.click();
  await expect(tool.getByRole('alert')).toHaveText(messagesFor('en').httpRange.errors[code].replace('{index}',String(index)));
  const field=code==='size'?size:input;await expect(field).toBeFocused();await expect(field).toHaveAttribute('aria-invalid','true');
  await expect(output).toHaveCount(0);
 }
 await tool.getByRole('button',{name:'Clear',exact:true}).click();await expect(input).toHaveValue('');await expect(size).toHaveValue('');
 await expect(input).toBeFocused();await expect(tool.getByRole('alert')).toHaveCount(0);
 await page.goto('/');await page.getByTestId('view-favorites').click();await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
 await page.getByTestId('view-recent').click();await expect(page.getByTestId(`tool-card-${id}`)).toBeVisible();
 await page.keyboard.press('Control+k');const dialog=page.getByRole('dialog');await dialog.getByRole('textbox').fill('Content-Range');
 await dialog.locator(`a[href="${path}"]`).focus();await page.keyboard.press('Enter');await expect(dialog).toBeHidden();await expect(page).toHaveURL(new RegExp(`${path}$`));
});

test('12 mobile languages: discovery, successful and failed interactions, SEO and RTL',async({page},info)=>{
 await page.setViewportSize({width:390,height:844});
 for(const locale of locales){
  const messages=messagesFor(locale),labels=messages.httpRange,meta=messages.tools[id],prefix=locale==='en'?'':`/${locale}`;
  await page.goto(prefix||'/');await page.getByTestId('tool-search').fill(meta.name);await page.getByTestId(`tool-card-${id}`).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`${prefix}${path}$`));await expect(page).toHaveTitle(`${meta.meta.title} - IT Tools Collection`);
  await expect(page.locator('html')).toHaveAttribute('lang',locale);await expect(page.locator('html')).toHaveAttribute('dir',locale==='ar'?'rtl':'ltr');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',`https://www.toolkitpub.com${prefix}${path}`);
  await expect(page.locator('link[rel="alternate"]')).toHaveCount(12);
  for(const[selector,content]of[
   ['meta[name="description"]',meta.meta.description],['meta[name="keywords"]',meta.meta.keywords],
   ['meta[property="og:title"]',meta.meta.title],['meta[property="og:description"]',meta.meta.description],
   ['meta[name="twitter:title"]',meta.meta.title],['meta[name="twitter:description"]',meta.meta.description],
  ])await expect(page.locator(selector)).toHaveAttribute('content',content);
  const tool=page.locator(`[data-tool="${id}"]`);await expect(tool.getByRole('heading',{level:1})).toHaveText(meta.name);
  const input=tool.getByLabel(labels.input,{exact:true}),size=tool.getByLabel(labels.size,{exact:true}),run=tool.getByRole('button',{name:labels.run,exact:true}),output=tool.getByLabel(labels.output,{exact:true});
  await input.fill('bytes=0-499,9500-,-250');await size.fill('10000');await run.click();
  await expect(tool.getByTestId('range-total')).toHaveText('1250');await expect(tool.getByText(labels.multipart,{exact:true})).toBeVisible();
  for(const[header,length,code,index=0]of invalid){
   await input.fill(header);await size.fill(length);await run.click();
   await expect(tool.getByRole('alert')).toHaveText(labels.errors[code].replace('{index}',String(index)));
   await expect(code==='size'?size:input).toBeFocused();await expect(output).toHaveCount(0);
  }
  await input.fill('bytes=10000-, -0');await size.fill('10000');await run.click();
  await expect(tool.getByTestId('range-status')).toHaveText(labels.unsatisfiable);
  await expect(tool.getByTestId('range-content')).toHaveText('Content-Range: bytes */10000');
  await input.fill('bytes=999999999999999999999999999990-');await size.fill('999999999999999999999999999999');await run.click();
  await expect(tool.getByTestId('range-total')).toHaveText('9');await expect(tool.getByTestId('range-status')).toHaveText(labels.partial);
  await expect(tool.getByRole('alert')).toHaveCount(0);await expect(input).toHaveAttribute('dir','ltr');
  expect(await tool.innerText()).not.toMatch(/httpRange\.|tools\.http-range-parser\.|workbench\./);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath(`${locale}-mobile.png`),fullPage:true});
 }
});

test('desktop/mobile light/dark themes and Arabic RTL',async({page},info)=>{
 for(const locale of ['en','ar']){
  const labels=messagesFor(locale).httpRange,themeLabels=JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`,'utf8')).theme;
  await page.goto(`${locale==='en'?'':`/${locale}`}${path}`);const tool=page.locator(`[data-tool="${id}"]`);
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:900});
   for(const theme of ['light','dark']){
    await page.getByRole('button',{name:'Toggle theme'}).click();await page.getByRole('menuitem',{name:themeLabels[theme],exact:true}).click();
    await expect(page.getByRole('menu')).toBeHidden();await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await tool.getByLabel(labels.input,{exact:true}).fill('Range: bytes=0-499, 9500-, -250');await tool.getByLabel(labels.size,{exact:true}).fill('10000');
    await tool.getByRole('button',{name:labels.run,exact:true}).click();await expect(tool.getByLabel(labels.output)).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:info.outputPath(`${locale}-${theme}-${width}.png`),fullPage:true});
   }
  }
 }
});
