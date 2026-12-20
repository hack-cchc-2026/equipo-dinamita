const acciones = {
  proponer: 'Preparar propuesta', aprobar: 'Aprobar propuesta',
  pedir_confirmacion: 'Confirmar entrega', recibir: 'Verificar recepción',
  reponer: 'Reponer material', escalar: 'Revisar incidencia'
}
const riesgos = {
  pieza_equivocada: 'Pieza incorrecta', revision_equivocada: 'Revisión incorrecta',
  faltante_cantidad: 'Faltante de material', aprobacion_caducada: 'Aprobación caducada'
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

const roles = { oficina_tecnica: 'Oficina técnica', administracion: 'Administración' }
const rol = r => roles[r] || frase(r)
const canales = { whatsapp: 'WhatsApp', telefono: 'Teléfono', sistema: 'Sistema' }

// Una línea por cada acción que el agente dejó en el motor, también las que el motor rechazó.
export function textoRegistro(a) {
  const origen = a.aceptado ? canales[a.canal] || frase(a.canal) : 'No registrado'
  const mensaje = (a.mensaje || frase(a.tipo)).replace(/\.$/, '').replaceAll('_', ' ')
  return [a.oc || a.caso, origen, mensaje].filter(Boolean).join(' · ')
}

// Solo es novedad un registro posterior al último que ya se había leído.
export function registroNuevo(previo, actual) {
  const ultimo = actual.actividad?.[0]
  if (!ultimo || !Array.isArray(previo?.actividad)) return null
  return ultimo.id > (previo.actividad[0]?.id ?? 0) ? ultimo : null
}

export function avisoNuevo(previo, actual) {
  if (!previo || previo.caso.id !== actual.caso.id) return ''
  if (actual.compra?.codigo && actual.compra.codigo !== previo.compra?.codigo) return 'Orden emitida · ' + actual.compra.codigo
  if (actual.borrador && (actual.borrador.id !== previo.borrador?.id || actual.borrador.estado !== previo.borrador?.estado)) {
    return 'Cemento · ' + frase(actual.borrador.estado)
  }
  const cambio = actual.ronda?.find(f => previo.ronda?.some(a => a.oc === f.oc && a.estado !== f.estado))
  if (cambio) return cambio.oc + ' · ' + frase(cambio.estado)
  const p = actual.propuesta
  if (p?.id !== previo.propuesta?.id && p?.del_agente && p.tipo === 'solicitud') {
    return 'Dani · Propuesta registrada · ' + p.cantidad + ' planchas · v' + p.version
  }
  const registro = registroNuevo(previo, actual)
  if (registro) return textoRegistro(registro)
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
  pintarPresentacion(d, dia, turno)
  pintarResumen(d, hora, turno)
  poner('obra', [obra.nombre, obra.comuna, caso.oc].join(' · '))
  poner('actividad', actual.actividad)
  cambiarEscena()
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
  const autor = p?.del_agente ? 'Propuesta de Dani' : p?.tipo === 'contraoferta' ? 'Contraoferta' : 'Propuesta registrada'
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
  poner('accion', tarea ? rol(tarea.rol) + ' · ' + accion(tarea) : fases[caso.fase] || frase(caso.fase))
  poner('vence', tarea?.vence ? (tarea.vencida ? 'Plazo vencido · ' : 'Hasta el ') + turno(tarea.vence) :
    tarea ? 'Sin plazo registrado' : 'Sin tarea en bandeja')
  $('vence').classList.toggle('vencida', !!tarea?.vencida)

  const registros = d.actividad || []
  const ultimo = registros[0]
  $('ultimo').hidden = !ultimo
  if (ultimo) {
    poner('ultimo-texto', textoRegistro(ultimo))
    poner('ultimo-hora', hora(ultimo.creado))
    $('ultimo-hora').dateTime = ultimo.creado
    $('ultimo').classList.toggle('rechazo', !ultimo.aceptado)
  }
  $('registro').replaceChildren(...registros.map(a => {
    const li = document.createElement('li')
    li.classList.toggle('rechazo', !a.aceptado)
    const momento = document.createElement('time')
    momento.dateTime = a.creado
    momento.textContent = hora(a.creado)
    li.append(momento, ' ' + textoRegistro(a))
    return li
  }))
  if (!registros.length) poner('registro', 'Sin registros del agente')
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
    'La bandeja indica tareas pendientes. Lo que el agente registra por WhatsApp o teléfono aparece arriba; los mensajes se verifican en el canal.')
}

// Resumen es la portada sin número; las demás conservan 01–04 y sus teclas 1–4.
const pasos = ['resumen','compra','semana','proveedor','alerta']
const escenaActual = () => pasos.find(p => '#' + p === location.hash) || 'resumen'
const estados = {confirmada:'Confirmada',reagendada:'Reagendada',pendiente:'Sin respuesta',
  contraoferta:'Contraoferta',rechazo:'Rechazada',sin_consulta:'Por consultar',confirmacion:'Confirmación'}
const urgente = r => r.critica || r.holgura === 0
const empresa = r => r.proveedor.replace(/ \(ficticia\)$/,'')
const margen = r => r.holgura === null ? 'Holgura sin informar' : r.holgura + ' días hábiles de holgura'
const etapas = {resumen:'Inventario y acciones',compra:'Inventario y órdenes',semana:'Plan de obra · Gantt',proveedor:'Seguimiento de despacho',alerta:'Detección anticipada'}
function cambiarEscena() {
  const activa = escenaActual()
  for (const b of document.querySelectorAll('[data-paso]')) {
    const visible = b.dataset.paso === activa
    b.setAttribute('aria-pressed', visible)
    $(b.dataset.paso).hidden = !visible
  }
  poner('caso', etapas[activa])
}

// Portada: inventario de bodega y acciones del agente. Funciones puras para las pruebas.
export function plural(n, unidad) {
  if (!unidad || n === 1 || unidad === 'un') return unidad || ''
  return unidad + (/[aeiou]$/i.test(unidad) ? 's' : 'es')
}

// Primero lo que falta para el programa; luego por nombre.
export function ordenarInventario(items = []) {
  return [...items].sort((a, b) => Number(b.faltan > 0) - Number(a.faltan > 0) ||
    String(a.descripcion).localeCompare(String(b.descripcion), 'es'))
}

export function resumenInventario(items = []) {
  const n = items.length, m = items.filter(i => i.faltan > 0).length
  return (n === 1 ? '1 material' : n + ' materiales') + ' · ' + m + ' con faltante'
}

// Quién debe hacer qué, en una línea, con los mismos rótulos de la bandeja proactiva.
export function textoPendiente(a) {
  const que = accion(a) + (a.propuesta_version ? ' v' + a.propuesta_version : '')
  return { quien: rol(a.rol), que, detalle: [a.oc, riesgos[a.desfase] || frase(a.desfase)].filter(Boolean).join(' · ') }
}

// Persona que actuó, solo si la frase del motor no la nombra ya.
export function quienRegistro(a) {
  if (!a.persona || (a.mensaje || '').includes(a.persona)) return ''
  return a.persona + (a.persona_rol ? ' · ' + rol(a.persona_rol).toLowerCase() : '')
}

const nodo = (etiqueta, clase, texto) => {
  const e = document.createElement(etiqueta)
  if (clase) e.className = clase
  if (texto !== undefined) e.textContent = texto
  return e
}

function pintarResumen(d, hora, turno) {
  const inventario = ordenarInventario(d.inventario)
  poner('inv-cuenta', resumenInventario(inventario))
  $('inv-lista').replaceChildren(...inventario.map(m => {
    const li = nodo('li', m.faltan > 0 ? 'falta' : '')
    const cabeza = nodo('div', 'fila')
    cabeza.append(nodo('b', '', m.sku), nodo('span', 'nombre', m.descripcion))
    if (m.faltan > 0) cabeza.append(nodo('strong', 'chip-falta', 'Faltan ' + m.faltan))
    const barra = nodo('div', 'barra')
    barra.title = m.fisico + ' ' + plural(m.fisico, m.unidad) + ' en bodega'
    if (m.fisico > 0) {
      for (const [clase, valor] of [['reservado', m.reservado], ['util', m.utiles]]) {
        const tramo = nodo('i', clase)
        tramo.style.width = Math.min(100, Math.max(0, valor * 100 / m.fisico)) + '%'
        barra.append(tramo)
      }
    }
    const cifras = nodo('div', 'fila cifras')
    cifras.append(nodo('span', '', m.fisico > 0
      ? 'Físico ' + m.fisico + ' · Reservado ' + m.reservado + ' · Útiles ' + m.utiles + ' ' + plural(m.utiles, m.unidad)
      : 'Sin stock en bodega'))
    cifras.append(nodo('span', 'llega', m.llegada
      ? 'Llega ' + turno(m.llegada) + ' · ' + m.cantidad + ' · ' + m.oc : 'Sin entregas pendientes'))
    li.append(cabeza, barra, cifras)
    if (m.faltan > 0 && m.falta_actividad) {
      li.append(nodo('p', 'para', 'Para ' + m.falta_actividad + (m.falta_fecha ? ' · ' + turno(m.falta_fecha) : '')))
    }
    return li
  }))
  if (!inventario.length) $('inv-lista').replaceChildren(nodo('li', 'vacio', 'Sin materiales en bodega'))

  const registros = d.actividad || []
  poner('dani-cuenta', registros.length === 1 ? '1 registro' : registros.length + ' registros')
  $('dani-registro').replaceChildren(...registros.map(a => {
    const li = nodo('li', a.aceptado ? '' : 'rechazo')
    const momento = nodo('time', '', hora(a.creado))
    momento.dateTime = a.creado
    const cuerpo = nodo('div')
    const meta = nodo('div', 'meta')
    const canal = a.aceptado ? a.canal || 'sistema' : 'rechazo'
    meta.append(nodo('span', 'canal ' + canal, a.aceptado ? canales[canal] || frase(canal) : 'No registrado'))
    if (a.oc || a.caso) meta.append(nodo('b', '', a.oc || a.caso))
    const quien = quienRegistro(a)
    if (quien) meta.append(nodo('span', 'quien', quien))
    const texto = a.mensaje || (a.aceptado ? frase(a.tipo) : frase(a.codigo) || 'Rechazado por el motor')
    cuerpo.append(meta, nodo('p', '', texto.replaceAll('_', ' ')))
    li.append(momento, cuerpo)
    return li
  }))
  if (!registros.length) $('dani-registro').replaceChildren(nodo('li', 'vacio', 'Sin registros todavía'))

  const pendientes = d.pendientes || []
  poner('tareas-cuenta', pendientes.length === 1 ? '1 pendiente' : pendientes.length + ' pendientes')
  $('dani-tareas').replaceChildren(...pendientes.map(a => {
    const { quien, que, detalle } = textoPendiente(a)
    const li = nodo('li', a.vencida ? 'vencida' : '')
    const texto = nodo('div')
    texto.append(nodo('b', '', quien + ' · ' + que), nodo('span', '', detalle))
    li.append(texto, nodo('time', '', a.vence ? (a.vencida ? 'Vencida · ' : 'Hasta ') + turno(a.vence) : 'Sin plazo'))
    return li
  }))
  if (!pendientes.length) $('dani-tareas').replaceChildren(nodo('li', 'vacio', 'Sin acciones pendientes'))
}

export function resumenSemanal(ronda) {
  const cuentas = new Map([['confirmada',0],['reagendada',0],['pendiente',0]])
  for (const r of ronda) cuentas.set(r.estado, (cuentas.get(r.estado) || 0) + 1)
  const pendientes = ronda.filter(r => r.estado === 'pendiente').sort((a,b) =>
    Number(urgente(b)) - Number(urgente(a)) || (a.holgura ?? Infinity) - (b.holgura ?? Infinity) ||
    Date.parse(a.original) - Date.parse(b.original))
  return { cuentas, pendientes }
}

function pintarCompra(d, turno) {
  const { cemento: c, borrador: b, compra: oc } = d
  poner('sku', c?.sku || '')
  const cantidad = Math.max(0, c?.libre ?? 0)
  const n = Math.min(10, cantidad)
  $('inventario').replaceChildren(...Array.from({length:n}, (_,i) => {
    const saco = document.createElementNS('http://www.w3.org/2000/svg','use')
    saco.setAttribute('href','#saco')
    saco.setAttribute('x', 25 + i%5 * 105)
    saco.setAttribute('y', 89 - Math.floor(i/5)*80)
    return saco
  }))
  $('sacos').hidden = !c
  poner('disponibles', c ? c.libre + ' sacos libres' : 'Sin registro de cemento')
  poner('nombre-material', c?.descripcion || '')
  poner('folio', oc?.codigo || (b ? 'Solicitud de compra' : 'Orden de compra'))
  poner('resumen-compra', oc ? oc.cantidad + ' sacos' : b ? b.solicitada + ' sacos solicitados' : 'En espera de solicitud')
  const fecha = oc?.llegada || b?.fecha
  poner('necesidad', fecha && Number.isFinite(Date.parse(fecha)) ? turno(fecha) : '')
  const propuesta = b && ['propuesta','aprobada'].includes(b.estado) && /^[0-9]{1,7}$/.test(b.comprar)
  poner('linea-compra', !oc && propuesta ? 'Compra propuesta · ' + b.comprar + ' sacos' : '')
  const etapa = { solicitada:'Solicitud recibida', propuesta:'Pendiente de aprobación', aprobada:'Compra aprobada', rechazada:'Compra rechazada' }
  poner('estado-compra', oc ? 'Orden emitida' : etapa[b?.estado] || 'Sin pedido registrado')
}

function pintarPresentacion(d, dia, turno) {
  const lunes = new Date(d.lunes)
  const domingo = new Date(lunes.getTime() + 6 * 86400000)
  for (const e of document.querySelectorAll('.rango')) e.textContent = dia(lunes) + ' – ' + dia(domingo)
  for (const e of document.querySelectorAll('.titulo-obra')) e.textContent = d.obra.nombre + ' · ' + d.obra.comuna
  for (const e of document.querySelectorAll('.hora-obra')) e.textContent = 'Obra · ' + turno(d.obra.ahora)
  pintarCompra(d,turno)
  const { cuentas, pendientes } = resumenSemanal(d.ronda)
  poner('total-semana', d.ronda.length)
  const etiquetas = {confirmada:'En fecha',reagendada:'Reagendados',pendiente:'Sin respuesta'}
  let inicio = 0
  $('grafico').replaceChildren()
  $('conteos').replaceChildren()
  for (const [estado, n] of cuentas) {
    const largo = d.ronda.length ? n * 100 / d.ronda.length : 0
    if (largo) {
      const arco = document.createElementNS('http://www.w3.org/2000/svg','circle')
      for (const [campo,valor] of Object.entries({cx:100,cy:100,r:82,pathLength:100,
        class:estado,'stroke-dasharray':Math.max(.1,largo-1) + ' 100','stroke-dashoffset':-inicio})) arco.setAttribute(campo,valor)
      $('grafico').append(arco)
      inicio += largo
    }
    const grupo = document.createElement('div')
    grupo.className = estado
    const valor = document.createElement('strong')
    valor.textContent = n
    grupo.append(valor, etiquetas[estado] || estados[estado] || estado)
    $('conteos').append(grupo)
  }

  const elegir = r => {
    $('orden').value = r.oc
    pintarProveedor(r,turno)
    if ($('ordenes').open) $('ordenes').close()
    location.hash = 'proveedor'
  }
  $('prioridades').replaceChildren(...pendientes.map((r,i) => {
    const boton = document.createElement('button')
    boton.classList.toggle('critica',urgente(r))
    const titulo = document.createElement('b')
    titulo.textContent = (i+1) + ' · ' + empresa(r)
    const subtitulo = document.createElement('span')
    subtitulo.textContent = r.partida
    const tiempo = document.createElement('strong')
    tiempo.textContent = (urgente(r) ? 'Crítica · ' : '') + margen(r)
    boton.append(titulo,subtitulo,tiempo)
    boton.onclick = () => elegir(r)
    return boton
  }))
  if (!pendientes.length) poner('prioridades','Sin contactos pendientes en la ronda')
  $('lista-ordenes').replaceChildren(...d.ronda.map(r => {
    const b = document.createElement('button')
    b.textContent = r.oc + ' · ' + empresa(r) + ' · ' + estados[r.estado]
    b.onclick = () => elegir(r)
    return b
  }))
  const seleccion = d.ronda.find(r => r.oc === $('orden').value) || pendientes[0] || d.ronda[0]
  $('orden').replaceChildren(...d.ronda.map(r => new Option(r.oc,r.oc)))
  $('orden').onchange = () => pintarProveedor(d.ronda.find(r => r.oc === $('orden').value),turno)
  if (seleccion) $('orden').value = seleccion.oc
  pintarProveedor(seleccion,turno)
}

function pintarProveedor(r,turno) {
  $('orden').disabled = !r
  poner('empresa',r ? empresa(r) : 'Sin órdenes en seguimiento')
  poner('producto',r?.material || '')
  poner('partida-oc',r?.partida || '')
  poner('fecha-original',r ? turno(r.original) : '—')
  poner('etiqueta-turno',r?.alternativa ? 'Fecha propuesta' : 'Fecha confirmada')
  const fecha = r?.alternativa || (['reagendada','confirmada'].includes(r?.estado) && r.llegada)
  poner('fecha-nueva', fecha ? turno(fecha) : 'Pendiente')
  poner('estado-oc',r ? estados[r.estado] : '')
  poner('prioridad-oc',r ? urgente(r) ? 'Partida crítica' : 'Con holgura' : 'Sin actividad')
  poner('holgura',r ? margen(r) : '')
  const accion = {pendiente:'Pedir confirmación',contraoferta:'Revisar nueva fecha',rechazo:'Evaluar alternativas',
    confirmada:'Vigilar recepción',reagendada:'Verificar turno actualizado',sin_consulta:'Consultar disponibilidad'}
  poner('siguiente-oc',accion[r?.estado] || 'Revisar programación')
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
      // Reiniciar la animación de la línea del último registro cuando entra uno nuevo.
      if (registroNuevo(previo, d)) {
        $('ultimo').classList.remove('nuevo')
        void $('ultimo').offsetWidth
        $('ultimo').classList.add('nuevo')
        $('dani-registro').firstElementChild?.classList.add('nuevo')
      }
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
    document.querySelectorAll('dialog[open]').forEach(dialogo => dialogo.close())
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
        temporizador = setTimeout(actualizar, 1000)
      }
    }
  }
  for (const b of document.querySelectorAll('[data-paso]')) b.onclick = () => { location.hash = b.dataset.paso }
  window.addEventListener('hashchange', cambiarEscena)
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.target.matches('select,input') || e.altKey || e.ctrlKey || e.metaKey) return
    const n = pasos.indexOf(escenaActual())
    const destino = ({ArrowRight: n + 1, ArrowLeft: n - 1})[e.key] ?? (/^[0-4]$/.test(e.key) ? Number(e.key) : -1)
    if (pasos[destino]) { e.preventDefault(); location.hash = pasos[destino] }
  })
  $('ver-ronda').onclick = () => $('ordenes').showModal()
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
    document.querySelectorAll('dialog[open]').forEach(dialogo => dialogo.close())
    $('estado').className = ''
    poner('estado', 'Actualizando…')
    poner('lectura', '')
  })
  actualizar()
}

if (typeof document !== 'undefined') iniciarPanel()
