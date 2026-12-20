import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { crearServidor } from './abrir.mjs'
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
  const lamina = async archivo => {
    if (nombre !== 'escritorio') return
    await page.screenshot({ path: fileURLToPath(new URL(archivo + '.png', salida)),
      clip: { x: 0, y: 0, width: 1440, height: 810 } })
  }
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
  await lamina('01-inicio-12')
  await inicio('08:00')
  await falta(25)
  await lamina('02-inicio-08')
  await contiene('#committed', '15 placas a las 10:00')
  await oferta('25 a las 07:00')
  await click('#approve')
  await oferta('15 a las 07:00')
  await contiene('#history', 'Caducó el OK anterior')
  await contiene('#cambio', 'Caducó el OK anterior')
  await lamina('03-contraoferta')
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
  await lamina('04-acuerdo-parcial')
  await tomar(page, nombre + '-decision')
  await click('#receive')
  await contiene('#balance', '90 de 100')
  await contiene('#confirmed', '0')
  await contiene('#history', 'Recepción conforme')
  await contiene('#missing', '10')
  await click('#reset')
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
  await page.route('**/api/**', async ruta => {
    if (fallo) return ruta.fulfill({ status: 409 })
    const req = ruta.request()
    if (req.method() === 'POST') {
      enviados.push(req.postDataJSON())
      c = aplicar(c, enviados.at(-1))
    }
    await ruta.fulfill({ json: { ...c, siguiente: 'Validar con el equipo del servidor.' } })
  })
  await page.goto(url + '?modo=servidor')
  await page.click('#abrir')
  assert.match(await page.textContent('#modo'), /Servidor/)
  assert.equal(await page.locator('#offers').isVisible(), false)
  await page.click('#approve')
  await page.getByText('OK de bodega', { exact: true }).first().waitFor()
  assert.equal(enviados.length, 1)
  assert.equal(enviados[0].revision, 2)
  assert.equal(enviados[0].rol, 'bodega')
  assert.equal(await page.locator('#confirm').isVisible(), false)
  c = aplicar(c, { id: 'respuesta', caso: c.caso, revision: c.revision, rol: 'proveedor', tipo: 'confirmacion', datos: c.oferta })
  await page.click('#reset')
  await page.locator('#state').getByText('Confirmada').waitFor()
  assert.equal(await page.textContent('#action'), 'Validar con el equipo del servidor.')
  assert.equal(await page.textContent('#missing'), '10')
  fallo = true
  await page.click('#reset')
  await page.locator('#error').waitFor()
  assert.match(await page.textContent('#error'), /Revisión vencida/)
  assert.equal(await page.textContent('#missing'), '10')
  assert.equal(enviados.length, 1)
  await page.close()
  console.log('Adaptador HTTP con respuestas simuladas en el navegador · OK')
}

try {
  await recorrido('escritorio', { width: 1440, height: 900 }, url)
  await recorrido('movil', { width: 390, height: 844 }, url)
  await recorrido('portatil', { width: 360, height: 800 }, new URL('Despacho.html', salida).href)
  await probarServidor()
  assert.deepEqual(errores, [])
} finally {
  await browser.close()
  server.close()
}
