import { aplicar, iniciar, roles, validarCaso, validarContexto } from './modelo.mjs'

export function evento(estado, tipo, datos, revision = estado.revision) {
  return { id: crypto.randomUUID(), caso: estado.caso, revision, rol: roles[tipo], tipo, datos }
}

async function json(url, opciones = {}) {
  const limite = AbortSignal.timeout(8000)
  const r = await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'error',
    ...opciones, signal: opciones.signal ? AbortSignal.any([limite, opciones.signal]) : limite })
  if (!r.ok) throw new Error(r.status === 409 ? 'Revisión vencida. Actualiza el caso.' : 'No se pudo leer el caso (HTTP ' + r.status + ').')
  return r.json()
}

export function local(cargar = async () => Promise.all([json('./caso.json'), json('./simulacion.json')])) {
  let estado
  return {
    async leer() {
      const [caso, config] = await cargar()
      estado = iniciar(caso, config)
      return estado
    },
    async enviar(e) {
      estado = aplicar(estado, e)
      return estado
    }
  }
}

// Contrato propuesto para Carlos. El servidor decide la cobertura y las acciones válidas.
export function servidor(api, caso, control = false) {
  if (control && api !== '/simulacion') throw new Error('El control solo funciona en el ensayo local')
  async function consultar(ruta, opciones) {
    const c = await json(api + ruta, opciones)
    validarCaso(c)
    validarContexto(c.contexto)
    if (c.caso !== caso || !c.simulado || (control && !c.ensayo_equipo) ||
        typeof c.siguiente !== 'string' || !c.siguiente.trim() ||
        (c.antes != null && (!Number.isFinite(Date.parse(c.antes.inicio)) ||
          !['utiles','a_tiempo','faltan'].every(k => Number.isSafeInteger(c.antes.cobertura?.[k])))) ||
        !Array.isArray(c.historial) || !Array.isArray(c.acciones) ||
        c.historial.some(e => !e?.tipo || !e.datos || !Number.isInteger(e.revision)) ||
        !['oferta','aprobada','confirmada','recibida','corregir','escalada'].includes(c.fase) ||
        !['utiles','faltan','a_tiempo','saldo'].every(k => Number.isSafeInteger(c.cobertura?.[k]) && c.cobertura[k] >= 0)) {
      throw new Error('Se requiere el estado completo del caso de prueba. Revisa la conexión con el servidor.')
    }
    return c
  }
  return {
    leer: signal => consultar('/caso?caso=' + encodeURIComponent(caso), { signal }),
    reiniciar() {
      if (!control) throw new Error('Solo el control de ensayo puede reiniciar')
      return consultar('/reiniciar', { method: 'POST' })
    },
    enviar(e) {
      const bodega = ['aprobacion', 'correccion'].includes(e.tipo)
      if (e.caso !== caso || !Object.hasOwn(roles, e.tipo) || e.rol !== roles[e.tipo] || bodega === control) {
        throw new Error('En servidor solo se envían decisiones de bodega del caso simulado.')
      }
      return consultar('/eventos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(e)
      })
    }
  }
}
