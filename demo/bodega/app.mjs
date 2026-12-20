import { evento, local, servidor } from './adaptador.mjs'
import { disponible } from './modelo.mjs'

const $ = id => document.getElementById(id)
const texto = (id, valor) => { $(id).textContent = valor }
const ver = (id, mostrar) => { $(id).hidden = !mostrar }
const portatil = globalThis.ENSAYO_PORTATIL
const params = new URLSearchParams(location.search)
const remoto = !portatil && params.get('modo') === 'servidor'
const fases = { oferta: 'Oferta', aprobada: 'OK de bodega', confirmada: 'Confirmada',
  recibida: 'Recibida', corregir: 'En corrección', escalada: 'Escalada' }
let adaptador, estado, ocupado = false, abierto = false
const formato = (fecha, opciones) => new Intl.DateTimeFormat('es-CL',
  { timeZone: estado.contexto.zona, ...opciones }).format(new Date(fecha))
const hora = fecha => formato(fecha, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dia = fecha => formato(fecha, { day: 'numeric', month: 'short' }).replace('.', '')
const turno = oferta => oferta.cantidad + ' placas a las ' + hora(oferta.llegada)

async function conectar() {
  if (!remoto) return local(portatil ? async () => structuredClone(portatil) : undefined)
  const api = new URL(params.get('api') || '/api', location.origin)
  if (api.origin !== location.origin && !['127.0.0.1', 'localhost'].includes(api.hostname)) {
    throw new Error('Usa el mismo origen o una API local de pruebas.')
  }
  if (api.username || api.password || api.search || api.hash || !['http:', 'https:'].includes(api.protocol)) {
    throw new Error('Dirección de API inválida.')
  }
  const r = await fetch('./caso.json', { credentials: 'omit', cache: 'no-store' })
  if (!r.ok) throw new Error('No se pudo identificar el caso de ejemplo.')
  return servidor(api.href.replace(/\/$/, ''), (await r.json()).caso)
}

async function ejecutar(operacion) {
  if (ocupado) return
  ocupado = true
  document.body.setAttribute('aria-busy', 'true')
  ver('error', false)
  try {
    const siguiente = await operacion()
    if (remoto && estado && siguiente.revision < estado.revision) throw new Error('El servidor devolvió una revisión anterior.')
    estado = siguiente
    pintar()
  } catch (error) {
    texto('error', (remoto ? 'Servidor de prueba. ' : 'Ensayo local. ') + error.message +
      (remoto ? ' Actualiza antes de volver a decidir.' : ' Revisa los datos y reinicia.'))
    ver('error', true)
    if (remoto) for (const id of ['approve','correct']) ver(id, false)
    $('error').scrollIntoView({ block: 'nearest' })
  } finally {
    ocupado = false
    document.body.setAttribute('aria-busy', 'false')
    ver('carga', false)
    ver('reset', abierto || !estado || !$('error').hidden)
  }
}

function enviar(tipo, datos = {}, revision) {
  const e = evento(estado, tipo, datos, revision)
  return ejecutar(() => adaptador.enviar(e))
}

function opciones(id, lista, etiqueta, elegido, activar, permitir) {
  $(id).replaceChildren(...lista.map(item => {
    const boton = document.createElement('button')
    boton.textContent = etiqueta(item)
    boton.setAttribute('aria-pressed', elegido(item))
    boton.disabled = !permitir
    boton.onclick = () => { if (!elegido(item)) activar(item) }
    return boton
  }))
}

function historial(c) {
  const entradas = c.historial.map((e, i) => {
    const d = e.datos
    let titulo, detalle
    if (e.ignorado) {
      titulo = 'Respuesta tardía'
      detalle = 'Se ignoró la revisión ' + e.revision + '. Se conserva el último compromiso válido.'
    } else if (remoto && typeof e.detalle === 'string' && e.detalle) {
      titulo = e.titulo || 'Actualización'
      detalle = e.detalle
    } else {
      switch (e.tipo) {
        case 'programa':
          titulo = 'Cambio de programa'
          detalle = 'Terreno fija el inicio para el ' + dia(d.inicio) + ' a las ' + hora(d.inicio) + '.'
          break
        case 'oferta':
          titulo = i ? 'Nueva oferta' : 'Oferta del proveedor'
          detalle = c.proveedor + ' ofrece ' + turno(d) + '.'
          break
        case 'aprobacion':
          titulo = 'OK de bodega'
          detalle = 'Bodega aprueba ' + turno(d) + '. Falta confirmación del proveedor.'
          break
        case 'correccion':
          titulo = 'Corrección solicitada'
          detalle = 'Bodega pide ' + turno(d) + '. Falta una nueva oferta.'
          break
        case 'confirmacion':
          titulo = 'Proveedor confirma'
          detalle = c.proveedor + ' confirma ' + turno(d) + '. El stock sigue igual.'
          break
        case 'recepcion':
          titulo = 'Recepción conforme'
          detalle = d.guia + ' · Bodega acepta ' + d.cantidad + ' placas y las reserva para ' + c.frente + '.'
          break
        case 'silencio':
          titulo = 'Sin respuesta'
          detalle = 'Se deriva a Compras. El compromiso vigente se conserva.'
          break
        default: titulo = 'Actualización'; detalle = e.tipo
      }
    }
    if (e.ok_caducado) detalle += ' Caducó el OK anterior.'
    const fila = document.createElement('li')
    const indice = document.createElement('span')
    indice.textContent = String(i + 1).padStart(2, '0')
    const nombre = document.createElement('b')
    nombre.textContent = titulo
    const descripcion = document.createElement('p')
    descripcion.textContent = detalle
    if (e.ignorado || e.ok_caducado) descripcion.className = 'atencion'
    fila.append(indice, nombre, descripcion)
    return fila
  })
  $('history').replaceChildren(...entradas.reverse())
}

function pintar() {
  const c = estado
  const ctx = c.contexto
  const [oc, partida] = c.caso.split('/')
  const { utiles, a_tiempo, faltan, saldo } = c.cobertura
  const puede = tipo => c.acciones.includes(tipo)
  const plazo = c.plazo_aviso_horas === null ? 'Falta validar los turnos de descarga y el plazo de aviso del proveedor.' :
    'Aviso de ' + c.plazo_aviso_horas + ' h. Falta validar los turnos de descarga.'
  const supuesto = 'Recepción y traslado estimados en ' + ctx.minutos_hasta_uso + ' min.'
  const fecha = dia(c.inicio)
  const anio = formato(c.inicio, { year: 'numeric' })
  const inicio = hora(c.inicio)
  ver('bienvenida', !abierto)
  ver('panel', abierto)
  if (!abierto) {
    const [obra, ...zonas] = c.obra.split(' · ')
    texto('nombre', obra)
    if (zonas.length) {
      const zona = document.createElement('span')
      zona.textContent = zonas.join(' · ')
      $('nombre').append(zona)
    }
    texto('ubicacion', oc + '  /  ' + partida + '  /  ' + c.frente)
    texto('responsable', ctx.responsable)
    texto('programa', ctx.partida + ' · ' + fecha + ' ' + anio + ' · ' + inicio)
    texto('existencias', c.aceptadas + ' placas aceptadas · ' + utiles + ' útiles para ' + c.frente)
    texto('contactos', ctx.contratista + ' (terreno) y ' + c.proveedor + ' (proveedor)')
    texto('validar', plazo + ' ' + supuesto)
    return
  }
  texto('obra', c.obra)
  texto('oc', oc)
  texto('partida', ctx.partida + ' · ' + c.frente)
  texto('material', partida + '  /  ' + ctx.contratista + '  /  ' + c.material)
  texto('fecha', 'Inicio · ' + fecha + ' ' + anio)
  opciones('start', remoto ? [c.inicio] : ctx.inicios, hora, h => h === c.inicio,
    h => enviar('programa', { inicio: h }), !remoto && puede('programa'))
  texto('hora', inicio + ' h')
  texto('title', faltan ? 'Faltan ' + faltan + ' placas' : c.recepcion ? 'Material disponible' : 'Cobertura prevista')
  texto('resumen-movil', inicio + ' · ' + $('title').textContent)
  $('risk').classList.toggle('ok', faltan === 0)
  const acuerdo = c.compromiso
  texto('explain', c.recepcion ? 'Bodega ya verificó y reservó el material recibido.' :
    acuerdo ? (a_tiempo ? 'La entrega confirmada cubre ' + a_tiempo + ' placas. Aún no se han recibido.' :
      'La entrega confirmada a las ' + hora(acuerdo.llegada) + ' llega tarde para este inicio.') :
      'La oferta del proveedor aún no cuenta para cubrir la partida.')
  const cubiertas = c.necesarias - faltan
  texto('total', cubiertas + ' de ' + c.necesarias + ' placas cubiertas')
  texto('porcentaje', (cubiertas / c.necesarias * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' %')
  for (const [id, n] of [['stock', Math.min(utiles, c.necesarias)], ['promesa', Math.max(0, cubiertas - utiles)], ['falta', faltan]]) {
    $(id).style.width = n / c.necesarias * 100 + '%'
  }
  texto('reserved', utiles)
  texto('confirmed', a_tiempo)
  texto('missing', faltan)
  texto('balance', c.aceptadas + ' de ' + c.orden + ' aceptadas · ' + saldo + ' pendientes')
  texto('fact', c.reservadas_otro_frente + ' reservadas para ' + ctx.otro_frente + ' y ' + c.reservadas_este_frente + ' para ' + c.frente + '.')
  texto('committed', acuerdo ? dia(acuerdo.llegada) + ' · ' + turno(acuerdo) +
    (c.recepcion ? ' · Recibidas con ' + c.recepcion.guia : ' · Sin recibir') : 'Sin entrega confirmada por el proveedor.')
  texto('state', fases[c.fase])
  texto('proveedor', c.proveedor)
  texto('origen', remoto ? 'Servidor' : 'Simulación')
  texto('quote', turno(c.oferta))
  texto('disponible', dia(c.oferta.llegada) + ' · ' + (c.recepcion ? 'Recepción registrada' :
    'Listas en obra a las ' + hora(disponible(c.oferta, ctx.minutos_hasta_uso)) + ' (estimado)'))
  ver('alternativas', !remoto && puede('oferta'))
  if (!remoto) opciones('offers', ctx.ofertas, o => o.cantidad + ' a las ' + hora(o.llegada),
    o => !['corregir','escalada'].includes(c.fase) && o.cantidad === c.oferta.cantidad && o.llegada === c.oferta.llegada,
    o => enviar('oferta', o), puede('oferta'))
  texto('action', c.siguiente)
  ver('edicion', false)
  ver('decidir', true)
  const ultimo = c.historial.at(-1)
  const aviso = ultimo?.ignorado ? 'Respuesta tardía ignorada. Se mantiene la decisión vigente.' :
    ultimo?.ok_caducado ? 'Caducó el OK anterior.' : ''
  texto('cambio', aviso)
  ver('cambio', !!aviso)
  ver('approve', puede('aprobacion'))
  ver('correct', puede('correccion'))
  $('correct').classList.toggle('principal', !puede('aprobacion') && !puede('confirmacion'))
  ver('confirm', !remoto && puede('confirmacion'))
  ver('receive', !remoto && puede('recepcion'))
  ver('silencio', puede('silencio'))
  ver('pruebas', !remoto && !c.recepcion && (c.revision > 1 || puede('silencio')))
  ver('tardia', c.revision > 1)
  texto('revision', 'Revisión ' + c.revision)
  historial(c)
  texto('supuestos', ctx.guia + ' · ' + (c.aceptadas - (c.recepcion?.cantidad || 0) + ctx.rechazadas) +
    ' placas recibidas inicialmente y ' + ctx.rechazadas + ' rechazadas. ' + supuesto +
    ' ' + plazo + ' Terreno decide si la partida puede empezar.')
}

$('abrir').onclick = () => {
  abierto = true
  pintar()
  ver('reset', true)
  $('partida').focus({ preventScroll: true })
  window.scrollTo(0, 0)
}
$('approve').onclick = () => enviar('aprobacion', estado.oferta)
$('correct').onclick = () => {
  const { ofertas } = estado.contexto
  $('pedido').replaceChildren(...ofertas.flatMap((p, i) =>
    p.cantidad === estado.oferta.cantidad && p.llegada === estado.oferta.llegada
      ? [] : [new Option(dia(p.llegada) + ' · ' + turno(p), String(i))]))
  ver('decidir', false)
  ver('edicion', true)
  $('pedido').focus()
}
$('cancelar').onclick = () => {
  ver('edicion', false)
  ver('decidir', true)
  $('correct').focus()
}
$('edicion').onsubmit = e => {
  e.preventDefault()
  enviar('correccion', estado.contexto.ofertas[Number($('pedido').value)])
}
$('confirm').onclick = () => enviar('confirmacion', estado.oferta)
$('receive').onclick = () => enviar('recepcion', { ...estado.compromiso, guia: 'SIM-' + estado.revision })
$('silencio').onclick = () => enviar('silencio')
$('tardia').onclick = () => {
  const anterior = estado.historial.findLast(e => e.tipo === 'aprobacion' && e.revision < estado.revision - 1)
  enviar('confirmacion', anterior?.datos ?? estado.oferta, anterior ? anterior.revision + 1 : estado.revision - 1)
}
$('reset').onclick = () => {
  if (!remoto) {
    $('pruebas').open = false
    document.querySelector('.supuestos').open = false
    window.scrollTo(0, 0)
  }
  cargar()
}
function cargar() {
  ejecutar(async () => {
    adaptador ??= await conectar()
    return adaptador.leer()
  })
}
if (remoto) {
  texto('modo', 'Servidor de prueba')
  $('modo').classList.add('remoto')
  texto('usar', 'Abrir obra del servidor')
  texto('reset-label', 'Actualizar')
}
texto('pie', remoto ? 'Datos ficticios · Actualiza para ver las respuestas del servidor.' :
  'Datos ficticios · Sin envíos · Los cambios se descartan al recargar.')
cargar()
