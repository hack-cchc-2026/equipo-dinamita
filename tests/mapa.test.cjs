const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { readFile } = require('node:fs/promises');
const { chromium } = require('playwright-core');

const base = process.env.MAPA_URL || pathToFileURL('docs/mapa-cadena-de-valor.html').href;
let browser, page;
const errors = [];
before(async () => {
  browser = await chromium.launch({channel:'chrome', headless:true});
  page = await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(4500);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {if (m.type()==='error') errors.push(m.location().url+' '+m.text())});
  await page.goto(base+'#mapa', {timeout:30000});
  if (process.env.MAPA_URL && process.env.MAPA_ACCESS_PASS) {
    assert.equal(new URL(page.url()).origin, 'https://mapa-dinamita-cchc.vercel.app');
    await page.getByLabel('Clave del equipo').fill(process.env.MAPA_ACCESS_PASS);
    await page.getByRole('button', {name:'Entrar'}).click();
    await page.waitForSelector('#content');
    await page.reload();
    await page.waitForSelector('#content');
  }
});
after(async () => {
  await browser?.close();
  assert.deepEqual(errors, []);
});
const button = key => page.locator('[data-go="'+key+'"]:visible').first();
const click = key => button(key).click();
const content = selector => page.locator(selector).innerText();
async function download(key){
  const [item] = await Promise.all([page.waitForEvent('download'),click(key)]);
  return readFile(await item.path(),'utf8');
}

test('Cada referencia tiene una versión, metadatos y enlaces válidos a la matriz',async()=>{
  const result = await page.evaluate(()=>({
    ids:catalog.map(r=>r.id).sort(),
    meta:Object.keys(metadata).sort(),
    links:Object.keys(links).sort(),
    invalid:ids.flatMap(k=>[...issues[k].cite,...issues[k].market]).filter(key=>!sourceOrigin.has(key)),
    scores:[score('sync'),score('crew')],
    sources:catalog.length
  }));
  assert.deepEqual(result.ids,result.links);
  assert.deepEqual(result.ids,result.meta);
  assert.deepEqual(result.invalid,[]);
  assert.deepEqual(result.scores,[85,75]);
  assert.equal(result.sources,52);
});

test('Navegación sin desborde, fichas, comparación e historial',async()=>{
  for (const width of [320,390,768,1024,1366,1536]){
    await page.setViewportSize({width,height:900});
    for (const tab of ['map','compare','tech','opp','competition','data','validate','mentors','solve','history']){
      await click('view:'+tab);
      assert.equal(await button('view:'+tab).getAttribute('aria-pressed'),'true');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,tab+' '+width);
      const body=await content('#content');
      assert.ok(body.length>200,tab);
      assert.doesNotMatch(body,/undefined|NaN/);
      if(tab==='mentors') assert.equal(await page.locator('.person').count(),14);
      if(tab==='competition') assert.equal(await page.locator('.rivals article').count(),11);
    }
  }
  for (const [idx,n] of [22,10,6,2,2,9,1].entries()){
    const hash='v'+(idx+1);
    await page.locator('.kbEntry[href="#historial/'+hash+'"]').click();
    await page.waitForSelector('.kbEntry[href="#historial/'+hash+'"][aria-current]');
    assert.equal(await page.locator('.kbList button').count(),n);
    await page.locator('.kbSources a').click();
    await page.waitForSelector('#records tr');
    assert.equal(await page.locator('#records tr').count(),n);
    if(hash==='v7') assert.match(await download('export'),/Mentoría 3.*V7/);
    await click('view:history');
  }
  await click('view:competition');
  for(const [key,count] of [['multiobra',3],['logistica',3],['directa',5]]){
    await click('competitor:'+key);
    assert.equal(await page.locator('.rivals article').count(),count);
  }
  await click('ref:brodyBuy');
  assert.match(await content('dialog'),/Buildalytic/);
  await click('close');
});
test('Despacho compara compromisos y piezas, registra aceptación, rechazo y silencio',async()=>{
  await page.setViewportSize({width:390,height:844});
  await click('view:solve');
  await click('solution:sync');
  for (const [i,result] of ['Carga corregida','Sin incidencia','Escalar a bodega','Parcial acordado','Descarga reprogramada'].entries()){
    await click('signal:'+i);
    assert.equal(await page.locator('.pieces span').count(),10);
    if(!i) assert.match(await content('.pieces'),/B1/);
    await click('advance');
    await click('advance');
    assert.ok((await content('.outcome')).includes(result));
    if(!i) assert.match(await content('.pieces'),/A10/);
  }
  await click('signal:0'); await click('advance'); await click('reject');
  assert.match(await content('.pieces'),/B1/);
  assert.match(await download('dispatchFile'),/Pedir una alternativa/);
  await click('log');
  assert.match(await content('dialog'),/A10 no está disponible/);
  await click('close'); await click('restart'); await click('stop');
  assert.match(await content('.outcome'),/detenida/);
  await click('solution:crew');
  for(const [i,state] of ['Turno reasignado','Movilización confirmada','Turno condicionado','Escalar a jefatura'].entries()){
    await click('signal:'+i);
    await click('advance'); await click('advance');
    assert.ok((await content('.outcome')).includes(state));
  }
  await click('pitch'); await click('scenario:1');
  assert.match(await content('.outcome'),/Mantener el turno/);
});
