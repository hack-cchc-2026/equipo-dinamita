const acciones = {
  proponer: 'Preparar propuesta', aprobar: 'Aprobar propuesta',
  pedir_confirmacion: 'Confirmar entrega', recibir: 'Verificar recepción',
  reponer: 'Reponer material', escalar: 'Revisar incidencia'
}
const riesgos = {
  pieza_equivocada: 'Pieza incorrecta', revision_equivocada: 'Revisión incorrecta',
  faltante_cantidad: 'Faltante de material'
}
const fases = {
  por_aprobar: 'Pendiente de aprobación', por_confirmar: 'Pendiente de confirmación',
  por_proponer: 'Pendiente de propuesta', por_recibir: 'Pendiente de recepción',
  por_reponer: 'Pendiente de reposición', sin_desfase: 'Sin desfase', escalado: 'Escalado', cerrado: 'Cerrado'
}
const frase = s => s ? s[0].toUpperCase() + s.slice(1).replaceAll('_', ' ') : ''
const accion = a => acciones[a.accion] || frase(a.accion)
const $ = id => document.getElementById(id)
const poner = (id, valor) => { $(id).textContent = valor }

export function avisoNuevo(previo, actual) {
  if (!previo || previo.caso.id !== actual.caso.id) return ''
  const p = actual.propuesta
  if (p?.id !== previo.propuesta?.id && p?.de_dani && p.tipo === 'solicitud') {
    return 'Dani · Propuesta registrada · ' + p.cantidad + ' planchas · v' + p.version
  }
  const claves = new Set(previo.pendientes.map(a => a.accion_id))
  const nueva = actual.pendientes.find(a => !claves.has(a.accion_id))
  return nueva ? 'Nueva tarea · ' + nueva.oc + ' · ' + accion(nueva) : ''
}

// Un cambio de propuesta, aprobación o stock repinta el panel. Las lecturas idénticas
// solo actualizan el sello horario, sin repetir avisos ni mover el foco.
function pintar(d) {
  const { obra, caso, programa: [actual, anterior], propuesta: p, pendientes } = d
  const fecha = (iso, opciones) => new Intl.DateTimeFormat('es-CL', {
    timeZone: obra.zona, ...opciones
  }).format(new Date(iso)).replaceAll('.', '')
  const dia = iso => fecha(iso, { day: 'numeric', month: 'short' })
  const hora = iso => fecha(iso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const turno = iso => dia(iso) + ' · ' + hora(iso)
  poner('obra', [obra.nombre, obra.comuna, caso.oc].join(' · '))
  poner('actividad', actual.actividad)
  poner('caso', caso.id + ' · Programa rev. ' + actual.revision)
  poner('reloj', dia(obra.ahora) + ' ' + fecha(obra.ahora, {year: 'numeric'}) + ' · ' + hora(obra.ahora))
  poner('dato0', turno(actual.inicio))
  poner('nota0', actual.requerido + ' necesarias')
  poner('dato1', d.utiles + ' útiles')
  poner('nota1', d.fisico + ' físicas')
  const entrega = d.entregas[0]
  poner('dato2', entrega ? turno(entrega.llegada) : 'Sin pendientes')
  poner('nota2', entrega ? entrega.cantidad + ' planchas' : 'Sin tramo vigente')
  $('dato2').classList.toggle('tarde', !!entrega && Date.parse(entrega.llegada) > Date.parse(actual.limite))
  $('antes').hidden = $('cambio').hidden = !anterior
  for (const [id, fila] of [['antes', anterior], ['ahora', actual]]) {
    if (!fila) continue
    $(id).querySelector('span').textContent = (id === 'antes' ? 'Antes' : 'Ahora') + ' · ' + dia(fila.inicio)
    $(id).querySelector('strong').textContent = fila.faltan
  }
  $('ahora').classList.toggle('tarde', actual.faltan > 0)

  const tarea = pendientes.find(a => a.caso === caso.id)
  poner('version', p ? 'Versión ' + p.version : 'Sin propuesta')
  const autor = p?.de_dani ? 'Propuesta de Dani' : p?.tipo === 'contraoferta' ? 'Contraoferta' : 'Propuesta registrada'
  poner('autor', p ? autor + (p.capa === 'escenario' ? ' · Escenario' : '') : 'Estado del caso')
  const adelanto = p && entrega && Date.parse(p.ultima) < Date.parse(entrega.llegada)
  const verbo = caso.confirmada ? 'Confirmadas' : adelanto ? 'Adelantar' : 'Entrega de'
  poner('propuesta', p ? verbo + ' ' + p.cantidad + ' planchas' : fases[caso.fase] || frase(caso.fase))
  poner('llegada', p ? (p.llegada === p.ultima ? turno(p.llegada) : dia(p.llegada) + ' – ' + dia(p.ultima)) : '')
  $('lineas').replaceChildren(...(p?.lineas || []).map(l => {
    const nodo = document.createElement('span')
    nodo.textContent = l.cantidad + ' ' + l.sku
    return nodo
  }))
  poner('accion', tarea ? frase(tarea.rol) + ' · ' + accion(tarea) : fases[caso.fase] || frase(caso.fase))
  poner('vence', tarea?.vence ? (tarea.vencida ? 'Plazo vencido · ' : 'Hasta el ') + turno(tarea.vence) :
    tarea ? 'Sin plazo registrado' : 'Sin tarea en bandeja')
  $('vence').classList.toggle('vencida', !!tarea?.vencida)

  poner('cantidad', pendientes.length === 1 ? '1 acción pendiente' : pendientes.length + ' acciones pendientes')
  $('pendientes').replaceChildren(...pendientes.map(a => {
    const item = document.createElement('li')
    item.classList.toggle('actual', a.caso === caso.id)
    const titulo = document.createElement('strong')
    titulo.textContent = riesgos[a.desfase] || frase(a.desfase) || a.caso
    const estado = document.createElement('span')
    estado.textContent = a.oc + ' · ' + (a.vencida ? 'Vencida' : accion(a))
    item.append(titulo, estado)
    return item
  }))

  poner('origen', caso.oc + ' · ' + caso.id + ' · ' + (fases[caso.fase] || frase(caso.fase)))
  $('materiales').replaceChildren(...d.materiales.map(m => {
    const tr = document.createElement('tr')
    for (const valor of [m.sku, m.fisico, m.utiles, m.entradas_a_tiempo, m.faltante]) {
      tr.insertCell().textContent = valor
    }
    return tr
  }))
  $('entregas').replaceChildren(...d.entregas.map(e => {
    const li = document.createElement('li')
    li.textContent = frase(e.tramo) + ' · ' + e.cantidad + ' planchas · ' + turno(e.llegada)
    return li
  }))
  if (!d.entregas.length) poner('entregas', 'Sin entregas pendientes')
  poner('evidencia', (p ? autor + ' · ' + p.id + ' · ' + turno(p.momento) + ' · ' + frase(p.capa) + '. ' : '') +
    'La bandeja indica tareas pendientes. Las notificaciones de WhatsApp se verifican en el canal.')
}

function iniciarPanel() {
  let previo, firma, temporizador, aviso, peticion
  const ocultarAviso = () => {
    clearTimeout(aviso)
    $('notificacion').hidden = true
  }
  function representar(d) {
    const { lectura, ...estado } = d
    if (!d.obra?.zona || !d.programa?.length || !Array.isArray(d.pendientes) ||
        !Number.isFinite(Date.parse(lectura)) || d.caso.propuesta_evento !== (d.propuesta?.id ?? null)) {
      throw new Error('Lectura incompleta')
    }
    const clave = JSON.stringify(estado)
    if (clave !== firma) {
      pintar(d)
      const avisoActual = avisoNuevo(previo, d)
      ocultarAviso()
      if (avisoActual) {
        poner('notificacion', avisoActual)
        $('notificacion').hidden = false
        aviso = setTimeout(ocultarAviso, 7000)
      }
      firma = clave
      previo = d
    }
    poner('lectura', new Date(lectura).toLocaleTimeString('es-CL', { timeZone: d.obra.zona, hourCycle: 'h23' }))
    $('lectura').dateTime = lectura
    poner('estado', 'Supabase · En línea')
    $('estado').className = 'ok'
    $('error').hidden = true
    $('panel').hidden = false
  }
  function desconectar() {
    firma = null
    ocultarAviso()
    if ($('dialogo').open) $('dialogo').close()
    $('panel').hidden = true
    $('estado').className = 'fallo'
    poner('estado', 'Sin conexión')
    poner('error', 'No hay una lectura vigente de Supabase. Reintentando…')
    $('error').hidden = false
    poner('lectura', '')
  }
  async function actualizar() {
    if (peticion || document.hidden) return
    clearTimeout(temporizador)
    const intento = new AbortController()
    peticion = intento
    try {
      const respuesta = await fetch('/api/panel', {
        cache: 'no-store', credentials: 'omit', redirect: 'error',
        signal: AbortSignal.any([intento.signal, AbortSignal.timeout(8000)])
      })
      if (!respuesta.ok) throw new Error('Sin lectura')
      const d = await respuesta.json()
      if (!intento.signal.aborted) representar(d)
    } catch {
      if (!intento.signal.aborted) desconectar()
    } finally {
      if (peticion === intento) {
        peticion = null
        temporizador = setTimeout(actualizar, 3000)
      }
    }
  }
  $('actualizar').onclick = actualizar
  $('detalle').onclick = () => $('dialogo').showModal()
  $('pantalla').hidden = !document.fullscreenEnabled
  $('pantalla').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return actualizar()
    clearTimeout(temporizador)
    peticion?.abort()
    peticion = null
    ocultarAviso()
    $('panel').hidden = true
    if ($('dialogo').open) $('dialogo').close()
    $('estado').className = ''
    poner('estado', 'Actualizando…')
    poner('lectura', '')
  })
  actualizar()
}

if (typeof document !== 'undefined') iniciarPanel()
