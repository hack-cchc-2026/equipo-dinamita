// Acceso a Postgres. La cuenta disponible es propietaria del esquema, así que el
// solo-lectura se impone aquí: cada consulta corre en BEGIN READ ONLY y termina
// siempre en ROLLBACK.
import pg from 'pg';

const OID_DATE = 1082;

// Las fechas sin hora quedan como texto AAAA-MM-DD para no correrlas de día.
const tipos = {
  getTypeParser(oid, formato) {
    if (oid === OID_DATE) return (valor) => valor;
    return pg.types.getTypeParser(oid, formato);
  },
};

export const PREPARAR_TRANSACCION = [
  'begin read only',
  "set local statement_timeout = '5s'",
  "set local lock_timeout = '2s'",
  "set local idle_in_transaction_session_timeout = '10s'",
  'set local search_path = pg_catalog',
].join('; ');

export function crearPool(conexion) {
  const pool = new pg.Pool({
    ...conexion,
    max: 2, // la cuenta admite 5 conexiones en total y la comparte el equipo
    idleTimeoutMillis: 3000,
    connectionTimeoutMillis: 10000,
    query_timeout: 8000,
    allowExitOnIdle: true,
    application_name: 'despacho_mcp',
    types: tipos,
  });
  // Un error en una conexión ociosa no debe botar el proceso. Solo se registra el código.
  pool.on('error', (err) => {
    process.stderr.write(`[despacho-mcp] conexión ociosa descartada (${err?.code || 'sin código'})\n`);
  });
  return pool;
}

// Varias consultas parametrizadas dentro de una misma transacción de solo
// lectura (la pantalla de bodega necesita saber si el motor existe y después
// leer el caso con la variante que corresponde). Termina siempre en ROLLBACK.
export async function leerSoloLectura(pool, trabajo) {
  const cliente = await pool.connect();
  let roto = null;
  try {
    await cliente.query(PREPARAR_TRANSACCION);
    return await trabajo(async (sql, parametros = []) => (await cliente.query({ text: sql, values: parametros })).rows);
  } catch (err) {
    roto = err;
    throw err;
  } finally {
    try {
      await cliente.query('rollback');
    } catch (err) {
      roto = roto || err;
    }
    cliente.release(roto ? true : undefined);
  }
}

// Camino de escritura, separado y estrecho. Solo ejecuta las llamadas fijas que
// recibe en `llamadas` (nombre → SQL que invoca una función nexo.cad_registrar_*)
// y lecturas de la lista `lecturas`. Toma el mismo candado consultivo que el
// motor, así que la comprobación de revisión y la llamada son atómicas frente a
// Dani u otra pantalla. Hace COMMIT aunque el motor rechace (el motor anota sus
// rechazos en cad_registro); hace ROLLBACK si algo lanza una excepción.
export const PREPARAR_ESCRITURA = [
  'begin read write',
  "set local statement_timeout = '8s'",
  "set local lock_timeout = '3s'",
  "set local idle_in_transaction_session_timeout = '10s'",
  'set local search_path = pg_catalog',
].join('; ');
export const CANDADO_MOTOR = "select pg_advisory_xact_lock(hashtext('nexo.cad_motor'))";

export async function transaccionMotor(pool, { llamadas, lecturas }, trabajo) {
  const cliente = await pool.connect();
  let roto = null;
  let terminada = false;
  try {
    await cliente.query(PREPARAR_ESCRITURA);
    await cliente.query(CANDADO_MOTOR);
    const leer = async (sql, parametros = []) => {
      if (!lecturas.includes(sql)) throw new Error('Lectura no permitida en el camino de escritura.');
      return (await cliente.query({ text: sql, values: parametros })).rows;
    };
    const llamar = async (nombre, parametros) => {
      const sql = Object.hasOwn(llamadas, nombre) ? llamadas[nombre] : null;
      if (!sql) throw new Error('Llamada al motor no permitida.');
      const filas = (await cliente.query({ text: sql, values: parametros })).rows;
      return filas[0]?.r ?? null;
    };
    const resultado = await trabajo({ leer, llamar });
    await cliente.query('commit');
    terminada = true;
    return resultado;
  } catch (err) {
    roto = err;
    throw err;
  } finally {
    if (!terminada) {
      try {
        await cliente.query('rollback');
      } catch (err) {
        roto = roto || err;
      }
    }
    cliente.release(roto ? true : undefined);
  }
}

// Ejecuta una consulta parametrizada dentro de una transacción de solo lectura.
export async function consultarSoloLectura(pool, sql, parametros = []) {
  const cliente = await pool.connect();
  let roto = null;
  try {
    await cliente.query(PREPARAR_TRANSACCION);
    const resultado = await cliente.query({ text: sql, values: parametros });
    return resultado.rows;
  } catch (err) {
    roto = err;
    throw err;
  } finally {
    try {
      await cliente.query('rollback');
    } catch (err) {
      roto = roto || err;
    }
    // Si algo falló, la conexión se destruye en vez de volver al pool.
    cliente.release(roto ? true : undefined);
  }
}
