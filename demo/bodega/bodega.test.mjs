import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { aplicar, iniciar, validarCaso } from './modelo.mjs'
import { evento, local, servidor } from './adaptador.mjs'
import { crearServidor } from './abrir.mjs'
import { crearEquipo } from './equipo.mjs'
import { actividad, crearGuion, referencia, vistaDani } from './presentacion.mjs'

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

const horaLocal = fecha => new Date(fecha).toLocaleTimeString('es-CL', {
  timeZone: config.zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})

test('La propuesta y el borrador reflejan la autorización vigente. Solo bodega cambia el stock', () => {
  const guion = crearGuion(base(), horaLocal)
  const copia = structuredClone(guion)
  const vistas = guion.map(({ caso }) => vistaDani(caso, horaLocal))
  assert.deepEqual(vistas[1].opciones.map(o => o.faltan), [25, 0, 10])
  assert.match(vistas[1].mensaje, /25 placas a las 07:00/)
  assert.equal(vistas[1].transporte, 'Llega tarde')
  assert.deepEqual(vistas.map(v => Boolean(v.borrador)), [false, false, false, true, false, true, false, false])
  assert.match(vistas[3].borrador, /25 placas/)
  assert.match(vistas[4].mensaje, /Caducó.*15 placas/)
  assert.match(vistas[5].borrador, /15 placas/)
  assert.equal(vistas[6].stock, '15 de 75 útiles')
  assert.equal(vistas[7].stock, '30 de 90 útiles')
  assert.equal(vistas[7].opciones.length, 0)
  assert.deepEqual(guion, copia)
})

test('La vista del servidor muestra sus datos sin inventar opciones ni escrituras', () => {
  const c = mediodia()
  c.historial.at(-1).detalle = 'Cambio de programa en la obra'
  const v = vistaDani(c, horaLocal, () => '15 dic', true)
  assert.equal(v.cambio, 'Cambio de programa en la obra')
  assert.equal(v.opciones.length, 0)
  assert.match(v.mensaje, /15 placas a las 10:00 del 15 dic/)
  assert.equal(v.borrador, undefined)
})

test('El chat distingue una corrección, el silencio y una respuesta de otra revisión', () => {
  const correccion = actuar(base(), 'correccion', total)
  const silencio = actuar(correccion, 'silencio', {})
  const tardia = aplicar(silencio, evento(silencio, 'confirmacion', total, 1))
  assert.match(vistaDani(correccion, horaLocal).mensaje, /corregir/)
  assert.match(vistaDani(silencio, horaLocal).mensaje, /Compras/)
  assert.match(vistaDani(tardia, horaLocal).mensaje, /tarde/)
  assert.equal(vistaDani(tardia, horaLocal).borrador, undefined)
})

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

test('Antes y después conservan la lectura al mover el inicio sin duplicar el historial', () => {
  const original = confirmar(mediodia())
  const temprano = cambiar(original, caso.inicio)
  assert.equal(temprano.antes.inicio, config.inicio_alternativo)
  assert.equal(temprano.antes.cobertura.faltan, 10)
  assert.equal(temprano.cobertura.faltan, 25)
  assert.equal(temprano.antes.historial, undefined)
  assert.equal(temprano.antes.antes, undefined)
  const acuerdo = confirmar(actuar(temprano, 'oferta', parcial))
  const cierre = aplicar(acuerdo, recibir(acuerdo))
  assert.equal(cierre.antes.aceptadas, 75)
  assert.equal(cierre.aceptadas, 90)
  assert.deepEqual(cierre.antes, acuerdo.antes)
  assert.equal(cierre.antes.inicio, caso.inicio)
  assert.equal(cierre.antes.cobertura.faltan, 25)
  const oferta = cambiar(base(), config.inicio_alternativo)
  assert.equal(oferta.cobertura.faltan, oferta.antes.cobertura.faltan)
})

test('Si faltan revisiones del servidor, no se fabrica una comparación', () => {
  const c = mediodia()
  const { antes, ...sinReferencia } = c
  assert.deepEqual(referencia(base(), sinReferencia, null), antes)
  assert.equal(referencia(null, sinReferencia, null), null)
  assert.equal(referencia(base(), { ...sinReferencia, revision: 8 }, null), null)
  assert.equal(referencia(c, base(), antes), null)
})

test('Los ocho pasos del guion son simulaciones independientes y mantienen las reglas de bodega', () => {
  const c = base()
  const pasos = crearGuion(c, fecha => fecha.slice(11,16))
  assert.deepEqual(pasos.map(p => p.caso.cobertura.faltan), [10,25,25,25,25,25,10,10])
  assert.deepEqual(pasos.map(p => p.caso.aceptadas), [75,75,75,75,75,75,75,90])
  assert.equal(pasos[4].caso.historial.at(-1).ok_caducado, true)
  assert.deepEqual(c, base())
  const etapas = i => actividad(pasos[i].caso, x => x).map(p => p[2])
  assert.equal(etapas(1)[4], 'alerta')
  assert.equal(etapas(3)[4], 'actual')
  assert.equal(etapas(4)[3], 'alerta')
  assert.equal(etapas(6)[5], 'actual')
  assert.ok(etapas(7).every(e => e === 'hecho'))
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

test('El ensayo en dos ventanas separa roles, rechaza decisiones antiguas y reinicia sin reutilizar revisión', async t => {
  const origen = await escuchar(t, await crearEquipo())
  const ruta = '/api/caso?caso=' + encodeURIComponent(caso.caso)
  const leerEstado = async () => (await fetch(origen + ruta)).json()
  const post = (path, e) => fetch(origen + path, {
    method: 'POST', headers: { Origin: origen, 'Content-Type': 'application/json' }, body: JSON.stringify(e)
  })
  const c = await leerEstado()
  const programa = evento(c, 'programa', { inicio: config.inicio_alternativo })
  assert.equal((await post('/api/eventos', programa)).status, 403)
  assert.equal((await post('/simulacion/eventos', programa)).status, 200)
  const tarde = await leerEstado()
  const ok = evento(tarde, 'aprobacion', tarde.oferta)
  assert.equal((await post('/simulacion/eventos', ok)).status, 403)
  assert.equal((await post('/api/eventos', ok)).status, 200)
  assert.equal((await post('/api/eventos', ok)).status, 200)
  assert.equal((await leerEstado()).revision, 3)
  assert.equal((await post('/api/reiniciar', {})).status, 404)
  assert.equal((await post('/simulacion/reiniciar', {})).status, 200)
  assert.equal((await post('/api/eventos', ok)).status, 409)
  const limpio = await leerEstado()
  assert.equal(limpio.revision, 4)
  assert.equal(limpio.antes, null)
  assert.equal(limpio.aceptadas, 75)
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
