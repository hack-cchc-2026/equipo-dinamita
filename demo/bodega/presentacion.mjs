import { aplicar, compararTurnos, disponible, instantanea } from './modelo.mjs'
import { evento } from './adaptador.mjs'

// El recorrido es independiente del adaptador activo. No escribe en la sesión de bodega.
export function crearGuion(base, hora) {
  const [alternativo, original] = base.contexto.inicios
  const [inicial, total, parcial] = base.contexto.ofertas
  let caso = base
  const pasos = []
  function paso(tipo, datos, titulo) {
    caso = aplicar(caso, evento(caso, tipo, datos))
    if (titulo) pasos.push({ caso, titulo })
  }
  paso('programa', { inicio: alternativo })
  paso('aprobacion', inicial)
  paso('confirmacion', inicial, 'El camión llega antes del inicio')
  paso('programa', { inicio: original }, 'La partida se adelanta a las ' + hora(original))
  paso('oferta', total, 'El proveedor ofrece ' + total.cantidad + ' placas a las ' + hora(total.llegada))
  paso('aprobacion', total, 'Bodega da el OK en pantalla')
  paso('oferta', parcial, 'Cambia la oferta y caduca el OK')
  paso('aprobacion', parcial, 'Bodega aprueba las ' + parcial.cantidad + ' placas')
  paso('confirmacion', parcial, 'El proveedor confirma el adelanto')
  paso('recepcion', { ...parcial, guia: 'SIM-' + caso.revision },
    'Con la guía, el stock pasa de ' + caso.aceptadas + ' a ' + (caso.aceptadas + parcial.cantidad))
  return pasos
}

// No inventar una lectura anterior cuando el servidor omite el dato y se saltaron revisiones.
export function referencia(previo, actual, anterior) {
  if (Object.hasOwn(actual, 'antes')) return actual.antes
  if (!previo || previo.caso !== actual.caso) return null
  if (actual.revision === previo.revision) return anterior
  if (actual.revision !== previo.revision + 1) return null
  const acuerdo = actual.fase === 'confirmada' && previo.fase !== 'confirmada'
  return acuerdo || previo.inicio !== actual.inicio ? instantanea(previo) : anterior
}

export function actividad(c, hora) {
  const comprometida = ['confirmada', 'recibida'].includes(c.fase)
  const aprobada = c.fase === 'aprobada' || comprometida
  const retraso = c.fase === 'confirmada' && !c.cobertura.a_tiempo
  const pendiente = c.fase === 'corregir' || c.fase === 'escalada'
  const caducado = c.historial.findLast(e => !e.ignorado)?.ok_caducado
  const { cantidad, llegada } = c.oferta
  const turno = cantidad + ' a las ' + hora(llegada)
  return [
    ['Programa', hora(c.inicio) + ' · ' + c.frente, 'hecho'],
    ['Stock útil', c.cobertura.utiles + ' de ' + c.necesarias + ' placas', 'hecho'],
    ['Oferta', c.fase === 'escalada' ? 'Sin respuesta' : c.fase === 'corregir' ? 'En corrección' : turno,
      pendiente ? 'alerta' : 'hecho'],
    ['OK de bodega', aprobada ? 'Aprobado' : caducado ? 'OK caducado' : pendiente ? 'En espera' :
      c.acciones.includes('aprobacion') ? 'Por decidir' : 'Revisar horario',
      aprobada ? 'hecho' : caducado ? 'alerta' : pendiente ? 'pendiente' : 'actual'],
    ['Proveedor', retraso ? 'Fuera de plazo' : comprometida ? 'Confirmado' :
      c.fase === 'aprobada' ? 'Por confirmar' : 'En espera',
      retraso ? 'alerta' : comprometida ? 'hecho' : aprobada ? 'actual' : 'pendiente'],
    ['Recepción', c.recepcion ? c.recepcion.cantidad + ' aceptadas' : 'Pendiente',
      c.recepcion ? 'hecho' : comprometida && !retraso ? 'actual' : 'pendiente']
  ]
}

export function resumenAgente(c) {
  const ultimo = c.historial.at(-1)
  if (ultimo?.ignorado) return 'Respuesta tardía descartada. Se conserva el acuerdo vigente.'
  if (c.fase === 'escalada') return 'Sin respuesta del proveedor. Compras debe resolver la incidencia.'
  if (c.fase === 'corregir') return 'Corrección pendiente de una nueva oferta del proveedor.'
  if (ultimo?.ok_caducado) return 'El acuerdo propuesto cambió. Bodega debe revisar las nuevas condiciones.'
  if (ultimo?.tipo === 'programa') return 'Cambio de horario detectado. Cobertura recalculada para ' + c.frente + '.'
  if (c.fase === 'recibida') return 'Guía registrada. Inventario y saldo de la orden actualizados.'
  if (c.fase === 'aprobada') return 'OK de bodega registrado. Falta la confirmación de ' + c.proveedor + '.'
  if (c.fase === 'confirmada') return 'Compromiso registrado. La recepción sigue pendiente.'
  return 'Reservas revisadas. ' + (c.cobertura.faltan ? 'Faltan ' + c.cobertura.faltan + ' placas para ' + c.frente + '.' : 'Hay cobertura para el inicio.')
}

export function pintarActividad(c, hora) {
  document.querySelector('#resumen-agente').textContent = resumenAgente(c)
  const lista = document.querySelector('#etapas')
  lista.replaceChildren(...actividad(c, hora).map(([nombre, detalle, clase], i) => {
    const li = document.createElement('li')
    li.className = clase
    if (clase === 'actual') li.setAttribute('aria-current', 'step')
    const icono = document.createElement('span')
    icono.textContent = clase === 'hecho' ? '✓' : clase === 'alerta' ? '!' : String(i + 1)
    const titulo = document.createElement('b')
    titulo.textContent = nombre
    const info = document.createElement('small')
    info.textContent = detalle
    li.append(icono, titulo, info)
    return li
  }))
}

export function pintarComparacion(c, antes, hora) {
  document.querySelector('#comparativa').classList.toggle('sin-antes', !antes)
  const delta = document.querySelector('#diferencia')
  const cambio = antes ? c.cobertura.faltan - antes.cobertura.faltan : 0
  delta.textContent = !antes ? 'Punto de partida' : cambio === 0 ? 'Sin variación' :
    (Math.abs(cambio) === 1 ? '1 placa' : Math.abs(cambio) + ' placas') + (cambio > 0 ? ' más' : ' menos')
  delta.classList.toggle('sube', cambio > 0)
  for (const [id, lectura] of [['antes', antes], ['ahora', c]]) {
    const contenedor = document.getElementById(id)
    const label = contenedor.querySelector('b')
    if (antes && antes.inicio === c.inicio) {
      label.textContent = id === 'antes' ? (antes.compromiso ? 'Plan anterior' : 'Solo oferta') : 'Con acuerdo'
    } else {
      label.textContent = (id === 'antes' ? 'Antes' : 'Ahora') + (lectura ? ' · ' + hora(lectura.inicio) : '')
    }
    contenedor.querySelector('strong').textContent = lectura ? lectura.cobertura.faltan : '—'
  }
  document.querySelector('#impacto').textContent = c.recepcion && antes && antes.aceptadas !== c.aceptadas
    ? 'Recepción · ' + antes.aceptadas + ' → ' + c.aceptadas + ' placas en bodega'
    : c.aceptadas + ' placas en bodega'
}

// Recreación del canal de consulta de Dani v003. No transcribe mensajes ni envía eventos.
export function vistaDani(c, hora, dia, servidor = false) {
  const { faltan, utiles, a_tiempo } = c.cobertura
  const { fase, oferta, compromiso, recepcion, contexto: ctx } = c
  const opciones = servidor ? [] : compararTurnos(c)
  const ultimo = c.historial.at(-1)
  const fecha = iso => (servidor ? dia(iso) + ' · ' : '') + hora(iso)
  const turno = p => p.cantidad + ' placas a las ' + hora(p.llegada) + (servidor ? ' del ' + dia(p.llegada) : '')
  const pendiente = ['corregir', 'escalada'].includes(fase)
  const entrega = pendiente || fase === 'confirmada' ? compromiso : oferta
  const saldo = faltan ? 'Faltan ' + faltan + ' placas al inicio.' : 'El inicio está cubierto.'
  const via = c.acciones.includes('aprobacion')
  const transporte = recepcion ? 'Recibidas' : pendiente ? 'Último acuerdo' :
    fase === 'oferta' ? 'Oferta' : fase === 'aprobada' ? 'Aprobadas' :
      a_tiempo ? 'A tiempo' : 'Llega tarde'
  let pregunta = '¿Cómo vamos en ' + c.frente.toLowerCase() + '?'
  let mensaje, ruta, borrador
  if (ultimo?.ignorado) {
    pregunta = '¿Vale la respuesta anterior?'
    mensaje = 'Llegó tarde. Se mantiene la decisión vigente.'
    ruta = 'Descarta la respuesta anterior'
  } else if (pendiente) {
    ruta = fase === 'escalada' ? 'Avisa que decide Compras' : 'Espera otra oferta'
    mensaje = fase === 'escalada' ? 'El caso pasó a Compras. ' + saldo : 'Bodega pidió corregir la oferta. Falta la nueva propuesta.'
  } else if (recepcion) {
    pregunta = '¿Ya entraron las placas?'
    ruta = 'Verifica el stock actualizado'
    mensaje = 'Bodega recibió ' + recepcion.cantidad + ' y ahora hay ' + utiles + ' útiles. ' +
      (faltan ? 'Quedan ' + faltan + ' por resolver con Compras.' : saldo)
  } else if (fase === 'aprobada') {
    pregunta = 'Ya aprobé en pantalla. ¿Qué envío?'
    ruta = 'Prepara un borrador'
    mensaje = 'Falta confirmar con el proveedor.'
    borrador = '¿Nos confirman ' + turno(oferta) + ' para ' + c.frente + '?'
  } else if (fase === 'oferta' && via) {
    pregunta = ultimo?.ok_caducado ? '¿Sigue vigente mi OK?' : '¿Qué me propone el proveedor?'
    ruta = ultimo?.ok_caducado ? 'Pide un nuevo OK' : 'Pide el OK de bodega'
    mensaje = (ultimo?.ok_caducado ? 'Caducó porque cambió la oferta.' : 'Hay una propuesta para ' + c.frente + '.') +
      ' ¿Apruebas en pantalla ' + turno(oferta) + '?'
  } else if (servidor) {
    // La bandeja del servidor decide incluso si hay otro tramo o venció el plazo.
    ruta = 'Consulta la bandeja'
    mensaje = saldo + ' ' + utiles + ' útiles y ' + a_tiempo + ' previstas a tiempo.'
  } else if (fase === 'oferta' || !a_tiempo) {
    pregunta = 'Partimos a las ' + hora(c.inicio) + '. ¿Alcanzamos?'
    ruta = 'Propone adelantar la entrega'
    const alternativa = opciones.find(p => p.aTiempo && p.faltan === 0)
    mensaje = 'El camión llega tarde. ' +
      (alternativa ? '¿Pedimos ' + turno(alternativa.oferta) + '?' :
        'La entrega estaría lista a las ' + hora(disponible(oferta, ctx.minutos_hasta_uso)) + '.')
  } else {
    pregunta = '¿Qué confirmó ' + c.proveedor + '?'
    ruta = faltan ? 'Identifica el saldo pendiente' : 'Verifica la cobertura'
    mensaje = 'Confirmó ' + turno(compromiso) + '. ' + (faltan ? 'Quedan ' + faltan + ' por resolver con Compras.' : saldo)
  }
  const cambios = {
    programa: 'Terreno cambió el inicio a las ' + hora(c.inicio) + '. El camión mantiene su horario.',
    oferta: 'El proveedor ofreció ' + turno(oferta) + '. La oferta no suma stock.',
    aprobacion: 'Bodega autorizó ' + turno(oferta) + ' en pantalla. Falta confirmar.',
    confirmacion: compromiso && 'El proveedor comprometió ' + turno(compromiso) + '. El stock sigue en ' + c.aceptadas + '.',
    recepcion: recepcion && 'Bodega aceptó ' + recepcion.cantidad + ' con la guía ' + recepcion.guia + '. Stock y reserva actualizados.',
    silencio: 'Sin respuesta. Compras toma el caso.',
    correccion: 'Bodega pidió una alternativa. Se mantiene el compromiso vigente.'
  }
  const cambio = servidor ? ultimo?.detalle || ultimo?.titulo || 'Consulta el historial del servidor.' :
    ultimo?.ignorado ? 'Respuesta tardía ignorada. El compromiso se conserva.' :
    (cambios[ultimo?.tipo] || 'Sin cambios registrados.') + (ultimo?.ok_caducado ? ' Caducó el OK anterior.' : '')
  return { pregunta, mensaje, ruta, borrador, cambio, opciones,
    inicio: c.frente + ' · ' + fecha(c.inicio),
    stock: utiles + ' de ' + c.aceptadas + ' útiles',
    camion: entrega ? entrega.cantidad + (servidor ? ' · ' : ' a las ') + fecha(entrega.llegada) : 'Sin acuerdo',
    transporte: entrega ? transporte : 'Sin entrega',
    alerta: !recepcion && (fase === 'confirmada' && !a_tiempo || fase === 'oferta' && !via || !!ultimo?.ok_caducado)
  }
}

export function pintarDani(c, hora, dia, servidor) {
  const v = vistaDani(c, hora, dia, servidor)
  const { contexto: ctx, cobertura: k } = c
  const poner = (id, texto) => { document.getElementById(id).textContent = texto }
  poner('mapa-inicio', v.inicio)
  poner('mapa-uso', c.necesarias + ' necesarias')
  poner('mapa-stock', v.stock)
  poner('mapa-reserva', c.reservadas_otro_frente + ' para ' + ctx.otro_frente)
  poner('mapa-camion', v.camion)
  poner('mapa-entrega', v.transporte)
  document.getElementById('mapa-entrega').classList.toggle('tarde', v.alerta)
  document.getElementById('descarga').style.display = c.recepcion ? '' : 'none'
  poner('ruta-dani', v.ruta)
  poner('pregunta', v.pregunta)
  poner('mensaje', v.mensaje)
  document.getElementById('borrador').hidden = !v.borrador
  poner('texto-borrador', v.borrador || '')
  poner('fuente-datos', c.caso + ' · Rev. ' + c.revision + ' · ' +
    (servidor ? 'Estado de prueba del servidor' : 'Ensayo en memoria') +
    '. Las vistas de Nexo indican de dónde saldría cada dato. El recorrido es ilustrativo.')
  const turno = p => p ? p.cantidad + ' placas · ' + dia(p.llegada) + ' a las ' + hora(p.llegada) : 'Sin confirmar'
  const filas = [
    ['Programa', 'cad_programa', c.frente + ' · ' + dia(c.inicio) + ' a las ' + hora(c.inicio)],
    ['Bodega', 'cad_stock_estado', c.aceptadas + ' físicas · ' + c.reservadas_otro_frente + ' para otro frente · ' + k.utiles + ' útiles'],
    ['Entrega', 'cad_entrega_vigente', c.recepcion ? 'Recibida · ' + c.recepcion.guia : turno(c.compromiso)],
    ['Faltante', 'cad_faltante', c.necesarias + ' necesarias · ' + k.a_tiempo + ' por llegar a tiempo · faltan ' + k.faltan],
    ['Propuesta', 'cad_bandeja', turno(c.oferta)]
  ]
  if (Array.isArray(ctx.materiales)) {
    for (const m of ctx.materiales) filas.push([m.sku, 'cad_faltante', m.requerido + ' necesarias · faltan ' + m.faltante])
  }
  document.getElementById('lecturas').replaceChildren(...filas.map(([nombre, vista, dato]) => {
    const fila = document.createElement('div')
    const titulo = document.createElement('dt')
    const origen = document.createElement('code')
    const valor = document.createElement('dd')
    titulo.textContent = nombre
    origen.textContent = vista
    valor.textContent = dato
    fila.append(titulo, valor, origen)
    return fila
  }))
  poner('cambio-datos', v.cambio)
  poner('motivo', c.siguiente)
  document.getElementById('escenarios').hidden = !v.opciones.length
  document.getElementById('opciones-turno').replaceChildren(...v.opciones.map(({ oferta, faltan, aTiempo }) => {
    const tarjeta = document.createElement('div')
    const etiqueta = document.createElement('b')
    etiqueta.textContent = oferta.cantidad + ' a las ' + hora(oferta.llegada)
    tarjeta.className = faltan ? '' : 'completo'
    tarjeta.append(etiqueta, !aTiempo ? 'Llega tarde' : faltan ? 'Faltan ' + faltan : 'Cubre el inicio')
    return tarjeta
  }))
}
