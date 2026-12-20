import { readFile } from 'node:fs/promises'
import { iniciar, aplicar } from './modelo.mjs'
import { evento } from './adaptador.mjs'

// Ejemplo reproducible del intercambio propuesto, sin servidor ni envíos.
const leer = async f => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'))
const inicial = iniciar(await leer('caso.json'), await leer('simulacion.json'))
const inicio = inicial.contexto.inicios[0]
const consulta = aplicar(inicial, { ...evento(inicial, 'programa', { inicio }), id: 'ejemplo-terreno' })
const solicitud = { ...evento(consulta, 'aprobacion', consulta.oferta), id: 'ejemplo-bodega' }
const respuesta = aplicar(consulta, solicitud)
console.log(JSON.stringify({ consulta, solicitud, respuesta }, null, 2))
