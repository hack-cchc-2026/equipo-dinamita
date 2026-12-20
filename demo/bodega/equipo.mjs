import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { crearServidor } from './abrir.mjs'
import { iniciar, aplicar } from './modelo.mjs'

// Banco de prueba de dos ventanas. Todo queda en memoria en este proceso local.
export async function crearEquipo() {
  const leer = async f => JSON.parse(await readFile(new URL(f, import.meta.url), 'utf8'))
  const caso = await leer('caso.json')
  const config = await leer('simulacion.json')
  let estado = iniciar(caso, config)
  return crearServidor(async (req, res) => {
    const responder = (status = 200) => res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'
    }).end(JSON.stringify(status === 200 ? { ...estado, ensayo_equipo: true } : { status }))
    const origen = 'http://127.0.0.1:' + req.socket.localPort
    const url = new URL(req.url, origen)
    const control = url.pathname.startsWith('/simulacion/')
    const ruta = url.pathname.slice(control ? '/simulacion'.length : '/api'.length)
    if (req.method === 'GET' && ruta === '/caso' && url.searchParams.get('caso') === caso.caso) return responder()
    if (req.method !== 'POST' || req.headers.origin !== origen) return responder(403)
    if (control && ruta === '/reiniciar') {
      estado = iniciar({ ...caso, revision: estado.revision + 1 }, config)
      return responder()
    }
    if (ruta !== '/eventos') return responder(404)
    try {
      let body = ''
      for await (const chunk of req.setEncoding('utf8')) {
        body += chunk
        if (body.length > 8192) return responder(413)
      }
      const { id, caso: clave, revision, rol, tipo, datos } = JSON.parse(body)
      const decision = ['aprobacion', 'correccion'].includes(tipo)
      if (control === decision) return responder(403)
      if (!control && revision !== estado.revision && !estado.historial.some(e => e.id === id)) return responder(409)
      estado = aplicar(estado, { id, caso: clave, revision, rol, tipo, datos })
      responder()
    } catch {
      responder(400)
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const servidor = await crearEquipo()
  servidor.listen(Number(process.argv[2] || 4174), '127.0.0.1', () => {
    const base = 'http://127.0.0.1:' + servidor.address().port + '/ensayo.html'
    console.log('Bodega     ' + base + '?modo=servidor&presentar=1')
    console.log('Control    ' + base + '?modo=control')
  })
}
