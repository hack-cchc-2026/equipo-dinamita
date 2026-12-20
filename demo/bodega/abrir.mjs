import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

// Servir únicamente los recursos públicos del ensayo, nunca la raíz del repositorio.
const archivos = new Map([
  ['ensayo.html', 'text/html'], ['estilos.css', 'text/css'], ['app.mjs', 'text/javascript'],
  ['adaptador.mjs', 'text/javascript'], ['modelo.mjs', 'text/javascript'], ['presentacion.mjs', 'text/javascript'],
  ['caso.json', 'application/json'], ['simulacion.json', 'application/json']
])
export function crearServidor(ensayoEquipo) {
  return createServer(async (req, res) => {
    const ruta = req.url.split('?')[0]
    if (ensayoEquipo && (ruta.startsWith('/api/') || ruta.startsWith('/simulacion/'))) {
      return ensayoEquipo(req, res)
    }
    const nombre = ruta === '/' ? 'ensayo.html' : ruta.slice(1)
    if (req.method !== 'GET' || !archivos.has(nombre)) return res.writeHead(404).end()
    try {
      const cuerpo = await readFile(new URL(nombre, import.meta.url))
      res.writeHead(200, { 'Content-Type': archivos.get(nombre) + '; charset=utf-8',
        'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).end(cuerpo)
    } catch {
      res.writeHead(500).end('No se pudo abrir el archivo del ensayo')
    }
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = crearServidor()
  s.listen(Number(process.argv[2] || 4173), '127.0.0.1', () => {
    console.log('Despacho · http://127.0.0.1:' + s.address().port + '/ensayo.html')
  })
}
