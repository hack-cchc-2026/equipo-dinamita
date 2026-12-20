import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { aplicar, iniciar, validarCaso } from './modelo.mjs'
import { evento, local, servidor } from './adaptador.mjs'
import { crearServidor } from './abrir.mjs'

const leer = async f => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'))
const caso = await leer('caso.json')
const config = await leer('simulacion.json')
const base = () => iniciar(caso, config)
const [total, parcial] = config.alternativas
const actuar = (c, tipo, datos = c.oferta) => aplicar(c, evento(c, tipo, datos))
const cambiar = (c, inicio) => actuar(c, 'programa', { inicio })
const mediodia = () => cambiar(base(), config.inicio_alternativo)
const confirmar = c => actuar(actuar(c, 'aprobacion'), 'confirmacion')
const recibir = c => evento(c, 'recepcion', { ...c.compromiso, guia: 'SIM-GD-1' })

test('Ejemplo del issue 1. La oferta o el OK solos no cubren material', () => {
  const c = base()
  assert.equal(c.caso, 'OC-4812/IWP-062')
  assert.deepEqual(c.cobertura, { utiles: 15, a_tiempo: 0, faltan: 25, saldo: 25 })
  assert.equal(c.plazo_aviso_horas, null)
  assert.throws(() => actuar(c, 'aprobacion'), /no permitida/)
  const tarde = mediodia()
  assert.deepEqual(tarde.cobertura, c.cobertura)
  assert.deepEqual(actuar(tarde, 'aprobacion').cobertura, c.cobertura)
  assert.throws(() => actuar(tarde, 'confirmacion'), /no permitida/)
  assert.throws(() => actuar(tarde, 'recepcion'), /no permitida/)
})

test('Cambiar solo el inicio conserva el último acuerdo y el inventario', () => {
  const c = confirmar(mediodia())
  assert.deepEqual(c.cobertura, { utiles: 15, a_tiempo: 15, faltan: 10, saldo: 25 })
  const temprano = cambiar(c, caso.inicio)
  assert.equal(temprano.cobertura.faltan, 25)
  assert.equal(temprano.aceptadas, 75)
  assert.deepEqual(temprano.compromiso, caso.oferta)
  assert.equal(cambiar(temprano, config.inicio_alternativo).cobertura.faltan, 10)
  assert.throws(() => aplicar(temprano, recibir(temprano)), /no permitida/)
})

test('Contraoferta y respuesta tardía. El compromiso solo cambia tras otro OK y confirmación', () => {
  const c = cambiar(confirmar(mediodia()), caso.inicio)
  const aprobada = actuar(actuar(c, 'oferta', total), 'aprobacion')
  const tardia = evento(aprobada, 'confirmacion', total)
  const reducida = actuar(aprobada, 'oferta', parcial)
  assert.equal(reducida.historial.at(-1).ok_caducado, true)
  assert.throws(() => actuar(reducida, 'confirmacion'), /no permitida/)
  const ok = actuar(reducida, 'aprobacion')
  const ignorada = aplicar(ok, tardia)
  assert.equal(ignorada.historial.at(-1).ignorado, true)
  assert.equal(ignorada.revision, ok.revision)
  assert.equal(ignorada.fase, 'aprobada')
  assert.equal(ignorada.cobertura.faltan, 25)
  assert.deepEqual(ignorada.compromiso, caso.oferta)
  assert.throws(() => actuar(ignorada, 'confirmacion', total), /condiciones/)
  const nueva = actuar(ignorada, 'confirmacion')
  assert.deepEqual(nueva.compromiso, parcial)
  assert.equal(nueva.cobertura.faltan, 10)
  assert.equal(nueva.aceptadas, 75)
})

test('La aprobación también caduca si cambia el inicio, la hora de llegada o se pide corregir', () => {
  const c = actuar(mediodia(), 'aprobacion')
  for (const nuevo of [cambiar(c, caso.inicio), actuar(c, 'oferta', parcial), actuar(c, 'correccion', total)]) {
    assert.ok(nuevo.historial.at(-1).ok_caducado)
    assert.equal(nuevo.compromiso, null)
    assert.throws(() => actuar(nuevo, 'confirmacion'), /no permitida/)
  }
  assert.throws(() => actuar(c, 'correccion', c.oferta), /otra cantidad/)
})

test('Silencio del proveedor conserva el acuerdo, retira el OK y deriva a Compras', () => {
  const original = confirmar(mediodia())
  const pendiente = actuar(actuar(original, 'oferta', total), 'aprobacion')
  const c = actuar(pendiente, 'silencio', {})
  assert.equal(c.fase, 'escalada')
  assert.deepEqual(c.compromiso, original.compromiso)
  assert.deepEqual(c.cobertura, original.cobertura)
  assert.match(c.siguiente, /Compras/)
  assert.throws(() => actuar(c, 'confirmacion'), /no permitida/)
})

for (const propuesta of [total, parcial]) {
  test('Confirmación y recepción únicas. Entrega de ' + propuesta.cantidad + ' a las 07:00', () => {
    const ok = actuar(actuar(base(), 'oferta', propuesta), 'aprobacion')
    const mensaje = evento(ok, 'confirmacion', propuesta)
    const c = aplicar(ok, mensaje)
    assert.equal(aplicar(c, mensaje), c)
    assert.equal(c.aceptadas, 75)
    assert.equal(c.cobertura.a_tiempo, propuesta.cantidad)
    assert.equal(c.cobertura.faltan, 25 - propuesta.cantidad)
    assert.throws(() => actuar(c, 'recepcion', { ...propuesta, guia: config.guia }), /guía/)
    const guia = recibir(c)
    const final = aplicar(c, guia)
    assert.equal(aplicar(final, guia), final)
    assert.throws(() => actuar(final, 'recepcion', guia.datos), /no permitida/)
    assert.equal(final.cobertura.a_tiempo, 0)
    assert.equal(final.cobertura.faltan, c.cobertura.faltan)
    assert.equal(final.aceptadas + final.cobertura.saldo, caso.orden)
    assert.equal(final.aceptadas, 75 + propuesta.cantidad)
    assert.equal(final.reservadas_otro_frente, 60)
    assert.deepEqual(final.historial.slice(-3).map(e => e.tipo), ['aprobacion', 'confirmacion', 'recepcion'])
  })
}

test('El margen de traslado es configurable. Un minuto extra deja fuera el turno de las 07:00', () => {
  const c = iniciar(caso, { ...config, minutos_hasta_uso: 61 })
  assert.throws(() => confirmar(actuar(c, 'oferta', total)), /no permitida/)
})

test('Validación de cantidades, reservas, identidad, rol, revisión y modo de ensayo', () => {
  for (const datos of [
    { aceptadas: 110 }, { reservadas_otro_frente: 61 }, { revision: 0 }, { necesarias: -1 },
    { aceptadas: 74.5 }, { oferta: { ...total, cantidad: 26 } }, { inicio: '08:00' }, { frente: '' }
  ]) assert.throws(() => validarCaso({ ...caso, ...datos }))
  assert.throws(() => iniciar({ ...caso, simulado: false }, config), /ficticios/)
  const c = mediodia()
  const e = evento(c, 'aprobacion', c.oferta)
  for (const datos of [{ rol: 'proveedor' }, { id: '' }, { caso: 'otra' }, { revision: 99 }, { tipo: 'inventado' }]) {
    assert.throws(() => aplicar(c, { ...e, ...datos }))
  }
})

test('Dos corridas limpias desde el mismo adaptador y la misma fuente', async () => {
  const fuente = local(async () => [caso, config])
  for (let i = 0; i < 2; i++) {
    let c = await fuente.leer()
    assert.deepEqual(c, base())
    c = await fuente.enviar(evento(c, 'oferta', total))
    c = await fuente.enviar(evento(c, 'aprobacion', total))
    c = await fuente.enviar(evento(c, 'confirmacion', total))
    c = await fuente.enviar(recibir(c))
    assert.equal(c.aceptadas, 100)
  }
  assert.equal(caso.aceptadas, 75)
})

async function escuchar(t, s) {
  s.listen(0, '127.0.0.1')
  await once(s, 'listening')
  t.after(() => s.close())
  return 'http://127.0.0.1:' + s.address().port
}

test('La página local sirve el caso del disco y limita los archivos disponibles', async t => {
  const origen = await escuchar(t, crearServidor())
  assert.deepEqual(await (await fetch(origen + '/caso.json')).json(), caso)
  assert.equal((await fetch(origen + '/ensayo.html')).status, 200)
  for (const path of ['/.env', '/README.md', '/api/eventos', '/demo/obra.json']) {
    assert.equal((await fetch(origen + path)).status, 404)
  }
})

test('Adaptador HTTP. El servidor de prueba decide la proyección, rechaza el modo real y maneja 409', async t => {
  let cuerpo = mediodia()
  let status = 200
  const peticiones = []
  const url = await escuchar(t, createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    peticiones.push([req.method, req.url, raw && JSON.parse(raw)])
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(cuerpo))
  }))
  const fuente = servidor(url + '/api', caso.caso)
  const inicial = await fuente.leer()
  const e = evento(inicial, 'aprobacion', inicial.oferta)
  cuerpo = { ...actuar(inicial, 'aprobacion'), siguiente: 'Decisión del servidor' }
  assert.deepEqual(await fuente.enviar(e), cuerpo)
  assert.deepEqual(peticiones, [['GET', '/api/caso?caso=OC-4812%2FIWP-062', ''], ['POST', '/api/eventos', e]])
  assert.throws(() => fuente.enviar(evento(cuerpo, 'confirmacion', cuerpo.oferta)), /solo se envían/)
  cuerpo.simulado = false
  await assert.rejects(fuente.leer(), /caso de prueba/)
  cuerpo = { ...mediodia(), caso: 'otra/orden' }
  await assert.rejects(fuente.leer(), /caso de prueba/)
  status = 409
  await assert.rejects(fuente.enviar(e), /Revisión vencida/)
})
