// Lee la conexión a Postgres desde un archivo KEY=VALOR. Nunca imprime ni
// devuelve los valores: solo los entrega al pool de pg.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, resolve } from 'node:path';

export const RUTA_POR_DEFECTO = '~/.config/nexo-handoff/credenciales.env';
const CLAVES = ['PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGSSLROOTCERT', 'PGSSLMODE'];
const LOCALES = new Set(['127.0.0.1', '::1', 'localhost']);
const OBLIGATORIAS = ['PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD'];

export class ErrorConfig extends Error {}

function expandir(ruta) {
  return ruta.startsWith('~/') ? resolve(homedir(), ruta.slice(2)) : resolve(ruta);
}

// Solo toma las claves PG* que usa el servidor; ignora el resto del archivo.
export function parsearEnv(texto) {
  const valores = {};
  for (const linea of texto.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=(.*)$/.exec(linea);
    if (!m || !CLAVES.includes(m[1])) continue;
    let valor = m[2].trim();
    if (/^(['"]).*\1$/.test(valor)) valor = valor.slice(1, -1);
    valores[m[1]] = valor;
  }
  return valores;
}

export function cargarConexion(entorno = process.env) {
  const ruta = expandir(entorno.DESPACHO_DB_ENV || RUTA_POR_DEFECTO);
  let texto;
  try {
    texto = readFileSync(ruta, 'utf8');
  } catch {
    throw new ErrorConfig('No encontré el archivo de conexión indicado por DESPACHO_DB_ENV.');
  }
  const v = parsearEnv(texto);
  const faltan = OBLIGATORIAS.filter((k) => !v[k]);
  if (faltan.length) throw new ErrorConfig(`Faltan claves en el archivo de conexión: ${faltan.join(', ')}.`);
  const puerto = Number.parseInt(v.PGPORT || '5432', 10);
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) throw new ErrorConfig('PGPORT no es válido.');

  // Única excepción a verify-full: PGSSLMODE=disable, y solo contra una base
  // local de pruebas (127.0.0.1, ::1 o localhost). Cualquier otro valor de
  // PGSSLMODE se ignora: el servidor siempre usa verify-full.
  if (v.PGSSLMODE === 'disable') {
    if (!LOCALES.has(v.PGHOST)) {
      throw new ErrorConfig('PGSSLMODE=disable solo se admite para una base local de pruebas (127.0.0.1).');
    }
    return { host: v.PGHOST, port: puerto, database: v.PGDATABASE, user: v.PGUSER, password: v.PGPASSWORD, ssl: false };
  }

  // El certificado puede venir relativo al archivo (como en nexo.py); si no se
  // indica, se busca prod-ca-2021.crt junto al archivo.
  const certificado = v.PGSSLROOTCERT || 'prod-ca-2021.crt';
  const rutaCa = isAbsolute(certificado) ? certificado : resolve(dirname(ruta), certificado);
  let ca;
  try {
    ca = readFileSync(rutaCa, 'utf8');
  } catch {
    throw new ErrorConfig('No encontré el certificado raíz (PGSSLROOTCERT) junto al archivo de conexión.');
  }

  return {
    host: v.PGHOST,
    port: puerto,
    database: v.PGDATABASE,
    user: v.PGUSER,
    password: v.PGPASSWORD,
    // verify-full: valida la cadena contra la CA y el nombre del servidor.
    ssl: { ca, rejectUnauthorized: true, servername: v.PGHOST },
  };
}
