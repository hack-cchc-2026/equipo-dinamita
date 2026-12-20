// Puente de la pantalla de bodega con pg falso: mapeo, validación, 409,
// duplicados, motor ausente, seguridad HTTP y camino de escritura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { armarEstado, decidir, esquemaEvento, Rechazo, SQL_CLAVE_ACEPTADA, SQL_ESTADO_BASE, SQL_ESTADO_MOTOR,
  SQL_MOTOR_PRESENTE, LLAMADAS } from '../src/bodega.js';
import { crearPuente } from '../src/api.js';
import { transaccionMotor, PREPARAR_ESCRITURA, CANDADO_MOTOR } from '../src/db.js';
import { cargarConexion } from '../src/config.js';
import { validarCaso, validarContexto } from '../../../demo/bodega/modelo.mjs';
import { evento, servidor } from '../../../demo/bodega/adaptador.mjs';

const FILAS = JSON.parse(readFileSync(new URL('./datos/cant-p4-contraoferta.json', import.meta.url), 'utf8'));
const CASO = { id: 'CANT-P4', oc: 'OC-1795' };

// Las mismas comprobaciones que hace el adaptador de Clau en modo servidor.
function validarComoClau(c) {
  validarCaso(c);
  validarContexto(c.contexto);
  assert.equal(c.simulado, true);
  assert.ok(typeof c.siguiente === 'string' && c.siguiente.trim());
  assert.ok(Array.isArray(c.historial) && Array.isArray(c.acciones));
  assert.ok(c.historial.every((e) => e.tipo && e.datos && Number.isInteger(e.revision)));
  assert.ok(['oferta', 'aprobada', 'confirmada', 'recibida', 'corregir', 'escalada'].includes(c.fase));
  for (const k of ['utiles', 'a_tiempo', 'faltan', 'saldo']) assert.ok(Number.isSafeInteger(c.cobertura[k]) && c.cobertura[k] >= 0, k);
}

test('mapeo: contraoferta v2 del motor → forma de Clau, cifras de la base sin recalcular', () => {
  const c = armarEstado(FILAS.motor, { motor: true });
  validarComoClau(c);
  assert.equal(c.caso, 'OC-1795/CANT-P4');
  assert.equal(c.fase, 'oferta');
  assert.deepEqual(c.oferta, { cantidad: 178, llegada: '2027-12-17T08:30:00-03:00' });
  assert.deepEqual(c.compromiso, { cantidad: 358, llegada: '2027-12-21T08:30:00-03:00' });
  assert.deepEqual(c.acciones, ['aprobacion', 'correccion']);
  assert.deepEqual(c.contexto.ofertas.map((o) => o.cantidad), [178, 336]);
  assert.deepEqual(c.cobertura, { utiles: 22, a_tiempo: 0, faltan: 336, saldo: 1432 });
  // Identidades que muestra la pantalla.
  assert.equal(c.cobertura.utiles + c.cobertura.a_tiempo + c.cobertura.faltan, c.necesarias);
  assert.equal(c.aceptadas + c.cobertura.saldo, c.orden);
  assert.equal(c.aceptadas - c.reservadas_otro_frente, c.cobertura.utiles);
  assert.equal(c.inicio, '2027-12-20T08:00:00-03:00');
  assert.equal(c.contexto.minutos_hasta_uso, 180);
  assert.deepEqual(c.contexto.materiales.map((m) => [m.sku, m.faltante]), [['YC-ST15', 244], ['YC-RH15', 92]]);
  assert.deepEqual(c.contexto.propuesta.lineas.map((l) => l.cantidad), [130, 48]);
  assert.match(c.siguiente, /130 planchas ST y 48 RH/);
  assert.match(c.siguiente, /jueves 16-dic 12:00/);
  const ultimo = c.historial.at(-1);
  assert.equal(ultimo.tipo, 'oferta');
  assert.equal(ultimo.ok_caducado, true);
  assert.match(ultimo.detalle, /130 ST y 48 RH \(178 planchas\) para el vie 17-dic 08:30/);
  assert.deepEqual(c.historial.map((e) => e.revision), c.historial.map((_, i) => i + 1));
  assert.equal(c.recepcion, null);
});

test('mapeo sin motor: mismas cifras, sin acciones y con aviso de solo lectura', () => {
  const c = armarEstado(FILAS.base, { motor: false });
  validarComoClau(c);
  assert.deepEqual(c.acciones, []);
  assert.equal(c.fase, 'oferta');
  assert.equal(c.contexto.motor.aplicado, false);
  assert.match(c.siguiente, /Motor de desfases no aplicado/);
  assert.deepEqual(c.cobertura, armarEstado(FILAS.motor, { motor: true }).cobertura);
});

test('decidir: revisión vencida, acción no disponible, condiciones cambiadas y alternativas', () => {
  const c = armarEstado(FILAS.motor, { motor: true });
  const ev = (tipo, datos, revision = c.revision) => esquemaEvento.parse({ ...evento(c, tipo, datos, revision) });
  const codigo = (fn) => { try { fn(); } catch (e) { assert.ok(e instanceof Rechazo); return [e.estado, e.codigo]; } return null; };
  assert.deepEqual(codigo(() => decidir(c, ev('aprobacion', c.oferta, c.revision - 1))), [409, 'revision_vencida']);
  assert.deepEqual(codigo(() => decidir(c, ev('aprobacion', { ...c.oferta, cantidad: 336 }))), [409, 'condiciones_cambiaron']);
  assert.deepEqual(codigo(() => decidir(c, ev('correccion', c.oferta))), [400, 'alternativa_invalida']);
  assert.deepEqual(codigo(() => decidir({ ...c, acciones: [] }, ev('aprobacion', c.oferta))), [409, 'accion_no_disponible']);
  const a = decidir(c, ev('aprobacion', c.oferta));
  assert.equal(a.nombre, 'aprobacion');
  assert.equal(a.version, 2);
  assert.match(a.texto, /v2, 130 ST y 48 RH para el vie 17-dic 08:30/);
  const k = decidir(c, ev('correccion', c.contexto.ofertas[1]));
  assert.equal(k.nombre, 'correccion');
  assert.match(k.texto, /pide 336 planchas/);
});

test('el esquema del evento es estricto', () => {
  const c = armarEstado(FILAS.motor, { motor: true });
  const bueno = evento(c, 'aprobacion', c.oferta);
  assert.ok(esquemaEvento.safeParse(bueno).success);
  for (const malo of [
    { ...bueno, rol: 'proveedor' }, { ...bueno, tipo: 'confirmacion' }, { ...bueno, extra: 1 },
    { ...bueno, id: 'x' }, { ...bueno, revision: 0 }, { ...bueno, revision: 1.5 },
    { ...bueno, datos: { ...bueno.datos, guia: 'G' } }, { ...bueno, datos: { cantidad: -1, llegada: bueno.datos.llegada } },
    { ...bueno, datos: { cantidad: 1, llegada: '17-dic 08:30' } },
  ]) assert.equal(esquemaEvento.safeParse(malo).success, false, JSON.stringify(malo));
});

// Base falsa: responde según el SQL. Registra llamadas al motor.
function baseFalsa({ motor = true, repetido = false, respuesta = { ok: true }, falla = null } = {}) {
  const llamadas = [];
  const escrituras = [];
  const q = async (sql, p) => {
    if (falla) throw falla;
    if (sql === SQL_MOTOR_PRESENTE) return [{ motor }];
    if (sql === SQL_ESTADO_MOTOR) return [FILAS.motor];
    if (sql === SQL_ESTADO_BASE) return [FILAS.base];
    if (sql === SQL_CLAVE_ACEPTADA) return repetido ? [{ hay: 1 }] : [];
    throw new Error('SQL inesperado');
  };
  return {
    llamadas, escrituras,
    leer: (trabajo) => trabajo(q),
    escribir: async (config, trabajo) => {
      escrituras.push(config);
      return trabajo({ leer: q, llamar: async (nombre, p) => { llamadas.push([nombre, p]); return respuesta; } });
    },
  };
}

async function levantar(t, base, raiz) {
  const s = crearPuente({ caso: CASO, leer: base.leer, escribir: base.escribir, registrar: () => {}, ...(raiz ? { raiz } : {}) });
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  t.after(() => s.close());
  return `http://127.0.0.1:${s.address().port}`;
}
const postear = (url, cuerpo, cabeceras = {}) => fetch(url + '/api/eventos', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...cabeceras },
  body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) });

test('HTTP: el adaptador de Clau lee el caso y aprueba; la llamada al motor es fija y parametrizada', async (t) => {
  const base = baseFalsa();
  const url = await levantar(t, base);
  const fuente = servidor(url + '/api', 'OC-1795/CANT-P4');
  const c = await fuente.leer();
  const e = evento(c, 'aprobacion', c.oferta);
  await fuente.enviar(e);
  assert.equal(base.llamadas.length, 1);
  const [nombre, p] = base.llamadas[0];
  assert.equal(nombre, 'aprobacion');
  assert.deepEqual(p.slice(0, 4), ['CANT-P4', 2, 'BOD-01', 'sistema']);
  assert.equal(p[5], 'pantalla-bodega-' + e.id);
  assert.deepEqual(base.escrituras[0].llamadas, LLAMADAS);
  assert.match(LLAMADAS.aprobacion, /^select nexo\.cad_registrar_aprobacion\(p_caso => \$1, p_version => \$2/);
  assert.match(LLAMADAS.correccion, /^select nexo\.cad_registrar_rechazo\(/);
});

test('HTTP: id repetido se procesa una vez, revisión vencida da 409 y no llama al motor', async (t) => {
  const repetida = baseFalsa({ repetido: true });
  let url = await levantar(t, repetida);
  const c = armarEstado(FILAS.motor, { motor: true });
  const r1 = await postear(url, evento(c, 'aprobacion', c.oferta));
  assert.equal(r1.status, 200);
  assert.equal((await r1.json()).revision, c.revision);
  assert.equal(repetida.llamadas.length, 0);

  const normal = baseFalsa();
  url = await levantar(t, normal);
  const r2 = await postear(url, evento(c, 'aprobacion', c.oferta, c.revision - 1));
  assert.equal(r2.status, 409);
  assert.equal((await r2.json()).codigo, 'revision_vencida');
  await assert.rejects(servidor(url + '/api', c.caso).enviar(evento(c, 'aprobacion', c.oferta, 1)), /Revisión vencida/);
  assert.equal(normal.llamadas.length, 0);
});

test('HTTP: sin motor se lee igual y la escritura responde 503 sin abrir transacción', async (t) => {
  const base = baseFalsa({ motor: false });
  const url = await levantar(t, base);
  const c = await servidor(url + '/api', 'OC-1795/CANT-P4').leer();
  assert.equal(c.contexto.motor.aplicado, false);
  const r = await postear(url, evento(c, 'aprobacion', c.oferta));
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { ok: false, codigo: 'motor_no_aplicado',
    mensaje: 'El motor de desfases no está aplicado en esta base: la pantalla solo puede leer el caso.' });
  assert.equal(base.escrituras.length, 0);
});

test('HTTP: rechazo del motor → 409 o 422 con su código; error de base sin secretos', async (t) => {
  const c = armarEstado(FILAS.motor, { motor: true });
  let url = await levantar(t, baseFalsa({ respuesta: { ok: false, codigo: 'version_superada', mensaje: 'La v2 ya no es la vigente.' } }));
  let r = await postear(url, evento(c, 'aprobacion', c.oferta));
  assert.equal(r.status, 409);
  assert.equal((await r.json()).codigo, 'version_superada');
  url = await levantar(t, baseFalsa({ respuesta: { ok: false, codigo: 'sin_facultad', mensaje: 'No.' } }));
  r = await postear(url, evento(c, 'aprobacion', c.oferta));
  assert.equal(r.status, 422);
  const secreto = Object.assign(new Error('connect ECONNREFUSED db.secreto.example password=hunter2 postgres://u:p@h/db'), { code: 'ECONNREFUSED' });
  url = await levantar(t, baseFalsa({ falla: secreto }));
  r = await fetch(url + '/api/caso?caso=OC-1795%2FCANT-P4');
  const texto = await r.text();
  assert.equal(r.status, 503);
  for (const s of ['secreto', 'hunter2', 'postgres://', 'password', 'ECONNREFUSED']) assert.ok(!texto.includes(s), s);
});

test('HTTP: mismo origen, host local, tipo de contenido, tamaño y forma del cuerpo', async (t) => {
  const base = baseFalsa();
  const url = await levantar(t, base);
  const c = armarEstado(FILAS.motor, { motor: true });
  const e = evento(c, 'aprobacion', c.oferta);
  const casos = [
    [await postear(url, e, { Origin: 'http://evil.example' }), 403],
    [await postear(url, e, { 'Sec-Fetch-Site': 'cross-site' }), 403],
    [await fetch(url + '/api/eventos', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(e) }), 415],
    [await postear(url, 'x'.repeat(9000)), 413],
    [await postear(url, '{no es json'), 400],
    [await postear(url, { ...e, rol: 'proveedor' }), 400],
    [await postear(url, { ...e, tipo: 'confirmacion' }), 400],
    [await postear(url, { ...e, caso: 'OC-1847/IDEN-1847' }), 404],
    [await fetch(url + '/api/eventos'), 405],
    [await fetch(url + '/api/caso?caso=OC-1847%2FIDEN-1847'), 404],
    [await fetch(url + '/api/caso?caso=OC-1795%2FCANT-P4&x=1'), 404],
  ];
  for (const [r, esperado] of casos) assert.equal(r.status, esperado, `${r.url} ${r.status}`);
  assert.equal(base.llamadas.length, 0);
  const { request } = await import('node:http');
  const status = await new Promise((resolver) => {
    request(url + '/api/caso?caso=OC-1795%2FCANT-P4', { headers: { Host: 'evil.example' } }, (res) => resolver(res.statusCode)).end();
  });
  assert.equal(status, 403);
  const r = await fetch(url + '/api/caso?caso=OC-1795%2FCANT-P4');
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  assert.equal(r.headers.get('set-cookie'), null);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('HTTP: archivos de Clau en lista cerrada, caso.json dinámico y redirección a modo servidor', async (t) => {
  const raiz = mkdtempSync(join(tmpdir(), 'bodega-'));
  for (const f of ['ensayo.html', 'estilos.css', 'app.mjs', 'adaptador.mjs', 'modelo.mjs', 'simulacion.json', 'README.md', 'caso.json']) {
    writeFileSync(join(raiz, f), f);
  }
  const url = await levantar(t, baseFalsa(), raiz + '/');
  assert.equal(await (await fetch(url + '/ensayo.html?modo=servidor')).text(), 'ensayo.html');
  assert.equal(await (await fetch(url + '/app.mjs')).text(), 'app.mjs');
  assert.match((await fetch(url + '/app.mjs')).headers.get('content-type'), /^text\/javascript/);
  assert.deepEqual(await (await fetch(url + '/caso.json')).json(), { simulado: true, caso: 'OC-1795/CANT-P4' });
  for (const ruta of ['/', '/ensayo.html', '/ensayo.html?modo=local']) {
    const r = await fetch(url + ruta, { redirect: 'manual' });
    assert.equal(r.status, 302, ruta);
    assert.equal(r.headers.get('location'), '/ensayo.html?modo=servidor');
  }
  for (const ruta of ['/simulacion.json', '/README.md', '/.env', '/../package.json', '/%2e%2e/package.json', '/api']) {
    assert.equal((await fetch(url + ruta)).status, 404, ruta);
  }
});

// Pool falso para el camino de escritura.
function poolFalso({ falla = false } = {}) {
  const textos = [];
  const liberaciones = [];
  return {
    textos, liberaciones,
    async connect() {
      return {
        async query(q) {
          const texto = typeof q === 'string' ? q : q.text;
          textos.push(texto);
          if (falla && texto.startsWith('select nexo.cad_registrar')) throw Object.assign(new Error('x'), { code: '57014' });
          if (texto.startsWith('select nexo.cad_registrar')) return { rows: [{ r: { ok: true } }] };
          return { rows: [] };
        },
        release(d) { liberaciones.push(d); },
      };
    },
  };
}

test('escritura: begin read write, candado del motor, solo llamadas y lecturas permitidas, commit o rollback', async () => {
  const config = { llamadas: LLAMADAS, lecturas: [SQL_CLAVE_ACEPTADA] };
  const pool = poolFalso();
  const r = await transaccionMotor(pool, config, async ({ leer, llamar }) => {
    await leer(SQL_CLAVE_ACEPTADA, ['k']);
    await assert.rejects(leer('select 1'), /no permitida/);
    await assert.rejects(llamar('recepcion', []), /no permitida/);
    await assert.rejects(llamar('toString', []), /no permitida/);
    return llamar('aprobacion', ['CANT-P4', 1, 'BOD-01', 'sistema', 't', 'k']);
  });
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(pool.textos, [PREPARAR_ESCRITURA, CANDADO_MOTOR, SQL_CLAVE_ACEPTADA, LLAMADAS.aprobacion, 'commit']);
  assert.match(PREPARAR_ESCRITURA, /^begin read write; set local statement_timeout/);
  assert.deepEqual(pool.liberaciones, [undefined]);

  const roto = poolFalso({ falla: true });
  await assert.rejects(transaccionMotor(roto, config, ({ llamar }) => llamar('aprobacion', [])));
  assert.equal(roto.textos.at(-1), 'rollback');
  assert.deepEqual(roto.liberaciones, [true]);
});

test('configuración: PGSSLMODE=disable solo para 127.0.0.1; cualquier otro host exige verify-full', () => {
  const dir = mkdtempSync(join(tmpdir(), 'despacho-'));
  writeFileSync(join(dir, 'local.env'), 'PGHOST=127.0.0.1\nPGPORT=56432\nPGDATABASE=d\nPGUSER=u\nPGPASSWORD=p\nPGSSLMODE=disable\n');
  assert.equal(cargarConexion({ DESPACHO_DB_ENV: join(dir, 'local.env') }).ssl, false);
  writeFileSync(join(dir, 'remoto.env'), 'PGHOST=db.example\nPGDATABASE=d\nPGUSER=u\nPGPASSWORD=p\nPGSSLMODE=disable\n');
  assert.throws(() => cargarConexion({ DESPACHO_DB_ENV: join(dir, 'remoto.env') }), /solo se admite/);
  writeFileSync(join(dir, 'req.env'), 'PGHOST=db.example\nPGDATABASE=d\nPGUSER=u\nPGPASSWORD=p\nPGSSLMODE=require\nPGSSLROOTCERT=ca.crt\n');
  writeFileSync(join(dir, 'ca.crt'), 'CERT');
  const c = cargarConexion({ DESPACHO_DB_ENV: join(dir, 'req.env') });
  assert.equal(c.ssl.rejectUnauthorized, true);
  assert.equal(c.ssl.servername, 'db.example');
});
