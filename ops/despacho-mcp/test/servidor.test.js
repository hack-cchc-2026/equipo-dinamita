import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import { consultarSoloLectura, PREPARAR_TRANSACCION } from '../src/db.js';
import { HERRAMIENTAS } from '../src/herramientas.js';
import { crearServidorMcp, ejecutarHerramienta } from '../src/mcp.js';
import { mensajeSeguro, registro } from '../src/errores.js';
import { cargarConexion, parsearEnv } from '../src/config.js';
import { dia, momento, numero, compactar, duracion } from '../src/formato.js';
import { tokenValido } from '../src/servidor.js';

// Directorio de contactos de prueba: nunca el archivo real del usuario.
const DIR_CONTACTOS = mkdtempSync(join(tmpdir(), 'despacho-dir-'));
writeFileSync(join(DIR_CONTACTOS, 'contactos.json'), JSON.stringify({ 'BOD-01': '+56911112222' }));
process.env.DESPACHO_CONTACTOS = join(DIR_CONTACTOS, 'contactos.json');
const ARGS_MINIMOS = { quien_escribe: { numero: '+56911112222' } };

const herramienta = (n) => HERRAMIENTAS.find((h) => h.nombre === n);

// Pool falso de pg: registra cada consulta y cómo se libera el cliente.
function poolFalso({ filas = [], fallaEn = null } = {}) {
  const registroConsultas = [];
  const liberaciones = [];
  return {
    registroConsultas,
    liberaciones,
    async connect() {
      return {
        async query(q) {
          const texto = typeof q === 'string' ? q : q.text;
          registroConsultas.push({ texto, valores: typeof q === 'string' ? undefined : q.values });
          if (fallaEn && fallaEn(texto)) {
            throw Object.assign(new Error('connect ETIMEDOUT db.secreto.example password=hunter2 at postgres://u:p@h/db'), { code: 'ETIMEDOUT' });
          }
          return { rows: /^\s*(begin|rollback)/i.test(texto) ? [] : filas };
        },
        release(destruir) {
          liberaciones.push(destruir);
        },
      };
    },
  };
}

test('cada herramienta corre en BEGIN READ ONLY con timeouts y termina en ROLLBACK', async () => {
  for (const def of HERRAMIENTAS) {
    const pool = poolFalso();
    const consultar = (sql, p) => consultarSoloLectura(pool, sql, p);
    const r = await ejecutarHerramienta(def, ARGS_MINIMOS[def.nombre] ?? {}, consultar);
    assert.ok(!r.isError, `${def.nombre}: ${r.content?.[0]?.text}`);
    const [preparar, consulta, cierre] = pool.registroConsultas;
    assert.equal(pool.registroConsultas.length, 3, def.nombre);
    assert.equal(preparar.texto, PREPARAR_TRANSACCION);
    assert.match(preparar.texto, /^begin read only;/);
    assert.match(preparar.texto, /statement_timeout = '5s'/);
    assert.match(preparar.texto, /lock_timeout = '2s'/);
    assert.equal(consulta.texto, def.sql);
    assert.ok(Array.isArray(consulta.valores));
    assert.equal(cierre.texto, 'rollback');
    assert.deepEqual(pool.liberaciones, [undefined]);
    assert.doesNotMatch(def.sql, /\b(insert|update|delete|drop|alter|create|grant|truncate)\b/i);
    assert.equal(def.modo, 'lectura');
  }
});

test('si la consulta falla, igual hace ROLLBACK y destruye la conexión', async () => {
  const pool = poolFalso({ fallaEn: (t) => t.includes('cad_stock_estado') });
  const r = await ejecutarHerramienta(herramienta('stock'), {}, (sql, p) => consultarSoloLectura(pool, sql, p));
  assert.equal(r.isError, true);
  assert.equal(pool.registroConsultas.at(-1).texto, 'rollback');
  assert.deepEqual(pool.liberaciones, [true]);
});

test('los errores se limpian antes de llegar al cliente y al registro', async () => {
  const pool = poolFalso({ fallaEn: (t) => t.startsWith('begin') });
  const r = await ejecutarHerramienta(herramienta('reloj'), {}, (sql, p) => consultarSoloLectura(pool, sql, p));
  const texto = r.content[0].text;
  assert.equal(r.isError, true);
  for (const secreto of ['secreto', 'hunter2', 'postgres://', 'password']) assert.ok(!texto.includes(secreto), secreto);
  assert.match(texto, /No pude conectarme/);
  assert.match(texto, /no las inventes/);
  const err = Object.assign(new Error('password authentication failed for user "nexo_fable.abc"'), { code: '28P01' });
  assert.ok(!mensajeSeguro(err).texto.includes('nexo_fable'));
  assert.equal(registro('x', err), '[despacho-mcp] x: acceso (28P01)\n');
  assert.equal(mensajeSeguro(Object.assign(new Error('canceling statement'), { code: '57014' })).clase, 'tiempo');
});

test('la validación rechaza entradas malas y acepta las buenas', async () => {
  let llamadas = 0;
  const consultar = async () => {
    llamadas += 1;
    return [];
  };
  const malas = [
    ['faltante', { piso: 0 }],
    ['faltante', { piso: 4.5 }],
    ['faltante', { piso: '4' }],
    ['faltante', { revision: 100 }],
    ['faltante', { edt: '4.4.1; drop table x' }],
    ['viabilidad', { caso: "IDEN-1847' or 1=1 --" }],
    ['viabilidad', { caso: 'X'.repeat(40) }],
    ['piezas', { oc: 'OC-18x7' }],
    ['piezas', { frente: 'AB' }],
    ['stock', { sku: 'YC ST15' }],
    ['contactos', { rol: 'gerente' }],
    ['reloj', { extra: 1 }],
    ['casos_pendientes', { incluir_sin_accion: 'si' }],
  ];
  for (const [nombre, args] of malas) {
    const r = await ejecutarHerramienta(herramienta(nombre), args, consultar);
    assert.equal(r.isError, true, `${nombre} ${JSON.stringify(args)}`);
    assert.match(r.content[0].text, /^Entrada no válida/);
  }
  assert.equal(llamadas, 0);

  const capturas = [];
  const capturar = async (sql, p) => {
    capturas.push(p);
    return [];
  };
  await ejecutarHerramienta(herramienta('piezas'), { oc: '1847', frente: 'a' }, capturar);
  await ejecutarHerramienta(herramienta('viabilidad'), { caso: 'iden-1847' }, capturar);
  await ejecutarHerramienta(herramienta('faltante'), { piso: 4, revision: 1 }, capturar);
  assert.deepEqual(capturas, [['OC-1847', 'A'], ['IDEN-1847', null], [1, 4, null, null]]);
});

test('formato de fechas en America/Santiago, números y limpieza de nulos', () => {
  assert.deepEqual(momento(new Date('2027-12-16T15:00:00Z')), { texto: 'jue 16-dic 12:00', iso: '2027-12-16T12:00:00-03:00' });
  assert.deepEqual(momento(new Date('2027-07-01T12:30:00Z')), { texto: 'jue 1-jul 08:30', iso: '2027-07-01T08:30:00-04:00' });
  assert.deepEqual(dia('2027-12-20'), { texto: 'lun 20-dic', iso: '2027-12-20' });
  assert.equal(momento(null), undefined);
  assert.equal(numero(1048), '1.048');
  assert.equal(numero(1500000), '1.500.000');
  assert.equal(duracion(390), '6 h 30 min');
  assert.equal(duracion(-45), '45 min');
  assert.deepEqual(compactar({ a: null, b: 0, c: false, d: [], e: { f: undefined, g: 'x' } }), { b: 0, c: false, d: [], e: { g: 'x' } });
});

test('resumen de piezas y stock usa solo números de la consulta', async () => {
  const filasPiezas = [{
    caso: 'IDEN-1847', oc: 'OC-1847', frente: 'A', frente_descripcion: 'Fachada norte', acordadas: 20, carga_version: 1,
    en_carga: 10, requeridas_frente: 10, faltan: ['A10 Rev. B'], sobran: ['B1 Rev. B'], carga: ['A1 Rev. B'],
  }];
  const r = await ejecutarHerramienta(herramienta('piezas'), { oc: 'OC-1847' }, async () => filasPiezas);
  const datos = JSON.parse(r.content[0].text);
  assert.equal(datos.resumen, 'OC-1847, frente A: la carga v1 de planta trae 10 de 20 piezas acordadas y el frente requiere 10. Faltan A10 Rev. B. Sobran B1 Rev. B.');
  const s = await ejecutarHerramienta(herramienta('stock'), { sku: 'YC-ST15' }, async () => [{
    sku: 'YC-ST15', descripcion: 'Plancha', unidad: 'plancha', contado_en: null, conteo_util: 280, recibido: 0,
    fisico: 280, bloqueado: 0, reservado: 262, libre: 18, comprometido: 1048,
  }]);
  const st = JSON.parse(s.content[0].text);
  assert.match(st.resumen, /físico 280, reservado 262, libre 18 y comprometido por llegar 1\.048/);
  assert.equal(st.materiales[0].contado_en, undefined);
});

test('tools/list expone 11 herramientas de solo lectura con descripción en español', async () => {
  const servidor = crearServidorMcp(async () => []);
  const [a, b] = InMemoryTransport.createLinkedPair();
  await servidor.connect(a);
  const cliente = new Client({ name: 'prueba', version: '0' });
  await cliente.connect(b);
  const { tools } = await cliente.listTools();
  assert.equal(tools.length, 11);
  for (const t of tools) {
    assert.equal(t.annotations.readOnlyHint, true, t.name);
    assert.equal(t.annotations.destructiveHint, false, t.name);
    assert.match(t.description, /no de tu memoria/);
  }
  const r = await cliente.callTool({ name: 'faltante', arguments: { piso: -1 } });
  assert.equal(r.isError, true);
  await cliente.close();
});

test('configuración: lee solo claves PG y resuelve el certificado junto al archivo', () => {
  const v = parsearEnv('PGHOST=h\nDATABASE_URL=postgres://x\nPGPASSWORD="p=1"\n# c\nOTRA=1\n');
  assert.deepEqual(v, { PGHOST: 'h', PGPASSWORD: 'p=1' });
  const dir = mkdtempSync(join(tmpdir(), 'despacho-'));
  writeFileSync(join(dir, 'c.env'), 'PGHOST=db.example\nPGPORT=5432\nPGDATABASE=postgres\nPGUSER=u\nPGPASSWORD=p\nPGSSLROOTCERT=ca.crt\n');
  writeFileSync(join(dir, 'ca.crt'), 'CERT');
  const c = cargarConexion({ DESPACHO_DB_ENV: join(dir, 'c.env') });
  assert.equal(c.ssl.ca, 'CERT');
  assert.equal(c.ssl.rejectUnauthorized, true);
  assert.equal(c.port, 5432);
  assert.throws(() => cargarConexion({ DESPACHO_DB_ENV: join(dir, 'no.env') }), (e) => !e.message.includes(dir));
});

test('HTTP: token bearer obligatorio y comparación estricta', () => {
  const token = 'a'.repeat(40);
  assert.equal(tokenValido(`Bearer ${token}`, token), true);
  assert.equal(tokenValido(`Bearer ${token}x`, token), false);
  assert.equal(tokenValido(undefined, token), false);
  const servidor = fileURLToPath(new URL('../src/servidor.js', import.meta.url));
  const sin = spawnSync(process.execPath, [servidor, '--http', '18999'], { env: { PATH: process.env.PATH }, timeout: 5000 });
  assert.equal(sin.status, 2);
  assert.match(sin.stderr.toString(), /DESPACHO_MCP_TOKEN/);
});
