import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { conectarBase } from './lectura.mjs'

const archivos = new Map([
  ['directo.html', 'text/html'], ['directo.css', 'text/css'], ['panel.mjs', 'text/javascript']
])

// Una interfaz de lectura independiente del ensayo. No hay rutas de escritura.
export function crearDirecto(base) {
  const s = createServer(async (req, res) => {
    const origen = '127.0.0.1:' + req.socket.localPort
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
    if (req.headers.host !== origen || (req.headers.origin && req.headers.origin !== 'http://' + origen)) {
      return res.writeHead(403).end()
    }
    if (req.method !== 'GET') return res.writeHead(405).end()
    const ruta = req.url.split('?')[0]
    try {
      if (ruta === '/api/panel') {
        const lectura = await base.leer()
        return res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(lectura))
      }
      // Los enlaces antiguos al proyector llevan al panel conectado, incluso con ?guion=1.
      const nombre = ['/', '/ensayo.html'].includes(ruta) ? 'directo.html' : ruta.slice(1)
      if (!archivos.has(nombre)) return res.writeHead(404).end()
      const archivo = await readFile(new URL(nombre, import.meta.url))
      res.writeHead(200, { 'Content-Type': archivos.get(nombre) + '; charset=utf-8' }).end(archivo)
    } catch {
      res.writeHead(503).end()
    }
  })
  s.on('close', () => base.cerrar())
  return s
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const s = crearDirecto(await conectarBase())
    s.on('error', () => { console.error('No se pudo abrir el puerto local.'); process.exitCode = 1 })
    s.listen(Number(process.argv[2] || 4173), '127.0.0.1', () => {
      console.log('Despacho · http://127.0.0.1:' + s.address().port + '/ · Solo lectura')
    })
  } catch {
    console.error('No se pudo iniciar el panel. Revisa el entorno de PostgreSQL y su certificado.')
    process.exitCode = 1
  }
}
