// Referencia local del caso de las planchas. Sin conexiones ni envíos.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const leer = archivo => JSON.parse(readFileSync(new URL(archivo, import.meta.url), 'utf8'))
const sumar = filas => filas.reduce((total, fila) => total + fila.cantidad, 0)
const obra = leer('obra.json')
const eventos = leer('eventos.json')
const partida = obra.programa.find(x => x.partida === eventos.cambio.partida)
const despacho = obra.entregas_pendientes.find(x => x.id === 'D-421')
const oc = obra.ordenes.find(x => x.oc === despacho.oc && x.sku === despacho.sku)
const material = obra.inventario.find(x => x.sku === despacho.sku)
const necesidad = obra.requerimientos.find(x => x.partida === partida.partida && x.sku === material.sku)
const otrasReservas = obra.reservas.filter(x => x.sku === material.sku && x.partida !== partida.partida)
const libre = material.fisico_util - sumar(otrasReservas)
const inicio = eventos.cambio.inicio
const ahora = Date.parse(obra.ahora)
const hora = 3_600_000

assert.equal(despacho.partida, partida.partida)
assert.equal(oc.cantidad - oc.recibidas, despacho.cantidad)
assert.equal(libre, 60)

const ventanas = obra.bodega.ventanas_para_oc_421
const turno = ventanas
  .filter(x => Date.parse(x.recepcion) >= ahora && Date.parse(x.recepcion) < Date.parse(inicio))
  .filter(x => x.capacidad_libre_planchas >= despacho.cantidad)
  .sort((a, b) => Date.parse(b.recepcion) - Date.parse(a.recepcion))[0]
assert.ok(turno, 'La obra de ejemplo debe tener una ventana para adelantar la entrega')
const limite = Date.parse(turno.recepcion) - oc.aviso_horas_corridas * hora
const horas = (limite - ahora) / hora
assert.equal(horas, 6)
assert.ok(Date.parse(eventos.alternativas.silencio.momento) < limite, 'Escalar antes del corte')

const formato = new Intl.DateTimeFormat('es-CL', {
  timeZone: obra.obra.zona_horaria, weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})
console.log(obra.obra.nombre, '·', partida.actividad, '·', partida.frente)
console.log('Último turno viable', formato.format(new Date(turno.recepcion)),
  '· Decidir antes del', formato.format(limite), '· Margen', horas, 'h')

// Cada fila es una proyección independiente. El stock físico nunca se modifica aquí.
const filas = []
function evaluar(escenario, inicioUso, entregas, esperado) {
  assert.equal(sumar(entregas), oc.cantidad - oc.recibidas, 'Conservar el saldo de la OC')
  const aTiempo = sumar(entregas.filter(x =>
    x.estado === 'confirmada' && Date.parse(x.recepcion) < Date.parse(inicioUso)
  ))
  const faltan = Math.max(0, necesidad.cantidad - libre - aTiempo)
  assert.equal(faltan, esperado, escenario)
  filas.push({ escenario, libre, aTiempo, faltan })
}

// Simula el resultado final solo si ambas partes aceptaron las condiciones.
function proyectarAcuerdo({ cantidad, recepcion }) {
  assert.equal(recepcion, turno.recepcion)
  assert.ok(cantidad > 0 && cantidad <= despacho.cantidad)
  return [
    { ...despacho, cantidad, recepcion },
    { ...despacho, cantidad: despacho.cantidad - cantidad }
  ].filter(x => x.cantidad > 0)
}

const total = eventos.secuencia.find(x => x.tipo === 'confirmacion')
const parcial = eventos.alternativas.parcial
evaluar('Antes del cambio', partida.inicio, [despacho], 0)
evaluar('Partida adelantada', inicio, [despacho], 60)
evaluar('OK de bodega sin confirmación', inicio, [despacho], 60)
evaluar('Proveedor confirma las 60', inicio, proyectarAcuerdo(total), 0)
evaluar('Parcial de 40 ya aprobado y confirmado', inicio, proyectarAcuerdo(parcial), 20)
evaluar('Silencio del proveedor', inicio, [despacho], 60)
evaluar('Terreno revierte antes del acuerdo', eventos.alternativas.reversion.inicio, [despacho], 0)
console.table(filas)
