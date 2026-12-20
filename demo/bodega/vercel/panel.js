// Función de solo lectura para el panel publicado. Usa la misma consulta y la misma
// validación que el servidor local. La credencial es la de un rol que solo lee.
import pg from 'pg'
import { crearLector } from './_lectura.js'
import { ca, sql } from './_datos.js'

const env = process.env
const pool = new pg.Pool({
  host: env.PGHOST, port: Number(env.PGPORT), user: env.PGUSER,
  password: env.PGPASSWORD, database: env.PGDATABASE,
  ssl: { ca, rejectUnauthorized: true }, application_name: 'despacho-panel-publicado',
  max: 1, idleTimeoutMillis: 4000, connectionTimeoutMillis: 5000, query_timeout: 6500
})
pool.on('error', () => {})
const base = crearLector(pool, sql, env.DESPACHO_CASO || 'CANT-P4')

export default async function panel(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.method !== 'GET') {
    res.statusCode = 405
    return res.end()
  }
  try {
    const lectura = await base.leer()
    // Un segundo en la red de Vercel: todas las pantallas comparten una lectura por segundo.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=1')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.statusCode = 200
    res.end(JSON.stringify(lectura))
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    res.statusCode = 503
    res.end()
  }
}
