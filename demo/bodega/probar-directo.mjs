// Prueba explícita contra el panel local ya conectado. No inyecta respuestas ni altera el caso.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const origen = 'http://127.0.0.1:' + Number(process.argv[2] || 4173)
const salida = new URL('output/', import.meta.url)
await mkdir(salida, {recursive:true})
const navegador = await chromium.launch({ channel: process.env.NAVEGADOR || 'chrome', headless: true })
try {
  const pagina = await navegador.newPage()
  const errores = []
  pagina.setDefaultTimeout(18000)
  pagina.on('pageerror', e => errores.push(e.message))
  pagina.on('request', r => {
    const url = new URL(r.url())
    if (url.origin !== origen || r.method() !== 'GET' ||
        !['/ensayo.html','/directo.css','/panel.mjs','/api/panel'].includes(url.pathname)) {
      errores.push('Solicitud ajena al panel')
    }
  })
  const esperar = () => pagina.waitForResponse(r => r.url().endsWith('/api/panel') && r.ok())
  const primera = esperar()
  await pagina.goto(origen + '/ensayo.html?guion=1')
  const d = await (await primera).json()
  await pagina.waitForSelector('#panel')
  assert.equal(await pagina.textContent('#ahora strong'), String(d.programa[0].faltan))
  assert.equal(await pagina.textContent('#dato1'), d.utiles + ' útiles')
  assert.equal(await pagina.locator('#pendientes li').count(), d.pendientes.length)
  if (d.propuesta) assert.ok((await pagina.textContent('#propuesta')).includes(String(d.propuesta.cantidad)))
  assert.equal(await pagina.isVisible('#notificacion'), false)
  assert.equal(await pagina.locator('#cliente,#guion,#reset,#approve').count(), 0)
  for (const [width, height] of [[1440,810],[1280,720],[1024,768],[680,900],[640,720],[390,844],[360,800]]) {
    await pagina.setViewportSize({width,height})
    const [ancho, alto] = await pagina.evaluate(() => [
      document.documentElement.scrollWidth-innerWidth, document.documentElement.scrollHeight-innerHeight
    ])
    assert.ok(ancho <= 1, 'Desborde horizontal en ' + width)
    await pagina.screenshot({path:fileURLToPath(new URL('directo-' + width + '.png', salida)), fullPage:true})
    console.log(width, height, 'exceso vertical', alto)
    if (width >= 1024) assert.ok(alto <= 1, 'Desborde del proyector')
  }
  await pagina.click('#detalle')
  assert.equal(await pagina.locator('#materiales tr').count(), d.materiales.length)
  await pagina.keyboard.press('Escape')
  const siguiente = await (await esperar()).json()
  assert.ok(Date.parse(siguiente.lectura) > Date.parse(d.lectura))
  await pagina.route('**/api/panel', ruta => ruta.abort())
  await pagina.click('#actualizar')
  await pagina.waitForSelector('#error')
  assert.equal(await pagina.isVisible('#panel'), false)
  await pagina.unroute('**/api/panel')
  await pagina.waitForSelector('#panel')
  assert.equal(await pagina.isVisible('#error'), false)
  assert.deepEqual(errores, [])
  console.log('Lectura de Supabase, sondeo, interrupción y recuperación OK')
} finally {
  await navegador.close()
}
