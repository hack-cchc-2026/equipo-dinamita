import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { avisoNuevo, ordenarInventario, plural, quienRegistro, registroNuevo, resumenInventario,
  resumenSemanal, textoPendiente, textoRegistro } from './panel.mjs'
import { crearDirecto } from './directo.mjs'

const estado = { caso: { id: 'prueba' }, propuesta: null, pendientes: [] }
const solicitud = { id: 'a', tipo: 'solicitud', cantidad: 5, version: 1, del_agente: true }

test('Una propuesta previa o una recarga no dispara el aviso de Dani', () => {
  const actual = { ...estado, propuesta: solicitud }
  assert.equal(avisoNuevo(null, actual), '')
  assert.equal(avisoNuevo(actual, structuredClone(actual)), '')
  assert.match(avisoNuevo(estado, actual), /^Dani · .*5 planchas.*v1/)
  assert.equal(avisoNuevo(actual, { ...actual, caso:{id:'otro'} }), '')
})

test('La bandeja identifica tareas nuevas sin atribuir decisiones ajenas a Dani', () => {
  for (const cambio of [{ del_agente: false }, {tipo:'contraoferta'}]) {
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

test('La ronda ordena contactos por criticidad y holgura y mantiene las respuestas separadas', () => {
  const filas = [
    { oc:'B', estado:'pendiente', holgura:4 },
    { oc:'A', estado:'pendiente', holgura:0 },
    { oc:'C', estado:'confirmada', holgura:0 },
    { oc:'D', estado:'reagendada', holgura:2 },
    { oc:'E', estado:'contraoferta', holgura:0 }
  ]
  const { pendientes, cuentas } = resumenSemanal(filas)
  assert.deepEqual(pendientes.map(f=>f.oc),['A','B'])
  assert.equal(cuentas.get('confirmada'),1)
  assert.equal(cuentas.get('reagendada'),1)
  assert.equal(cuentas.get('pendiente'),2)
  assert.equal(cuentas.get('contraoferta'),1)
  assert.equal(resumenSemanal([]).pendientes.length,0)
})

test('Una solicitud de compra, un cambio del proveedor y una OC emitida son hechos distintos', () => {
  const inicial = { ...estado, ronda: [{ oc:'A',estado:'pendiente' }] }
  const borrador = { ...inicial, borrador:{id:1,estado:'propuesta'} }
  const compra = { ...borrador, compra:{codigo:'OC-A'} }
  assert.equal(avisoNuevo(inicial,borrador),'Cemento · Propuesta')
  assert.equal(avisoNuevo(borrador,compra),'Orden emitida · OC-A')
  assert.equal(avisoNuevo(compra,compra),'')
  assert.match(avisoNuevo(compra, {...compra,ronda:[{oc:'A',estado:'contraoferta'}]}),/Contraoferta/)
})

test('Cada registro nuevo del agente se anuncia una vez, con su canal o su rechazo', () => {
  const base = { caso:{id:'C'}, pendientes:[], actividad:[] }
  const ok = { id:7, caso:'C', oc:'OC-1', aceptado:true, canal:'telefono', tipo:'aprobacion', mensaje:'Luis Vera (bodega) aprobó la propuesta v1.' }
  const con = { ...base, actividad:[ok] }
  assert.equal(avisoNuevo(base, con), 'OC-1 · Teléfono · Luis Vera (bodega) aprobó la propuesta v1')
  assert.equal(avisoNuevo(con, structuredClone(con)), '')
  assert.equal(avisoNuevo(null, con), '')
  // Un servidor anterior no envía el registro: la primera lectura con registro no es novedad.
  assert.equal(registroNuevo({ caso:{id:'C'}, pendientes:[] }, con), null)
  const rechazo = { id:8, caso:'C', oc:'OC-1', aceptado:false, codigo:'sin_aprobacion_vigente', canal:null, tipo:'confirmacion', mensaje:'La v2 no tiene aprobación vigente.' }
  assert.equal(avisoNuevo(con, { ...base, actividad:[rechazo, ok] }), 'OC-1 · No registrado · La v2 no tiene aprobación vigente')
  assert.equal(textoRegistro({ id:9, caso:null, oc:null, aceptado:true, canal:'whatsapp', tipo:'programa', mensaje:null }), 'WhatsApp · Programa')
  // Tras un reinicio el registro queda con menos filas pero no retrocede: no hay aviso falso.
  assert.equal(avisoNuevo({ ...base, actividad:[rechazo, ok] }, con), '')
})

test('El inventario muestra primero lo que falta y resume cuántos materiales tienen faltante', () => {
  const items = [
    { sku:'CEM-25', descripcion:'Cemento en saco de 25 kg', faltan:0 },
    { sku:'YC-ST15', descripcion:'Plancha yeso-cartón ST', faltan:244 },
    { sku:'AC-B12', descripcion:'Barras de acero 12 mm', faltan:0 },
    { sku:'YC-RH15', descripcion:'Plancha yeso-cartón RH', faltan:92 }
  ]
  assert.deepEqual(ordenarInventario(items).map(i => i.sku), ['YC-RH15','YC-ST15','AC-B12','CEM-25'])
  assert.equal(items[0].sku, 'CEM-25')
  assert.equal(resumenInventario(items), '4 materiales · 2 con faltante')
  assert.equal(resumenInventario([]), '0 materiales · 0 con faltante')
  assert.deepEqual([plural(18,'plancha'), plural(1,'plancha'), plural(3,'unidad'), plural(5,'un')], ['planchas','plancha','unidades','un'])
})

test('Cada pendiente dice quién, qué, en qué OC y por qué, con los rótulos de la bandeja', () => {
  assert.deepEqual(textoPendiente({ accion:'aprobar', rol:'bodega', oc:'OC-1795', propuesta_version:2, desfase:'aprobacion_caducada' }),
    { quien:'Bodega', que:'Aprobar propuesta v2', detalle:'OC-1795 · Aprobación caducada' })
  assert.deepEqual(textoPendiente({ accion:'proponer', rol:'oficina_tecnica', oc:'OC-1852', propuesta_version:null, desfase:'revision_equivocada' }),
    { quien:'Oficina técnica', que:'Preparar propuesta', detalle:'OC-1852 · Revisión incorrecta' })
})

test('El registro nombra a quien actuó solo si la frase del motor no lo dice', () => {
  assert.equal(quienRegistro({ persona:'Luis Vera', persona_rol:'bodega', mensaje:'Luis Vera (bodega) aprobó la propuesta v1.' }), '')
  assert.equal(quienRegistro({ persona:'Luis Vera', persona_rol:'bodega', mensaje:'La v2 no tiene aprobación vigente.' }), 'Luis Vera · bodega')
  assert.equal(quienRegistro({ persona:'Paula Méndez', persona_rol:'oficina_tecnica', mensaje:null }), 'Paula Méndez · oficina técnica')
  assert.equal(quienRegistro({ persona:null, mensaje:'x' }), '')
})
