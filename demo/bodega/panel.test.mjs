import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { avisoNuevo } from './panel.mjs'
import { crearDirecto } from './directo.mjs'

const estado = { caso: { id: 'prueba' }, propuesta: null, pendientes: [] }
const solicitud = { id: 'a', tipo: 'solicitud', cantidad: 5, version: 1, de_dani: true }

test('Una propuesta previa o una recarga no dispara el aviso de Dani', () => {
  const actual = { ...estado, propuesta: solicitud }
  assert.equal(avisoNuevo(null, actual), '')
  assert.equal(avisoNuevo(actual, structuredClone(actual)), '')
  assert.match(avisoNuevo(estado, actual), /Dani.*5 planchas.*v1/)
  assert.equal(avisoNuevo(actual, { ...actual, caso:{id:'otro'} }), '')
})

test('La bandeja identifica tareas nuevas sin atribuir decisiones ajenas a Dani', () => {
  for (const cambio of [{ de_dani: false }, {tipo:'contraoferta'}]) {
    const actual = { ...estado, propuesta: { ...solicitud, ...cambio } }
    assert.equal(avisoNuevo(estado, actual), '')
  }
  const tarea = { accion_id:'tarea', accion:'aprobar', oc:'OC' }
  const actual = { ...estado, pendientes: [tarea] }
  assert.equal(avisoNuevo(estado, actual), 'Nueva tarea · OC · Aprobar propuesta')
  assert.equal(avisoNuevo(actual, actual), '')
})

test('El servidor de presentación solo acepta lecturas y nunca sirve recursos del ensayo', async t => {
  let consultas = 0
  const s = crearDirecto({ leer: async () => {
    if (++consultas > 1) throw new Error('detalle privado')
    return { lectura: 'prueba' }
  }, cerrar() {} })
  s.listen(0, '127.0.0.1')
  await once(s, 'listening')
  t.after(() => s.close())
  const url = 'http://127.0.0.1:' + s.address().port
  for (const nombre of ['.env','caso.json','simulacion.json','lectura.mjs','panel.sql','api/eventos','app.mjs']) {
    assert.equal((await fetch(url + '/' + nombre)).status, 404)
  }
  const html = await (await fetch(url + '/ensayo.html?guion=1')).text()
  assert.match(html, /panel.mjs/)
  assert.doesNotMatch(html, /app.mjs|caso.json|simulacion.json|burbujas/)
  const api = url + '/api/panel'
  assert.equal((await fetch(api, {method:'POST'})).status, 405)
  assert.equal((await fetch(api, {headers:{Origin:'https://example.org'}})).status, 403)
  assert.equal(consultas, 0)
  const r = await fetch(api)
  assert.equal(r.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await r.json(), {lectura:'prueba'})
  const fallo = await fetch(api)
  assert.equal(fallo.status, 503)
  assert.equal(await fallo.text(), '')
})
