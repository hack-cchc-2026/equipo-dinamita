const exigir = (ok, mensaje) => { if (!ok) throw new Error(mensaje) }
const entero = n => Number.isSafeInteger(n) && n >= 0
const fecha = iso => typeof iso === 'string' &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(iso) && Number.isFinite(Date.parse(iso))
const texto = s => typeof s === 'string' && s.trim().length > 0
const igual = (a, b) => a?.cantidad === b?.cantidad && a?.llegada === b?.llegada
export const roles = {
  programa: 'terreno', oferta: 'proveedor', aprobacion: 'bodega', correccion: 'bodega',
  confirmacion: 'proveedor', recepcion: 'bodega', silencio: 'reloj'
}

export function validarCaso(c) {
  exigir(c && typeof c.simulado === 'boolean' && texto(c.caso) && /^[^/]+\/[^/]+$/.test(c.caso), 'Falta la OC o la partida')
  for (const k of ['obra', 'frente', 'material', 'proveedor']) exigir(texto(c[k]), 'Falta ' + k)
  for (const k of ['revision', 'orden', 'aceptadas', 'reservadas_otro_frente', 'reservadas_este_frente', 'necesarias']) {
    exigir(entero(c[k]), 'Cantidad o revisión inválida en ' + k)
  }
  exigir(c.revision && c.necesarias && c.orden >= c.aceptadas, 'Revisa la orden y la necesidad')
  exigir(c.reservadas_otro_frente + c.reservadas_este_frente <= c.aceptadas, 'Las reservas superan el stock aceptado')
  exigir(fecha(c.inicio), 'Inicio sin fecha u hora válida')
  exigir(c.plazo_aviso_horas === null || entero(c.plazo_aviso_horas), 'Plazo de aviso inválido')
  if (c.recepcion) {
    exigir(igual(c.recepcion, c.compromiso) && texto(c.recepcion.guia) &&
      c.recepcion.cantidad <= c.reservadas_este_frente, 'Recepción sin compromiso o reserva compatible')
  }
  for (const p of [c.oferta, ...(c.compromiso === null ? [] : [c.compromiso])]) {
    exigir(fecha(p?.llegada) && entero(p.cantidad) && p.cantidad > 0, 'Oferta o compromiso inválido')
    exigir(p.cantidad <= c.orden - c.aceptadas + (c.recepcion?.cantidad ?? 0), 'La cantidad supera el saldo de la OC')
  }
}

export function validarContexto(ctx) {
  for (const k of ['partida', 'contratista', 'responsable', 'otro_frente', 'guia', 'zona']) {
    exigir(texto(ctx?.[k]), 'Falta contexto de la partida para ' + k)
  }
  exigir(entero(ctx.minutos_hasta_uso) && entero(ctx.rechazadas), 'Revisa recepción y traslado')
  exigir(Array.isArray(ctx.ofertas) && ctx.ofertas.length > 0 &&
    ctx.ofertas.every(p => entero(p?.cantidad) && p.cantidad > 0 && fecha(p.llegada)), 'Alternativas inválidas')
  new Intl.DateTimeFormat('es-CL', { timeZone: ctx.zona })
}

export function disponible(entrega, minutos) {
  return Date.parse(entrega.llegada) + minutos * 60_000
}

// Solo los campos visibles, sin encadenar copias de todo el historial.
export function instantanea(c) {
  const { revision, inicio, cobertura, necesarias, aceptadas, compromiso } = c
  return { revision, inicio, cobertura: { ...cobertura }, necesarias, aceptadas, compromiso }
}

// Solo para el ensayo local. En modo servidor la pantalla consume su proyección completa.
function proyectar(c) {
  const { fase, compromiso, recepcion, oferta, contexto } = c
  const aTiempo = p => disponible(p, contexto.minutos_hasta_uso) <= Date.parse(c.inicio)
  const utiles = c.aceptadas - c.reservadas_otro_frente
  const a_tiempo = compromiso && !recepcion && aTiempo(compromiso) ? compromiso.cantidad : 0
  const faltan = Math.max(0, c.necesarias - utiles - a_tiempo)
  const cobertura = { utiles, a_tiempo, faltan, saldo: c.orden - c.aceptadas }
  const acciones = recepcion ? [] : ['programa', 'oferta']
  let siguiente
  if (fase === 'oferta') {
    if (aTiempo(oferta)) {
      acciones.push('aprobacion')
      const resto = Math.max(0, c.necesarias - utiles - oferta.cantidad)
      siguiente = 'Valida la descarga. Si el proveedor confirma, ' +
        (resto ? 'aún faltarán ' + resto + ' placas.' : 'se cubrirá la partida.')
    } else {
      siguiente = 'Pide un turno anterior. Con esta oferta el material estará listo después del inicio.'
    }
    acciones.push('correccion', 'silencio')
  } else if (fase === 'aprobada') {
    acciones.push('confirmacion', 'correccion', 'silencio')
    siguiente = 'Falta que el proveedor confirme las mismas condiciones que aprobó bodega.'
  } else if (fase === 'corregir') {
    acciones.push('silencio')
    siguiente = 'Espera la respuesta del proveedor. La nueva oferta necesitará otro OK de bodega.'
  } else if (fase === 'escalada') {
    siguiente = 'Compras debe contactar al proveedor y terreno debe revisar el inicio. Se mantiene el último acuerdo.'
  } else if (fase === 'confirmada' && !a_tiempo) {
    siguiente = 'Pide una entrega más temprana o avisa a terreno que el compromiso llega tarde.'
  } else {
    if (!recepcion) acciones.push('recepcion')
    siguiente = faltan ? 'Escala las ' + faltan + ' placas restantes a Compras y valida el inicio con terreno.'
      : 'Avisa a terreno para que valide el inicio de la partida.'
  }
  return { ...c, cobertura, acciones, siguiente }
}

// Escenarios locales excluyentes. Cada horario sustituye al compromiso previo.
export function compararTurnos(c) {
  if (c.recepcion || c.fase === 'escalada') return []
  return c.contexto.ofertas.map(oferta => {
    const { cobertura } = proyectar({ ...c, oferta, compromiso: oferta, fase: 'confirmada' })
    return { oferta, faltan: cobertura.faltan, aTiempo: cobertura.a_tiempo > 0 }
  })
}

export function iniciar(caso, config) {
  validarCaso(caso)
  exigir(caso.simulado === true, 'El ensayo solo admite datos ficticios')
  exigir(fecha(config.inicio_alternativo) && Array.isArray(config.alternativas), 'Revisa las opciones de simulación')
  const { alternativas, inicio_alternativo, ...ficha } = config
  const contexto = { ...ficha, ofertas: [caso.oferta, ...alternativas], inicios: [inicio_alternativo, caso.inicio] }
  validarContexto(contexto)
  for (const p of alternativas) validarCaso({ ...caso, oferta: p })
  const inicial = { id: 'inicial', caso: caso.caso, rol: 'proveedor', revision: caso.revision, tipo: 'oferta', datos: caso.oferta }
  return proyectar({ ...caso, contexto, fase: caso.compromiso && igual(caso.compromiso, caso.oferta) ? 'confirmada' : 'oferta',
    antes: null, recepcion: null, historial: [inicial] })
}

export function aplicar(c, evento) {
  const { id, caso, revision, rol, tipo, datos } = evento
  exigir(texto(id) && caso === c.caso && entero(revision) && revision > 0, 'Identidad o caso incorrecto')
  exigir(Object.hasOwn(roles, tipo) && roles[tipo] === rol && datos && typeof datos === 'object', 'Evento o rol inválido')
  if (c.historial.some(e => e.id === id)) return c
  exigir(revision <= c.revision, 'Revisión futura')
  if (revision < c.revision) {
    return { ...c, historial: [...c.historial, { ...evento, ignorado: true }] }
  }
  exigir(c.acciones.includes(tipo), 'Acción no permitida en esta etapa')
  const cambio = { ...c, revision: revision + 1 }
  const registro = { id, caso, revision, rol, tipo, datos }
  if (tipo === 'programa') {
    exigir(c.contexto.inicios.includes(datos.inicio) && datos.inicio !== c.inicio, 'Inicio sin cambios o desconocido')
    cambio.antes = instantanea(c)
    cambio.inicio = datos.inicio
    if (c.fase === 'aprobada') cambio.fase = 'oferta'
  } else if (tipo === 'oferta') {
    const oferta = c.contexto.ofertas.find(p => igual(p, datos))
    exigir(oferta && (!igual(oferta, c.oferta) || ['corregir', 'escalada'].includes(c.fase)), 'Oferta repetida o desconocida')
    cambio.oferta = oferta
    cambio.fase = 'oferta'
  } else if (tipo === 'silencio') {
    cambio.fase = 'escalada'
  } else if (tipo === 'correccion') {
    exigir(c.contexto.ofertas.some(p => igual(p, datos)) && !igual(c.oferta, datos), 'Selecciona otra cantidad u horario')
    cambio.fase = 'corregir'
  } else {
    exigir(igual(datos, c.oferta), 'Las condiciones cambiaron')
    if (tipo === 'aprobacion') cambio.fase = 'aprobada'
    if (tipo === 'confirmacion') {
      cambio.antes = instantanea(c)
      cambio.compromiso = c.oferta
      cambio.fase = 'confirmada'
    }
    if (tipo === 'recepcion') {
      exigir(texto(datos.guia) && datos.guia !== c.contexto.guia, 'Revisa la guía de recepción')
      cambio.aceptadas += c.compromiso.cantidad
      cambio.reservadas_este_frente += c.compromiso.cantidad
      cambio.recepcion = { ...c.compromiso, guia: datos.guia }
      cambio.fase = 'recibida'
    }
  }
  if (c.fase === 'aprobada' && tipo !== 'confirmacion') registro.ok_caducado = true
  cambio.historial = [...c.historial, registro]
  validarCaso(cambio)
  return proyectar(cambio)
}
