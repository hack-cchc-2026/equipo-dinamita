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
  assert.equal(result.sources,83);
});

test('Navegación sin desborde, fichas, comparación e historial',async()=>{
  for (const width of [320,390,768,1024,1366,1536]){
    await page.setViewportSize({width,height:900});
    for (const tab of ['dispatch','bench','channels','top','problems','map','compare','tech','opp','competition','data','validate','mentors','solve','history']){
      await click('view:'+tab);
      assert.equal(await button('view:'+tab).getAttribute('aria-pressed'),'true');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,tab+' '+width);
      const body=await content('#content');
      assert.ok(body.length>200,tab);
      assert.doesNotMatch(body,/undefined|NaN/);
      if(tab==='mentors') assert.equal(await page.locator('.person').count(),14);
      if(tab==='competition') assert.equal(await page.locator('.rivals article').count(),12);
    }
  }
  for (const [idx,n] of [22,10,6,2,2,9,1,17,2,8,3,1].entries()){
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

test('Doce problemas, trazabilidad y comparación por enlace en celular y escritorio',async()=>{
  await page.goto(base+'#problemas/carga/mercado/piso');
  await page.waitForSelector('.pDual');
  assert.match(await content('.pDual'),/StruSoft/);
  assert.match(await content('.pDual'),/Kojo/);
  const audit=await page.evaluate(()=>({
    count:new Set(problems.map(p=>p.id)).size,
    invalid:problems.filter(p=>!issues[p.issue]||p.flow.length!==4||!p.kill||!p.metric||[...p.sources,...p.tools].some(k=>!sourceOrigin.has(k))),
    unused:Object.keys(problemSources).filter(k=>!problems.some(p=>[...p.sources,...p.tools].includes(k)))
  }));
  assert.deepEqual(audit,{count:12,invalid:[],unused:[]});
  await page.selectOption('#against','reposicion');
  await click('pMode:prueba');
  await page.reload();
  await page.waitForSelector('.pDual');
  assert.match(page.url(),/#problemas\/carga\/prueba\/reposicion$/);
  assert.match(await content('.pDual'),/reabierto/);
  await click('pMode:mercado');
  await click('ref:stru');assert.match(await content('dialog'),/secuencia/);await click('close');
  for(const width of [320,390,1060,1440]){
    await page.setViewportSize({width,height:850});
    for(const id of await page.evaluate(()=>problems.map(p=>p.id))){
      await page.locator('#matrix [data-go="problem:'+id+'"]').click();
      assert.equal(await page.locator('.pCase').count(),2);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,id);
      assert.equal(await page.evaluate(()=>document.querySelector('#pDetail').scrollWidth-document.querySelector('#pDetail').clientWidth),0,id);
    }
  }
  await page.goto(base+'#problemas/desconocido/invalido/constructor');
  await page.waitForSelector('.pCase ol');
  assert.equal(await page.locator('.pCase').count(),1);
});

test('La guía distingue datos desconocidos, descarte y prueba, y exporta respuestas por problema',async()=>{
  await page.goto(base+'#problemas/piso/prueba/carga');
  const set=(i,v)=>page.selectOption('[data-observe="piso"][data-step="'+i+'"]',v);
  await set(1,'no');
  assert.match(await page.locator('.pCheck [aria-live]').first().innerText(),/Pausar/);
  assert.match(await page.locator('.pCheck [aria-live]').last().innerText(),/Siguiente/);
  for(let i=0;i<4;i++)await set(i,'si');
  await click('pMode:flujo');await click('pMode:prueba');
  assert.match(await page.locator('.pCheck [aria-live]').first().innerText(),/Probar en paralelo/);
  const sheet=await download('fieldFile');
  assert.match(sheet,/Probar en paralelo/);
  assert.equal(sheet.split('\r\n').length,13);
  await page.reload();
  assert.equal(await page.locator('[data-observe="piso"]').first().inputValue(),'');
});

test('Las fichas de fuentes permiten volver al flujo o al contraste comercial',async()=>{
  await page.goto(base+'#problemas/carga/mercado');
  await click('ref:stru');
  await click('fromSource:carga:mercado');
  assert.match(page.url(),/#problemas\/carga\/mercado$/);
  await click('pMode:flujo');
  await click('ref:g');
  await click('fromSource:transito:flujo');
  assert.match(page.url(),/#problemas\/transito\/flujo$/);
  assert.match(await content('.pCase'),/70%/);
});

test('Top 4 del Track 3, pesos, cobertura y cambio de orden por etapa y lectura',async()=>{
  await page.goto(base+'#top-3');
  const result=await page.evaluate(()=>({
    groups:Object.keys(flowGroups).length,
    invalid:problems.filter(p=>{
      const v=flowData[p.id];
      return !v||!v.owner||!v.output||!v.task||!v.inputs.length||!flowGroups[v.group]||
        v.path.some(k=>!nodes[k])||[v.seleccion,v.final].some(a=>a.length!==4)||
        [v.gap,v.pain,...v.seleccion,...v.final].some(n=>n<1||n>7);
    }),
    weights:juryWeights,
    totals:rankedFlows().slice(0,4).map(x=>[x.id,x.points])
  }));
  assert.deepEqual(result,{groups:6,invalid:[],weights:[25,30,25,20],totals:[['descarga',73],['procurement',72],['carga',70],['turno',70]]});
  assert.equal(await page.locator('.flowGroup').count(),6);
  assert.equal(await page.locator('#allRanks button.rankRow').count(),12);
  await click('juryMode:pauta');
  await click('juryStage:final');
  assert.match(await content('.topCards .rankCard:nth-child(3)'),/Cuadrilla/);
  await page.locator('#allRanks [data-go="rankCase:reposicion"]').click();
  await page.reload();
  assert.match(await content('#decisionCase'),/Demo funcional/);
  assert.match(await content('#decisionCase'),/repuesto/);
  assert.equal((await download('rankFile')).split('\r\n').length,13);
  await click('rankMethod');
  assert.match(await content('dialog'),/Preselección/);
  await click('close');
  await click('view:top');
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:840});
    for(const id of await page.evaluate(()=>Object.keys(flowData))){
      await page.locator('#allRanks [data-go="rankCase:'+id+'"]').click();
      assert.equal(await page.locator('.ioPath > div').count(),3);
      assert.ok(await page.locator('.flowNodes button').count()>=3);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.rBody,.rankCard,.rBars,.rankRow,.flowNodes,.panel')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[],id+' '+width);
    }
  }
  for(const [key,route] of [['carga','despacho'],['turno','cuadrilla'],['descarga','despacho/4']]){
    await page.goto(base+'#top-3/'+key+'/seleccion');
    await page.locator('#decisionCase a.accent').click();
    await page.waitForSelector('.outcome');
    assert.ok(page.url().endsWith('#propuesta/'+route));
  }
});

test('Pizarra, carga y cierre del despacho no confunden una respuesta con autorización del turno',async()=>{
  await page.goto(base+'#despacho');
  await page.setViewportSize({width:390,height:844});
  for(const [i,label] of ['Proveedor ↔ Bodega','Bodega ↔ Capataz','Capataz ↔ Cuadrilla'].entries()){
    await click('lane:'+i);
    assert.ok((await content('#handoff10')).toLowerCase().includes(label.toLowerCase()));
  }
  await click('reply10:acepta');
  assert.match(await content('.dcLoad'),/A10/);
  assert.match(await content('.dcTrial aside'),/Falta recepción/);
  await page.reload();
  assert.match(await content('.dcTrial aside'),/lista v2/);
  for(const [key,match] of [['rechaza',/no está disponible/],['silencio',/sin asumir/]]){
    await click('reply10:'+key);
    assert.match(await content('.dcTrial aside'),match);
    assert.match(await content('.dcLoad'),/B1/);
  }
  for(const [key,match] of [['parcial',/falsa alarma/],['espacio',/Reserva propuesta/],['tarde',/descartar el piloto/]]){
    await click('event10:'+key);
    assert.match(await content('.dcTrial aside'),match);
  }
  await click('view:channels');
  for(const key of ['correo','chat','voz','terreno']){
    await click('channel10:'+key);
    assert.ok(page.url().endsWith('#canales/'+key));
    assert.ok((await content('.dcTrial blockquote')).length>40);
  }
});
test('Cada matriz enlaza sus fuentes y separa funciones publicadas de la propuesta',async()=>{
  await page.goto(base+'#comparador/carga');
  const result=await page.evaluate(()=>({
    cases:Object.keys(matrix10).length,
    missing:problems.filter(p=>!matrix10[p.id]||!wedge10[p.id]||!/^[PS]{3}$/.test(demo10[p.id])),
    invalid:Object.values(matrix10).filter(m=>m.steps.length!==3||m.rows.length<3||m.rows.some(r=>!r.refs.length||!r.refs.every(k=>links[k]?.[1].startsWith('https://')&&sourceOrigin.has(k))||!/^[D?~]{3}$/.test(r.codes))),
    n:Object.values(matrix10).flatMap(m=>m.rows).length
  }));
  assert.deepEqual(result,{cases:12,missing:[],invalid:[],n:54});
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:880});
    for(const key of await page.evaluate(()=>Object.keys(matrix10))){
      if(width<1100)await page.selectOption('#select10',key);
      else await click('matrix10:'+key);
      assert.ok(page.url().endsWith('#comparador/'+key));
      assert.match(await content('.dcTable tbody tr:last-child'),/Dinamita/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    }
  }
  await click('matrix10:carga');await click('ref:betsy');
  assert.match(await content('dialog'),/BETSY/);await click('close');
  const csv=await download('export10');
  assert.equal(csv.split('\r\n').length,result.n+13);
  assert.match(csv,/Wollopit/);
  await page.goto(base+'#comparador/constructor');
  await page.waitForSelector('.dcSummary');
  assert.match(await content('.dcSummary'),/Piezas para montar/);
});

test('Pyme · la oferta cubre el mínimo solo si llega a tiempo y el administrador acepta',async()=>{
  await page.goto(base+'#propuesta/procurement/demo');
  await page.waitForSelector('.p11sim');
  for(const [key,expected] of [['rechaza','Jueves sin cobertura'],['silencio','Sin confirmación']]){
    await click('reply:'+key);
    assert.match(await content('.p11result aside'),new RegExp(expected));
    assert.equal(await button('resolve:aprobar').count(),0);
    await click('resolve:escalar');
    assert.match(await content('.p11result aside'),/Escalado/);
  }
  await click('minimum:120');await click('reply:acepta');
  assert.match(await content('.p11result aside'),/Faltan 60/);
  assert.equal(await button('resolve:aprobar').count(),0);
  await click('minimum:60');await click('reply:acepta');
  await click('resolve:rechazar');
  assert.match(await content('.p11result aside'),/descartado/);
  await click('resolve:reset');await click('reply:acepta');await click('resolve:aprobar');
  assert.match(await content('.p11result aside'),/Parcial aprobado.*|Bodega aún debe verificar/);
  await click('pitch');await click('proc:demo');
  assert.match(await content('.p11result aside'),/Turno en riesgo/);
  await page.goto(base+'#data-sources');
  await page.fill('#query','procurement');
  assert.ok(await page.locator('#records tr').count()>=10);
});
test('Las cuatro fichas comparan seis capacidades y muestran la prueba de diferenciación',async()=>{
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:850});
    for (const path of ['','/demo','/mercado','/evidencia']){
      await page.goto(base+'#propuesta/procurement'+path);
      await page.waitForSelector('.p11nav [aria-current][href="#propuesta/procurement'+path+'"]');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    }
    await page.goto(base+'#top-4');
    await page.waitForSelector('#moat');
    for (const key of ['descarga','procurement','carga','turno']){
      await click('rankCase:'+key);
      await click('moat');
      assert.equal(await page.locator('#moat tbody tr').count(),6);
      assert.equal(await page.locator('#moat [data-mark]').count(),29);
      assert.equal(await page.locator('#moat tbody td:last-child [data-mark=D]').count(),0);
      assert.match(await content('#moat'),/Prueba contra el proceso actual/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    }
  }
});

test('Los enlaces de ventaja abren la matriz correcta y conservan la pauta',async()=>{
  await page.goto(base+'#top-4/procurement/seleccion/moat');
  await page.reload();
  await page.waitForSelector('#moat .m11nav [aria-current]');
  assert.ok(await page.locator('#moat').evaluate(el=>Math.abs(el.getBoundingClientRect().top)<35));
  assert.match(await content('#moat h3'),/Procurement/);
  await page.locator('.m11nav a[href*="/turno/"]').click();
  await page.waitForSelector('.m11nav [aria-current][href*="/turno/"]');
  assert.match(await content('#moat h3'),/cuadrilla/);
  await click('view:top');
  assert.doesNotMatch(page.url(),/moat/);
});

test('Los doce problemas tienen un pitch propio, exportable y listo para copiar',async()=>{
  await page.goto(base+'#top-4/procurement');
  await page.waitForSelector('#decisionCase .casePitch');
  const pitches=await page.evaluate(()=>Object.fromEntries(problems.map(p=>[p.id,flowData[p.id].pitch])));
  assert.equal(new Set(Object.values(pitches)).size,12);
  const csv=await download('rankFile');
  const solutions=await page.evaluate(()=>Object.fromEntries(problems.map(p=>[p.id,flowData[p.id].solution])));
  assert.equal(new Set(Object.values(solutions)).size,12);
  assert.match(csv,/Solución propuesta/);
  for(const [id,text] of Object.entries(pitches)){
    assert.ok(text.split(' ').length<=55);
    assert.ok(csv.includes(text));
    await page.locator('#allRanks [data-go="rankCase:'+id+'"]').click();
    assert.equal(await content('#decisionCase blockquote'),text);
    assert.equal(await content('#decisionCase .caseSolution p'),solutions[id]);
    assert.ok(solutions[id].split(' ').length<=30 && csv.includes(solutions[id]));
  }
  // Avoid changing the system clipboard during testing.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.testPitch=text}}));
  await page.goto(base+'#problemas/descarga/flujo/procurement');
  await page.waitForSelector('.pDual .casePitch');
  assert.deepEqual(await page.locator('.pDual blockquote').allTextContents(),[pitches.descarga,pitches.procurement]);
  await page.locator('[data-copy-pitch="procurement"]').click();
  assert.equal(await page.evaluate(()=>window.testPitch),pitches.procurement);
  await page.evaluate(()=>delete navigator.clipboard);
  await page.goto(base+'#comparador/carga');
  await page.waitForSelector('.dcSummary .casePitch');
  assert.equal(await content('.dcSummary blockquote'),pitches.carga);
});

test('V12 · los cuatro flujos se evalúan en orden de obra y exportan las respuestas sin alterar el ranking',async()=>{
  await page.goto(base+'#top-4');
  await page.locator('.rankHead a[href="#top-4/mentoria"]').click();
  await page.waitForSelector('#roundVerdict');
  const flows=['procurement','carga','descarga','turno'];
  assert.deepEqual(await page.locator('.roundCase').evaluateAll(rows=>rows.map(x=>x.dataset.flow)),flows);
  assert.equal(await page.locator('.roundCase blockquote').count(),4);
  assert.match(await content('#roundVerdict'),/falta evidencia/);
  const solutions=await page.evaluate(()=>Object.keys(pilotCases).map(id=>flowData[id].solution));
  assert.deepEqual(await page.locator('.roundCase .caseSolution p').allTextContents(),solutions);
  for(const key of flows){
    const card=page.locator('.roundCase[data-flow="'+key+'"]');
    await card.locator('summary').first().click();
    await card.locator('summary').last().click();
    assert.equal(await card.locator('select').count(),4);
    const desc=await card.innerText();
    assert.doesNotMatch(desc,/undefined|NaN/);
    assert.ok(desc.includes(await page.evaluate(id=>problemByKey(id).ask,key)));
  }
  for(const width of [320,390,768,1024,1366]){
    await page.setViewportSize({width,height:840});
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('html,.roundCase,.pCheck,.roundClose,.roundCase label')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className)),[],String(width));
  }
  await page.locator('[data-observe="turno"]').first().selectOption('no');
  for(const field of await page.locator('[data-observe="procurement"]').all())await field.selectOption('si');
  assert.match(await content('#roundVerdict'),/Probar en paralelo|Para probar en paralelo/);
  assert.match(await content('#roundVerdict'),/Compras para pymes/);
  assert.match(await content('#roundVerdict'),/En pausa · Cuadrillas/);
  const rows=(await download('roundFile')).split('\r\n');
  assert.equal(rows.length,5);
  assert.match(rows[0],/Solución propuesta/);
  solutions.forEach((value,i)=>assert.ok(rows[i+1].includes(value)));
  assert.match(rows[1],/Probar en paralelo/);
  assert.match(rows[4],/Pausar esta hipótesis/);
  await page.locator('.roundCase[data-flow="carga"] button[data-go="ref:partialField"]').click();
  assert.match(await content('dialog'),/10:01/);
  await click('close');
  await page.locator('.roundCase[data-flow="carga"] a[href="#top-4/carga"]').click();
  await page.waitForSelector('#decisionCase');
  assert.match(await content('#decisionCase'),/Coordinación de despachos/);
  await page.goto(base+'#top-4/mentoria');
  await page.reload();
  await page.waitForSelector('#roundVerdict');
  assert.match(await content('#roundVerdict'),/falta evidencia/);
});

test('V12 · compras compara solo ofertas viables, exige aprobación y entrega a bodega sin registrar stock',async()=>{
  await page.goto(base+'#propuesta/procurement');
  const order=()=>content('.quote12 .p11deadline');
  for(const width of [320,390,768,1024,1366]){
    await page.setViewportSize({width,height:840});
    await click('needDay:4');
    assert.match(await order(),/Centro · 120/);
    await click('orderStep:1');
    assert.match(await order(),/falta confirmar el despacho/);
    await click('orderStep:2');
    assert.match(await order(),/recepción pendiente/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await click('needDay:5');
    assert.match(await order(),/Orden por aprobar/);
    assert.match(await order(),/Norte · 120/);
    assert.match(await order(),/36.000/);
    assert.equal(await content('.quoteTable .viable b'),'Norte');
    await click('orderStep:3');
    assert.match(await order(),/Compra detenida/);
    assert.equal(await button('orderStep:2').count(),0);
    await click('orderStep:0');
  }
  await page.locator('.p11hero a[href="#propuesta/procurement/demo"]').click();
  await page.waitForSelector('.p11sim');
  assert.match(await content('.p11result aside'),/Turno en riesgo/);
});
