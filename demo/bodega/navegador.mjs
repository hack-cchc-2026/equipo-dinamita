import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { crearServidor } from './abrir.mjs'
import { crearEquipo } from './equipo.mjs'
import { iniciar, aplicar } from './modelo.mjs'

const salida = new URL('output/', import.meta.url)
await mkdir(salida, { recursive: true })
const browser = await chromium.launch({ channel: process.env.NAVEGADOR || 'chrome', headless: true })
const server = crearServidor().listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port + '/ensayo.html'
const errores = []
const tomar = (page, archivo) => page.screenshot({ path: fileURLToPath(new URL(archivo + '.png', salida)), fullPage: true })
const leer = async f => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'))

async function pantalla(page) {
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(ancho <= 1, 'Desborde horizontal: ' + ancho)
}
async function recorrido(nombre, viewport, destino) {
  const page = await browser.newPage({ viewport, locale: 'es-CL', isMobile: viewport.width < 600, hasTouch: viewport.width < 600 })
  page.setDefaultTimeout(4000)
  page.on('pageerror', e => errores.push(e.message))
  page.on('request', r => {
    if (!r.url().startsWith(destino.startsWith('file:') ? 'file:' : new URL(url).origin)) errores.push('Solicitud externa')
  })
  const click = selector => page.locator(selector).click()
  const contiene = async (selector, contenido) => {
    const s = await page.locator(selector).textContent()
    assert.ok(s.includes(contenido), selector + ' esperaba «' + contenido + '», obtuvo «' + s + '»')
  }
  const inicio = h => page.locator('#start button').filter({ hasText: h }).click()
  const oferta = t => page.locator('#offers button').filter({ hasText: t }).click()
  const falta = async n => {
    assert.equal(await page.locator('#missing').textContent(), String(n))
    await contiene('#balance', '75 de 100')
    await pantalla(page)
  }
  await page.goto(destino)
  await page.waitForSelector('#abrir')
  await pantalla(page)
  await tomar(page, nombre + '-obra')
  await click('#abrir')
  await falta(25)
  await tomar(page, nombre + '-inicio')
  await inicio('12:00')
  await falta(25)
  await click('#approve')
  await falta(25)
  await click('#confirm')
  await falta(10)
  await inicio('08:00')
  await falta(25)
  await click('#presentar')
  await contiene('#antes strong', '10')
  await contiene('#ahora strong', '25')
  await contiene('#diferencia', '15 placas más')
  await contiene('#etapas', 'Fuera de plazo')
  await contiene('#resumen-agente', 'Cambio de horario detectado')
  await pantalla(page)
  await tomar(page, nombre + '-comparacion')
  await click('#presentar')
  await contiene('#committed', '15 placas a las 10:00')
  await oferta('25 a las 07:00')
  await click('#approve')
  await oferta('15 a las 07:00')
  await contiene('#history', 'Caducó el OK anterior')
  await contiene('#cambio', 'Caducó el OK anterior')
  assert.equal(await page.locator('#confirm').isVisible(), false)
  await falta(25)
  await click('#pruebas summary')
  await click('#tardia')
  await contiene('#history', 'Respuesta tardía')
  await contiene('#committed', '10:00')
  await falta(25)
  await click('#pruebas summary')
  await click('#approve')
  await click('#confirm')
  await falta(10)
  await contiene('#committed', '15 placas a las 07:00')
  await tomar(page, nombre + '-decision')
  await click('#receive')
  await contiene('#balance', '90 de 100')
  await contiene('#confirmed', '0')
  await contiene('#history', 'Recepción conforme')
  await contiene('#missing', '10')
  await click('#reset')
  await click('.registro summary')
  await page.waitForSelector('#history li:only-child')
  await falta(25)
  await contiene('#hora', '08:00')
  await click('#correct')
  await click('#cancelar')
  await contiene('#state', 'Oferta')
  await click('#correct')
  await click('#edicion button[type=submit]')
  await contiene('#state', 'En corrección')
  await contiene('#history', 'Bodega pide 25 placas a las 07:00')
  await oferta('25 a las 07:00')
  await click('#approve')
  await click('#pruebas summary')
  await click('#silencio')
  await contiene('#action', 'Compras')
  await falta(25)
  await page.reload()
  await click('#abrir')
  await falta(25)
  await oferta('25 a las 07:00')
  await click('#approve')
  await click('#confirm')
  await falta(0)
  await click('#receive')
  await contiene('#balance', '100 de 100')
  await contiene('#missing', '0')
  await pantalla(page)
  await click('#presentar')
  await click('#iniciar-guion')
  await contiene('#numero-paso', 'Paso 1 de 8')
  await page.keyboard.press('ArrowRight')
  await contiene('#diferencia', '15 placas más')
  await page.keyboard.press('ArrowLeft')
  await contiene('#numero-paso', 'Paso 1 de 8')
  await click('#terminar')
  await page.keyboard.press('Escape')
  await contiene('#balance', '100 de 100')
  await page.close()
  console.log(nombre + ' ' + viewport.width + '×' + viewport.height + ' · recorrido y reinicio OK')
}

async function probarServidor() {
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  page.on('pageerror', e => errores.push(e.message))
  let c = iniciar(await leer('caso.json'), await leer('simulacion.json'))
  c = aplicar(c, { id: 'programa-2', caso: c.caso, revision: 1, rol: 'terreno', tipo: 'programa', datos: { inicio: c.contexto.inicios[0] } })
  const enviados = []
  let fallo = false
  // Mismos recursos estáticos que admite el puente de Carlos. Los datos son ficticios.
  await page.route('**/*', ruta => {
    const nombre = new URL(ruta.request().url()).pathname.slice(1)
    if (nombre === 'caso.json') return ruta.fulfill({ json: { simulado: true, caso: c.caso } })
    const tipo = { 'ensayo.html': 'text/html', 'app.mjs': 'text/javascript', 'estilos.css': 'text/css' }[nombre]
    if (!tipo) return ruta.fulfill({ status: 404 })
    return ruta.fulfill({ path: fileURLToPath(new URL('puente/' + nombre, salida)), contentType: tipo + '; charset=utf-8' })
  })
  await page.route('**/api/**', async ruta => {
    if (fallo) return ruta.fulfill({ status: 409 })
    const req = ruta.request()
    if (req.method() === 'POST') {
      enviados.push(req.postDataJSON())
      c = aplicar(c, enviados.at(-1))
    }
    await ruta.fulfill({ json: { ...c, contexto: { ...c.contexto, motor: { aplicado: true } },
      siguiente: 'Validar con el equipo del servidor.' } })
  })
  await page.goto(url + '?modo=servidor')
  await page.click('#abrir')
  assert.match(await page.textContent('#modo'), /Servidor/)
  await page.click('#presentar')
  assert.equal(await page.locator('#cliente').count(), 0)
  await page.click('#presentar')
  assert.equal(enviados.length, 0)
  assert.equal(await page.locator('#offers').isVisible(), false)
  await page.click('#correct')
  assert.match(await page.textContent('#edicion'), /Rechazar y derivar a Compras/)
  await page.waitForResponse(r => r.url().includes('/api/caso?'))
  assert.equal(await page.isVisible('#edicion'), true, 'Una lectura idéntica conserva el borrador')
  await page.click('#cancelar')
  await page.click('#approve')
  await page.locator('#state').getByText('OK de bodega', { exact: true }).waitFor()
  assert.equal(enviados.length, 1)
  assert.equal(enviados[0].revision, 2)
  assert.equal(enviados[0].rol, 'bodega')
  assert.equal(await page.locator('#confirm').isVisible(), false)
  c = aplicar(c, { id: 'respuesta', caso: c.caso, revision: c.revision, rol: 'proveedor', tipo: 'confirmacion', datos: c.oferta })
  await page.locator('#state').getByText('Confirmada').waitFor()
  assert.equal(await page.textContent('#action'), 'Validar con el equipo del servidor.')
  assert.equal(await page.textContent('#missing'), '10')
  fallo = true
  await page.click('#reset')
  await page.locator('#error').waitFor()
  assert.match(await page.textContent('#error'), /Revisión vencida/)
  assert.equal(await page.textContent('#missing'), '10')
  assert.equal(enviados.length, 1)
  fallo = false
  await page.locator('#error').waitFor({state:'hidden'})
  assert.equal(await page.textContent('#conexion'), 'Sincronizado')
  const vigente = c
  c = iniciar(await leer('caso.json'), await leer('simulacion.json'))
  await page.locator('#error').waitFor()
  assert.equal(await page.textContent('#missing'), '10')
  assert.equal(await page.isVisible('#approve'), false)
  c = vigente
  await page.click('#reset')
  await page.locator('#error').waitFor({state:'hidden'})
  await page.close()
  console.log('Adaptador HTTP con respuestas simuladas en el navegador · OK')
}

async function probarGuion(destino, width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => errores.push(e.message))
  await page.goto(destino + '?guion=1')
  await page.waitForSelector('#guion')
  if (width === 1280) {
    await page.clock.install()
    await page.click('#auto')
    await page.clock.fastForward(10001)
    assert.equal(await page.textContent('#numero-paso'), 'Paso 2 de 8')
    await page.click('#auto')
    await page.clock.fastForward(11000)
    assert.equal(await page.getAttribute('#auto', 'aria-pressed'), 'false')
    assert.equal(await page.textContent('#numero-paso'), 'Paso 2 de 8')
    await page.click('#anterior')
  }
  if (width === 1440 && await page.isVisible('#pantalla')) {
    await page.click('#pantalla')
    await page.waitForFunction(() => !!document.fullscreenElement)
    await page.click('#pantalla')
    await page.waitForFunction(() => !document.fullscreenElement)
  }
  const fotos = { 1:'01-inicio-12', 2:'02-inicio-08', 5:'03-contraoferta', 7:'04-acuerdo-parcial' }
  for (let paso = 1; paso <= 8; paso++) {
    assert.equal(await page.textContent('#numero-paso'), 'Paso ' + paso + ' de 8')
    assert.equal(await page.textContent('#ahora strong'), paso === 1 || paso >= 7 ? '10' : '25')
    assert.equal(await page.textContent('#antes strong'), paso === 1 || paso >= 7 ? '25' : '10')
    assert.equal(await page.isVisible('#approve'), false)
    assert.equal(await page.locator('#cliente').count(), 0)
    assert.match(await page.textContent('#modo'), /Simulación local/)
    assert.ok((await page.textContent('#balance')).includes(paso === 8 ? '90 de' : '75 de'))
    if (paso === 5) assert.match(await page.textContent('#cambio'), /Caducó/)
    await pantalla(page)
    const alto = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    if (width >= 1024) assert.ok(alto <= 1, 'Se corta el proyector en ' + width + ', paso ' + paso + ', exceso ' + alto)
    if (width === 1440 && fotos[paso]) await tomar(page, fotos[paso])
    if (width === 1440 && [4,8].includes(paso)) await tomar(page, 'paso-' + paso)
    if (paso === 2) await tomar(page, 'guion-' + width)
    await page.click('#siguiente')
  }
  assert.equal(await page.textContent('#numero-paso'), 'Paso 1 de 8')
  if (width === 1280) {
    await page.click('#auto')
    for (let paso = 2; paso <= 8; paso++) {
      await page.clock.fastForward(10000)
      assert.equal(await page.textContent('#numero-paso'), 'Paso ' + paso + ' de 8')
    }
    await page.clock.fastForward(10000)
    assert.equal(await page.getAttribute('#auto', 'aria-pressed'), 'false')
    assert.equal(await page.textContent('#numero-paso'), 'Paso 8 de 8')
  }
  await page.click('#reset')
  await page.waitForSelector('#guion', { state: 'hidden' })
  assert.equal(await page.textContent('#ahora strong'), '25')
  await page.close()
  console.log('Presentación guiada ' + width + '×' + height + ' · 8 pasos OK')
}

async function probarEquipo() {
  const s = (await crearEquipo()).listen(0, '127.0.0.1')
  await once(s, 'listening')
  const ruta = 'http://127.0.0.1:' + s.address().port + '/ensayo.html?modo='
  const bodega = await browser.newPage()
  const control = await browser.newPage()
  for (const p of [bodega, control]) {
    p.setDefaultTimeout(6500)
    p.on('pageerror', e => errores.push(e.message))
  }
  const ver = (page, selector, texto) => page.locator(selector).filter({ hasText: texto }).waitFor()
  const oferta = texto => control.locator('#offers button').filter({ hasText: texto }).click()
  try {
    await bodega.goto(ruta + 'servidor&presentar=1')
    await control.goto(ruta + 'control')
    await control.click('#abrir')
    await control.locator('#start button').filter({ hasText: '12:00' }).click()
    await bodega.click('#approve')
    await control.click('#confirm')
    await ver(bodega, '#ahora strong', '10')
    await control.locator('#start button').filter({ hasText: '08:00' }).click()
    await ver(bodega, '#diferencia', '15 placas más')
    await oferta('25 a las 07:00')
    await bodega.click('#approve')
    await ver(control, '#state', 'OK de bodega')
    await oferta('15 a las 07:00')
    await ver(bodega, '#cambio', 'Caducó')
    assert.equal(await control.isVisible('#confirm'), false)
    await bodega.click('#approve')
    await control.click('#confirm')
    await ver(bodega, '#ahora strong', '10')
    await control.click('#receive')
    await ver(bodega, '#impacto', '90 placas')
    await control.click('#reset')
    await ver(bodega, '#ahora strong', '25')
    assert.equal(await bodega.textContent('#antes strong'), '—')
    assert.equal(await bodega.isVisible('#iniciar-guion'), false)
    assert.equal(await control.isVisible('#approve'), false)
    console.log('Dos ventanas y servidor local · programa, contraoferta, OK, confirmación, recepción y reinicio OK')
  } finally {
    await Promise.all([bodega.close(), control.close()])
    s.close()
  }
}

try {
  await probarGuion(url, 1440, 810)
  await probarGuion(url, 1280, 720)
  await probarGuion(url, 1024, 768)
  await probarGuion(new URL('Ensayo.html', salida).href, 390, 844)
  await recorrido('escritorio', { width: 1440, height: 900 }, url)
  await recorrido('movil', { width: 390, height: 844 }, url)
  await recorrido('portatil', { width: 360, height: 800 }, new URL('Ensayo.html', salida).href)
  await probarServidor()
  await probarEquipo()
  assert.deepEqual(errores, [])
} finally {
  await browser.close()
  server.close()
}
