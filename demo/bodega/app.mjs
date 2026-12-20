import { evento, local, servidor } from './adaptador.mjs'
import { disponible } from './modelo.mjs'
import { crearGuion, pintarActividad, pintarComparacion, pintarDani, referencia } from './presentacion.mjs'

const $ = id => document.getElementById(id)
const texto = (id, valor) => { $(id).textContent = valor }
const ver = (id, mostrar) => { $(id).hidden = !mostrar }
const portatil = globalThis.ENSAYO_PORTATIL
const params = new URLSearchParams(location.search)
const control = !portatil && params.get('modo') === 'control' && location.hostname === '127.0.0.1'
const remoto = control || (!portatil && params.get('modo') === 'servidor')
const fases = { oferta: 'Oferta', aprobada: 'OK de bodega', confirmada: 'Confirmada',
  recibida: 'Recibida', corregir: 'En corrección', escalada: 'Escalada' }
let adaptador, estado, ocupado = false, abierto = false
let antes = null, baseLocal, pasos, indice = 0, presentando = false
let temporizador, lectura, bloqueado = false
let reproduccion
const formato = (fecha, opciones) => new Intl.DateTimeFormat('es-CL',
  { timeZone: estado.contexto.zona, ...opciones }).format(new Date(fecha))
const hora = fecha => formato(fecha, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dia = fecha => formato(fecha, { day: 'numeric', month: 'short' }).replace('.', '')
const turno = oferta => oferta.cantidad + ' placas a las ' + hora(oferta.llegada)

async function conectar() {
  if (!remoto) return local(portatil ? async () => structuredClone(portatil) : undefined)
  const api = new URL(control ? '/simulacion' : params.get('api') || '/api', location.origin)
  if (api.origin !== location.origin && !['127.0.0.1', 'localhost'].includes(api.hostname)) {
    throw new Error('Usa el mismo origen o una API local de pruebas.')
  }
  if (api.username || api.password || api.search || api.hash || !['http:', 'https:'].includes(api.protocol)) {
    throw new Error('Dirección de API inválida.')
  }
  const r = await fetch('./caso.json', { credentials: 'omit', cache: 'no-store' })
  if (!r.ok) throw new Error('No se pudo identificar el caso de ejemplo.')
  return servidor(control ? '/simulacion' : api.href.replace(/\/$/, ''), (await r.json()).caso, control)
}

function estadoConexion(textoEstado, error = false) {
  if (!remoto) return
  ver('conexion', true)
  texto('conexion', textoEstado)
  $('conexion').classList.toggle('fallo', error)
}

function programarLectura(espera = 2000) {
  clearTimeout(temporizador)
  if (remoto && !document.hidden && !ocupado && !lectura) {
    temporizador = setTimeout(actualizar, espera)
  }
}

function mostrarEstado(nuevo) {
  if (remoto && estado && nuevo.revision < estado.revision) throw new Error('El servidor devolvió una revisión anterior.')
  const cambio = !remoto || bloqueado || JSON.stringify(nuevo) !== JSON.stringify(estado)
  if (cambio) {
    antes = referencia(estado, nuevo, antes)
    estado = nuevo
    if (!remoto && !baseLocal) baseLocal = nuevo
    pintar()
  }
  bloqueado = false
  ver('error', false)
  ver('reset', abierto)
  estadoConexion('Sincronizado')
}

function mostrarError(error) {
  texto('error', (remoto ? 'Servidor de prueba. ' : 'Ensayo local. ') + error.message +
    (remoto ? ' Decisiones en pausa hasta recuperar el estado.' : ' Revisa los datos y reinicia.'))
  ver('error', true)
  ver('reset', true)
  if (remoto) {
    bloqueado = true
    estadoConexion('Sin sincronizar', true)
    for (const id of ['decidir', 'edicion', 'pruebas', 'alternativas']) ver(id, false)
    $('start').inert = true
  }
}

// El sondeo no bloquea los botones ni pisa una corrección en curso si la lectura no cambió.
async function actualizar() {
  if (ocupado || lectura || document.hidden) return
  const peticion = new AbortController()
  lectura = peticion
  try {
    adaptador ??= await conectar()
    const nuevo = await adaptador.leer(peticion.signal)
    if (!peticion.signal.aborted) mostrarEstado(nuevo)
  } catch (error) {
    if (!peticion.signal.aborted) mostrarError(error)
  } finally {
    if (lectura === peticion) {
      lectura = null
      programarLectura()
    }
  }
}

function detenerLectura() {
  clearTimeout(temporizador)
  lectura?.abort()
  lectura = null
}
if (remoto) document.addEventListener('visibilitychange', () => {
  detenerLectura()
  if (!document.hidden) programarLectura(0)
})

async function ejecutar(operacion) {
  if (ocupado) return
  detenerLectura()
  ocupado = true
  document.body.setAttribute('aria-busy', 'true')
  try {
    mostrarEstado(await operacion())
  } catch (error) {
    mostrarError(error)
    $('error').scrollIntoView({ block: 'nearest' })
  } finally {
    ocupado = false
    document.body.setAttribute('aria-busy', 'false')
    ver('carga', false)
    ver('reset', abierto || !estado || !$('error').hidden)
    programarLectura()
  }
}

function enviar(tipo, datos = {}, revision) {
  if (bloqueado || pasos || ocupado || (!estado.acciones.includes(tipo) && !revision)) return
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
    if (remoto && e.titulo && e.detalle) {
      titulo = e.titulo
      detalle = e.detalle
    }
    if (e.ok_caducado) detalle += ' Caducó el OK anterior.'
    const fila = document.createElement('li')
    const indice = document.createElement('span')
    indice.textContent = String(i + 1).padStart(2, '0')
    const nombre = document.createElement('b')
    nombre.textContent = titulo
    const descripcion = document.createElement('p')
    descripcion.textContent = detalle
    const evidencia = document.createElement('small')
    const canal = ['WhatsApp', 'Voz', 'Web', 'ERP'].find(x => x.toLowerCase() === e.canal?.toLowerCase?.())
    const instante = Number.isFinite(Date.parse(e.momento)) ? hora(e.momento) : null
    evidencia.textContent = [instante, e.rol, canal || (remoto ? 'Servidor' : 'Simulación'), 'Rev. ' + e.revision].filter(Boolean).join(' · ')
    nombre.append(evidencia)
    if (e.ignorado || e.ok_caducado) descripcion.className = 'atencion'
    fila.append(indice, nombre, descripcion)
    return fila
  })
  $('history').replaceChildren(...entradas.reverse())
}

function pintar() {
  const c = pasos ? pasos[indice].caso : estado
  document.body.classList.toggle('guiada', !!pasos)
  const ctx = c.contexto
  const [oc, partida] = c.caso.split('/')
  const { utiles, a_tiempo, faltan, saldo } = c.cobertura
  const puede = tipo => !pasos && c.acciones.includes(tipo) &&
    (!remoto || (control ? !['aprobacion', 'correccion'].includes(tipo) : ['aprobacion', 'correccion'].includes(tipo)))
  const plazo = c.plazo_aviso_horas === null ? 'Falta validar los turnos de descarga y el plazo de aviso del proveedor.' :
    'Aviso de ' + c.plazo_aviso_horas + ' h. Falta validar los turnos de descarga.'
  const supuesto = 'Recepción y traslado estimados en ' + ctx.minutos_hasta_uso + ' min.'
  const fecha = dia(c.inicio)
  const anio = formato(c.inicio, { year: 'numeric' })
  const inicio = hora(c.inicio)
  ver('bienvenida', !abierto)
  ver('panel', abierto)
  ver('presentar', abierto)
  ver('ensayar', !remoto && !abierto)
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
    texto('validar', plazo)
    return
  }
  texto('obra', c.obra)
  texto('oc', oc)
  texto('partida', ctx.partida + ' · ' + c.frente)
  texto('material', partida + '  /  ' + ctx.contratista + '  /  ' + c.material)
  texto('fecha', 'Inicio · ' + fecha + ' ' + anio)
  $('start').inert = false
  opciones('start', (remoto && !control) || pasos ? [c.inicio] : ctx.inicios, hora, h => h === c.inicio,
    h => enviar('programa', { inicio: h }), puede('programa'))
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
  texto('balance', (ctx.materiales ? c.aceptadas + ' en bodega' : c.aceptadas + ' de ' + c.orden + ' aceptadas') + ' · ' + saldo + ' pendientes')
  texto('fact', c.reservadas_otro_frente + ' reservadas para ' + ctx.otro_frente + ' · ' + utiles + ' útiles para ' + c.frente + '.')
  texto('committed', acuerdo ? dia(acuerdo.llegada) + ' · ' + turno(acuerdo) +
    (c.recepcion ? ' · Recibidas con ' + c.recepcion.guia : ' · Sin recibir') : 'Sin entrega confirmada por el proveedor.')
  texto('state', fases[c.fase])
  texto('proveedor', c.proveedor)
  texto('origen', remoto && !c.ensayo_equipo ? 'Servidor' : 'Simulación')
  texto('quote', turno(c.oferta))
  texto('disponible', dia(c.oferta.llegada) + ' · ' + (c.recepcion ? 'Recepción registrada' :
    'Listas en obra a las ' + hora(disponible(c.oferta, ctx.minutos_hasta_uso)) + ' (estimado)'))
  ver('alternativas', puede('oferta'))
  if (puede('oferta')) opciones('offers', ctx.ofertas, o => o.cantidad + ' a las ' + hora(o.llegada),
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
  const rechazo = remoto && !c.ensayo_equipo && ctx.motor?.aplicado === true
  texto('correct', rechazo ? 'Revisar rechazo' : 'Corregir')
  document.querySelector('label[for="pedido"]').textContent = rechazo
    ? 'Rechazar la propuesta deriva el caso a Compras. ¿Qué alternativa debe negociar?'
    : '¿Qué alternativa quieres pedir al proveedor?'
  document.querySelector('#edicion button[type=submit]').textContent =
    rechazo ? 'Rechazar y derivar a Compras' : 'Pedir corrección'
  $('correct').classList.toggle('principal', !puede('aprobacion') && c.fase !== 'aprobada')
  ver('confirm', puede('confirmacion'))
  ver('receive', puede('recepcion'))
  ver('silencio', puede('silencio'))
  ver('pruebas', (!remoto || control) && !pasos && !c.recepcion && (c.revision > 1 || puede('silencio')))
  ver('tardia', c.revision > 1)
  texto('revision', 'Revisión ' + c.revision)
  pintarActividad(c, hora)
  texto('origen-actividad', (pasos ? 'Guion simulado' : !remoto ? 'Simulación local' :
    c.ensayo_equipo ? 'Simulación en equipo' : 'Estado del servidor') + ' · Rev. ' + c.revision)
  pintarComparacion(c, pasos ? c.antes : antes, hora)
  ver('cliente', presentando)
  ver('terminar', !!pasos)
  if (presentando) pintarDani(c, hora, dia, remoto && !c.ensayo_equipo)
  texto('nota-presentacion', [oc, c.material, fecha, ctx.minutos_hasta_uso + ' min hasta el uso (estimado)'].join(' · '))
  ver('guion', !!pasos)
  ver('iniciar-guion', !remoto && !pasos)
  if (pasos) {
    texto('numero-paso', 'Paso ' + (indice + 1) + ' de ' + pasos.length)
    texto('titulo-paso', pasos[indice].titulo)
    $('avance').max = pasos.length
    $('avance').value = indice + 1
    $('anterior').disabled = indice === 0
    texto('siguiente', indice === pasos.length - 1 ? 'Repetir' : 'Siguiente →')
  }
  historial(c)
  texto('supuestos', ctx.materiales ? ctx.guia + ' · ' + supuesto + ' ' + c.siguiente :
    ctx.guia + ' · ' + (c.aceptadas - (c.recepcion?.cantidad || 0) + ctx.rechazadas) +
    ' placas recibidas inicialmente y ' + ctx.rechazadas + ' rechazadas. ' + supuesto +
    ' ' + plazo + ' Terreno decide si la partida puede empezar.')
}

function abrir() {
  abierto = true
  pintar()
  ver('reset', true)
  $('partida').focus({ preventScroll: true })
  window.scrollTo(0, 0)
}
$('abrir').onclick = abrir
function presentar(activo) {
  pausar()
  if (!activo) pasos = null
  presentando = activo
  document.body.classList.toggle('proyector', activo)
  $('presentar').setAttribute('aria-pressed', activo)
  texto('presentar', activo ? 'Salir' : 'Presentar')
  ver('pantalla', activo && document.fullscreenEnabled)
  ver('comparativa', activo)
  ver('pie-presentacion', activo)
  if (!activo && document.fullscreenElement) document.exitFullscreen().catch(() => {})
  abrir()
  if (bloqueado) mostrarError(new Error('Lectura pendiente.'))
}
function iniciarGuion() {
  if (remoto || !baseLocal) return
  try {
    pasos = crearGuion(baseLocal, hora)
    indice = 0
    presentar(true)
  } catch (error) {
    pasos = null
    mostrarError(error)
  }
}
function pausar() {
  clearInterval(reproduccion)
  reproduccion = null
  $('auto').setAttribute('aria-pressed', 'false')
  texto('auto', '▶ Auto')
}
function avanzar(direccion, automatico = false) {
  if (!pasos) return
  if (!automatico) pausar()
  indice = Math.max(0, indice + direccion) % pasos.length
  pintar()
}
$('auto').onclick = () => {
  if (reproduccion) return pausar()
  if (indice === pasos.length - 1) avanzar(1)
  texto('auto', 'Ⅱ Pausa')
  $('auto').setAttribute('aria-pressed', 'true')
  reproduccion = setInterval(() => {
    if (indice === pasos.length - 1) return pausar()
    avanzar(1, true)
  }, 10000)
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar() })
$('ver-datos').onclick = () => {
  pausar()
  $('datos').showModal()
}
$('ensayar').onclick = $('iniciar-guion').onclick = iniciarGuion
$('anterior').onclick = () => avanzar(-1)
$('siguiente').onclick = () => avanzar(1)
$('terminar').onclick = () => { pasos = null; presentar(true) }
$('presentar').onclick = () => presentar(!presentando)
$('pantalla').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    texto('nota-presentacion', 'Usa la opción de pantalla completa del navegador.')
  }
}
document.addEventListener('keydown', e => {
  if (!presentando || $('datos').open || e.altKey || e.ctrlKey || e.metaKey || e.target.matches('select,input,textarea')) return
  if (e.key === 'Escape' && !document.fullscreenElement) presentar(false)
  if (pasos && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault()
    avanzar(e.key === 'ArrowRight' ? 1 : -1)
  }
})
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
  pausar()
  if (control && estado) return ejecutar(() => adaptador.reiniciar())
  if (!remoto) {
    pasos = null
    baseLocal = null
    $('pruebas').open = false
    $('actividad').open = false
    document.querySelector('.registro').open = false
    document.querySelector('.supuestos').open = false
    window.scrollTo(0, 0)
  }
  cargar()
}
function cargar() {
  return ejecutar(async () => {
    adaptador ??= await conectar()
    return adaptador.leer()
  })
}
if (remoto) {
  texto('modo', control ? 'Control de ensayo' : 'Servidor de prueba')
  $('modo').classList.add('remoto')
  texto('usar', control ? 'Simular terreno y proveedor' : 'Abrir obra del servidor')
  texto('reset-label', control ? 'Reiniciar' : 'Actualizar')
}
texto('pie', remoto ? 'Datos ficticios · Actualización automática cada 2 segundos mientras esta pestaña esté visible.' :
  'Datos ficticios · Sin envíos · Los cambios se descartan al recargar.')
cargar().then(() => {
  if (!estado) return
  if (!remoto && params.get('guion') === '1') iniciarGuion()
  else if (params.get('presentar') === '1') presentar(true)
})
