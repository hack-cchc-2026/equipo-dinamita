import { readFile as leer } from 'node:fs/promises'
import pg from 'pg'

export async function conectarBase() {
  const env = process.env
  if (env.PGSSLMODE !== 'verify-full' || !env.PGSSLROOTCERT || !env.PGHOST ||
      !env.PGUSER || !env.PGPASSWORD || !env.PGDATABASE || !env.PGPORT) {
    throw new Error('Falta la configuración local de PostgreSQL con TLS.')
  }
  const ca = await leer(env.PGSSLROOTCERT, 'utf8')
  const sql = await leer(new URL('./panel.sql', import.meta.url), 'utf8')
  const pool = new pg.Pool({
    host: env.PGHOST, port: Number(env.PGPORT), user: env.PGUSER,
    password: env.PGPASSWORD, database: env.PGDATABASE,
    ssl: { ca, rejectUnauthorized: true }, application_name: 'despacho-panel-lectura',
    max: 1, idleTimeoutMillis: 12000, connectionTimeoutMillis: 5000, query_timeout: 6500
  })
  pool.on('error', () => console.warn('Se perdió la conexión inactiva.'))
  return crearLector(pool, sql, env.DESPACHO_CASO || 'CANT-P4')
}

// La misma lectura para el servidor local y para la función publicada.
export function crearLector(pool, sql, caso) {
  async function consultar() {
    const cliente = await pool.connect()
    let descartar = true
    try {
      await cliente.query('BEGIN READ ONLY')
      await cliente.query("SET LOCAL statement_timeout = '5s'")
      const { rows } = await cliente.query(sql, [caso])
      await cliente.query('ROLLBACK')
      descartar = false
      const fila = rows[0]
      if (!fila?.programa?.length || !fila.materiales?.length ||
          !fila.obra?.ahora || !fila.lectura || (fila.caso.propuesta_evento && !fila.propuesta)) {
        throw new Error('Lectura incompleta.')
      }
      return fila
    } finally {
      cliente.release(descartar)
    }
  }
  // Consolidar pestañas simultáneas, sin devolver datos antiguos ante un error.
  let pendiente
  return {
    leer() {
      pendiente ??= consultar().finally(() => { pendiente = null })
      return pendiente
    },
    cerrar: () => pool.end()
  }
}
