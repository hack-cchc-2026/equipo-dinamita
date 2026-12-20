import { aplicar, instantanea } from './modelo.mjs'
import { evento } from './adaptador.mjs'

// El recorrido es independiente del adaptador activo. No escribe en la sesión de bodega.
export function crearGuion(base, hora) {
  const [alternativo, original] = base.contexto.inicios
  const [inicial, total, parcial] = base.contexto.ofertas
  let caso = base
  const pasos = []
  function paso(tipo, datos, titulo, relato) {
    caso = aplicar(caso, evento(caso, tipo, datos))
    if (titulo) pasos.push({ caso, titulo, relato })
  }
  paso('programa', { inicio: alternativo })
  paso('aprobacion', inicial)
  paso('confirmacion', inicial, 'El proveedor ya confirmó',
    'La entrega de las ' + hora(inicial.llegada) + ' alcanza a llegar al frente antes de las ' + hora(alternativo) + '.')
  paso('programa', { inicio: original }, 'Terreno adelanta la partida',
    'Solo cambió el inicio. El camión sigue programado para las ' + hora(inicial.llegada) + '.')
  paso('oferta', total, 'El proveedor ofrece un adelanto',
    'Hay una alternativa para cubrir la partida. Bodega debe validar la descarga.')
  paso('aprobacion', total, 'Bodega da su OK',
    'La autorización todavía necesita la confirmación del proveedor.')
  paso('oferta', parcial, 'La contraoferta invalida el OK',
    'El proveedor reduce la cantidad. El último acuerdo sigue vigente hasta que ambas partes acepten el cambio.')
  paso('aprobacion', parcial, 'Bodega aprueba el parcial',
    'La nueva autorización solo vale para esta cantidad y este horario.')
  paso('confirmacion', parcial, 'El proveedor confirma',
    'Cambia la cobertura prevista. El inventario físico sigue igual.')
  paso('recepcion', { ...parcial, guia: 'SIM-' + caso.revision }, 'Bodega registra la recepción',
    'Las placas pasan de comprometidas a recibidas. Compras debe resolver el saldo con terreno.')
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
  document.querySelector('#comparativa h2').textContent = !antes ? 'Impacto en obra' :
    antes.inicio === c.inicio ? 'Efecto del acuerdo' : 'Cambio de inicio'
  const delta = document.querySelector('#diferencia')
  const cambio = antes ? c.cobertura.faltan - antes.cobertura.faltan : 0
  delta.textContent = !antes ? 'Punto de partida' : cambio === 0 ? 'Sin variación' :
    (Math.abs(cambio) === 1 ? 'Falta 1 placa' : 'Faltan ' + Math.abs(cambio) + ' placas') + (cambio > 0 ? ' más' : ' menos')
  delta.classList.toggle('sube', cambio > 0)
  for (const [id, lectura] of [['antes', antes], ['ahora', c]]) {
    const contenedor = document.getElementById(id)
    contenedor.querySelector('time').textContent = lectura ? hora(lectura.inicio) : '—'
    contenedor.querySelector('strong').textContent = lectura ? lectura.cobertura.faltan : '—'
    contenedor.querySelector('small').textContent = lectura ?
      lectura.cobertura.utiles + ' útiles + ' + lectura.cobertura.a_tiempo + ' a tiempo' : 'Sin lectura previa'
    contenedor.querySelector('em').textContent = lectura ? 'placas faltantes' : ''
  }
  document.querySelector('#impacto').textContent = !antes ?
    c.aceptadas + ' placas aceptadas. Cambia el inicio para comparar.' :
    antes.aceptadas === c.aceptadas ? 'Las ' + c.aceptadas + ' placas aceptadas siguen en bodega.' :
      'Recepción registrada · ' + antes.aceptadas + ' → ' + c.aceptadas + ' placas aceptadas.'
}
