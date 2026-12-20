// Prueba de extremo a extremo del puente de la pantalla de bodega contra un
// Postgres LOCAL y desechable con la cadena y el motor cargados. Escribe en la
// base, así que se niega a correr si la conexión no es 127.0.0.1 sin TLS.
//   DESPACHO_E2E_DB_ENV=<archivo de una base nueva>  DESPACHO_E2E_DB_ENV_2=<otra base nueva> npm run e2e
// Sin esas variables la prueba se omite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import pg from 'pg';

import { cargarConexion } from '../src/config.js';
import { crearPool, consultarSoloLectura, leerSoloLectura, transaccionMotor } from '../src/db.js';
import { crearPuente } from '../src/api.js';
import { HERRAMIENTAS } from '../src/herramientas.js';
import { ejecutarHerramienta } from '../src/mcp.js';
import { validarCaso, validarContexto } from '../../../demo/bodega/modelo.mjs';
import { evento, servidor } from '../../../demo/bodega/adaptador.mjs';

const RUTA = process.env.DESPACHO_E2E_DB_ENV;
const RUTA_2 = process.env.DESPACHO_E2E_DB_ENV_2;
const CASO = { id: 'CANT-P4', oc: 'OC-1795' };
const ST2 = '[{"sku": "YC-ST15", "cantidad": 130, "llegada": "2027-12-17 08:30"}, {"sku": "YC-RH15", "cantidad": 48, "llegada": "2027-12-17 08:30"}]';

async function entorno(t, ruta) {
  const conexion = cargarConexion({ DESPACHO_DB_ENV: ruta });
  assert.equal(conexion.ssl, false, 'la prueba e2e solo corre contra una base local');
  assert.ok(['127.0.0.1', '::1', 'localhost'].includes(conexion.host));
  const pool = crearPool(conexion);
  const directo = new pg.Client(conexion);
  await directo.connect();
  const s = crearPuente({ caso: CASO, registrar: () => {},
    leer: (trabajo) => leerSoloLectura(pool, trabajo),
    escribir: (config, trabajo) => transaccionMotor(pool, config, trabajo) });
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  t.after(async () => { s.close(); await directo.end(); await pool.end(); });
  const url = `http://127.0.0.1:${s.address().port}`;
  // Lo que harían oficina técnica, Dani o el proveedor: llamadas directas a las funciones del contrato.
  const motor = async (sql, p = []) => {
    const r = (await directo.query({ text: `select ${sql} as r`, values: p })).rows[0].r;
    assert.equal(r.ok, true, JSON.stringify(r));
    return r;
  };
  const vista = async (sql, p = []) => (await directo.query({ text: sql, values: p })).rows;
  // La herramienta faltante de Dani, sobre la misma base.
  const dani = async (args) => JSON.parse((await ejecutarHerramienta(HERRAMIENTAS.find((h) => h.nombre === 'faltante'), args,
    (sql, p) => consultarSoloLectura(pool, sql, p))).content[0].text);
  return { url, motor, vista, dani, fuente: servidor(url + '/api', 'OC-1795/CANT-P4') };
}

function validar(c) {
  validarCaso(c);
  validarContexto(c.contexto);
  assert.equal(c.cobertura.utiles + c.cobertura.a_tiempo + c.cobertura.faltan >= c.necesarias, true);
  assert.equal(c.aceptadas + c.cobertura.saldo, c.orden);
  return c;
}

// Cifras de la pantalla contra las vistas, sin pasar por el puente.
async function cuadrar(vista, c) {
  const [f] = await vista(`select sum(requerido)::int req, sum(faltante)::int falt, sum(entradas_a_tiempo)::int at,
      min(hora_uso) uso from nexo.cad_faltante where actividad_id = 46 and revision = (select max(revision) from nexo.cad_programa)`);
  const [s] = await vista(`select sum(fisico)::int fis, sum(reservado)::int res, sum(libre)::int libre
      from nexo.cad_stock_estado where sku in ('YC-ST15','YC-RH15')`);
  const [p] = await vista(`select sum(pendiente)::int pend from nexo.cad_entrega_vigente where oc = 'OC-1795'`);
  assert.equal(c.necesarias, f.req);
  assert.equal(c.cobertura.faltan, f.falt);
  // La pantalla acota «a tiempo» a lo que le falta al frente, para que las tres
  // partes de la barra sumen las necesarias (bodega.js).
  assert.ok(c.cobertura.a_tiempo <= f.at);
  assert.equal(c.cobertura.utiles + c.cobertura.a_tiempo + c.cobertura.faltan, c.necesarias);
  assert.equal(Date.parse(c.inicio), f.uso.getTime());
  assert.equal(c.aceptadas, s.fis);
  assert.equal(c.reservadas_otro_frente + c.reservadas_este_frente, s.res);
  assert.equal(c.cobertura.saldo, p.pend);
  return { f, s, p };
}

test('e2e: programa → solicitud → OK desde la API → contraoferta → OK caducado → nuevo OK → confirmación',
  { skip: !RUTA && 'sin DESPACHO_E2E_DB_ENV' }, async (t) => {
    const { url, motor, vista, dani, fuente } = await entorno(t, RUTA);
    const pasos = [];
    const anotar = (paso, c) => pasos.push(`${paso}: rev ${c.revision}, fase ${c.fase}, faltan ${c.cobertura.faltan}` +
      ` (útiles ${c.cobertura.utiles}, a tiempo ${c.cobertura.a_tiempo}), oferta ${c.oferta.cantidad} @ ${c.oferta.llegada},` +
      ` acciones [${c.acciones}]`);

    // 0 · Base: piso 4 usa el 28-dic, todo llega a tiempo.
    let c = validar(await fuente.leer());
    await cuadrar(vista, c);
    assert.equal(c.cobertura.faltan, 0);
    assert.equal(c.fase, 'confirmada');
    assert.deepEqual(c.acciones, []);
    assert.equal(c.inicio, '2027-12-28T08:00:00-03:00');
    anotar('base', c);

    // 1 · Oficina técnica mueve el piso 4 al lunes 20-dic (recorrido mínimo del contrato).
    await motor(`nexo.cad_registrar_programa(p_filas => $1, p_emitida_por => 'OTE-01', p_motivo => 'Segunda cuadrilla de tabiquería', p_clave => 'prog-rev2')`,
      ['[{"ID": 46, "Inicio": "2027-12-20", "Fin": "2027-12-31"}]']);
    c = validar(await fuente.leer());
    await cuadrar(vista, c);
    assert.equal(c.cobertura.faltan, 336);
    assert.deepEqual(c.contexto.materiales.map((m) => [m.sku, m.faltante]), [['YC-ST15', 244], ['YC-RH15', 92]]);
    const d = await dani({ piso: 4 });
    assert.deepEqual(d.actividades[0].materiales.map((m) => [m.sku, m.faltante]).sort(),
      c.contexto.materiales.map((m) => [m.sku, m.faltante]).sort());
    assert.match(c.siguiente, /Faltan 244 planchas ST y 92 RH/);
    assert.match(c.siguiente, /jueves 16-dic 12:00/);
    assert.equal(c.contexto.motor.ultimo_momento_cambio.iso, '2027-12-16T12:00:00-03:00');
    assert.equal(c.inicio, '2027-12-20T08:00:00-03:00');
    assert.equal(c.fase, 'confirmada'); // el plan sigue comprometido, pero llega tarde
    assert.equal(c.cobertura.a_tiempo, 0);
    assert.deepEqual(c.acciones, []);
    anotar('programa rev 2', c);

    // 2 · Dani registra la propuesta v1.
    await motor(`nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp', p_texto => 'Luis, con el piso 4 partiendo el lunes 20…', p_clave => 'wa-0001')`);
    c = validar(await fuente.leer());
    assert.equal(c.fase, 'oferta');
    assert.deepEqual(c.oferta, { cantidad: 336, llegada: '2027-12-17T08:30:00-03:00' });
    assert.deepEqual(c.acciones, ['aprobacion']);
    anotar('solicitud v1', c);

    // 3 · Bodega aprueba DESDE LA API (adaptador de Clau). El mismo id otra vez no duplica nada.
    const ok1 = evento(c, 'aprobacion', c.oferta);
    const tras = validar(await fuente.enviar(ok1));
    assert.equal(tras.fase, 'aprobada');
    assert.ok(tras.revision > c.revision);
    assert.deepEqual(tras.acciones, []);
    const repetido = await fetch(url + '/api/eventos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ok1) });
    assert.equal(repetido.status, 200);
    assert.equal((await repetido.json()).revision, tras.revision);
    const vieja = evento(c, 'aprobacion', c.oferta); // id nuevo, revisión ya superada
    await assert.rejects(fuente.enviar(vieja), /Revisión vencida/);
    let [ev] = await vista(`select count(*)::int n, min(persona_id) p, min(canal) canal from nexo.cad_evento where caso = 'CANT-P4' and tipo = 'aprobacion'`);
    assert.deepEqual(ev, { n: 1, p: 'BOD-01', canal: 'sistema' });
    let [m] = await vista(`select fase from nexo.cad_caso_motor where caso = 'CANT-P4'`);
    assert.equal(m.fase, 'por_confirmar');
    c = tras;
    anotar('OK v1 desde la API', c);

    // 4 · La distribuidora contraoferta 130 ST + 48 RH: el OK de la v1 caduca.
    await motor(`nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp', p_texto => 'El viernes te puedo mandar 130 ST y 48 RH', p_clave => 'wa-0003', p_lineas => $1::jsonb)`, [ST2]);
    c = validar(await fuente.leer());
    assert.equal(c.fase, 'oferta');
    assert.deepEqual(c.oferta, { cantidad: 178, llegada: '2027-12-17T08:30:00-03:00' });
    assert.equal(c.historial.at(-1).ok_caducado, true);
    assert.ok(c.contexto.motor.desfases_vigentes.includes('aprobacion_caducada'));
    assert.deepEqual(c.acciones, ['aprobacion', 'correccion']);
    assert.equal(c.cobertura.faltan, 336);
    assert.match(c.siguiente, /La aprobación anterior caducó/);
    anotar('contraoferta v2', c);

    // 5 · Bodega aprueba la v2 desde la API.
    c = validar(await fuente.enviar(evento(c, 'aprobacion', c.oferta)));
    assert.equal(c.fase, 'aprobada');
    [m] = await vista(`select fase, propuesta_version, aprobada from nexo.cad_caso_motor where caso = 'CANT-P4'`);
    assert.deepEqual(m, { fase: 'por_confirmar', propuesta_version: 2, aprobada: true });
    anotar('OK v2 desde la API', c);

    // 6 · La distribuidora confirma: queda confirmada y el stock no cambia.
    await motor(`nexo.cad_registrar_confirmacion(p_caso => 'CANT-P4', p_version => 2, p_persona_id => 'PRV-01', p_canal => 'whatsapp', p_texto => 'Confirmado: viernes 17 a las 8:30.', p_clave => 'wa-0005')`);
    c = validar(await fuente.leer());
    const { s } = await cuadrar(vista, c);
    assert.equal(c.fase, 'confirmada');
    assert.deepEqual(c.compromiso, { cantidad: 178, llegada: '2027-12-17T08:30:00-03:00' });
    assert.deepEqual(c.cobertura, { utiles: 22, a_tiempo: 178, faltan: 158, saldo: 1432 });
    assert.equal(c.cobertura.utiles + c.cobertura.a_tiempo + c.cobertura.faltan, c.necesarias);
    assert.equal(c.aceptadas, 380);
    assert.equal(s.fis, 380);
    assert.match(c.siguiente, /no hay día sin material: el saldo \(132 ST y 48 RH\) llega el mar 21-dic 08:30/);
    [ev] = await vista(`select count(*)::int n from nexo.cad_evento where caso = 'CANT-P4' and tipo = 'aprobacion'`);
    assert.equal(ev.n, 2);
    const [reg] = await vista(`select count(*)::int n from nexo.cad_registro where clave like 'pantalla-bodega-%' and aceptado`);
    assert.equal(reg.n, 2);
    anotar('confirmación v2', c);
    t.diagnostic(pasos.join('\n'));
  });

test('e2e: Dani registra por MCP (DESPACHO_ESCRITURA) y la pantalla ve el mismo caso',
  { skip: !process.env.DESPACHO_E2E_DB_ENV_3 && 'sin DESPACHO_E2E_DB_ENV_3' }, async (t) => {
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
    const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');
    const { crearServidorMcp } = await import('../src/mcp.js');
    const { ESCRITURAS } = await import('../src/escritura.js');
    const conexion = cargarConexion({ DESPACHO_DB_ENV: process.env.DESPACHO_E2E_DB_ENV_3 });
    assert.equal(conexion.ssl, false);
    const pool = crearPool(conexion);
    const llamadas = Object.fromEntries(ESCRITURAS.map((d) => [d.nombre, d.sql]));
    const servidorMcp = crearServidorMcp((sql, p) => consultarSoloLectura(pool, sql, p), {
      escribir: (nombre, p) => transaccionMotor(pool, { llamadas, lecturas: [] }, ({ llamar }) => llamar(nombre, p)) });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await servidorMcp.connect(a);
    const dani = new Client({ name: 'e2e', version: '0' });
    await dani.connect(b);
    const { motor, fuente } = await entorno(t, process.env.DESPACHO_E2E_DB_ENV_3);
    t.after(async () => { await dani.close(); await pool.end(); });
    const usar = async (name, args) => JSON.parse((await dani.callTool({ name, arguments: args })).content[0].text);
    const quien = (persona_id, canal, texto, clave) => ({ persona_id, canal, texto, clave });

    await motor(`nexo.cad_registrar_programa(p_filas => $1, p_emitida_por => 'OTE-01', p_motivo => 'Segunda cuadrilla', p_clave => 'prog-rev2')`,
      ['[{"ID": 46, "Inicio": "2027-12-20", "Fin": "2027-12-31"}]']);
    let bj = await usar('bandeja', { caso: 'CANT-P4' });
    assert.equal(bj.acciones[0].accion, 'proponer');
    assert.equal(bj.acciones[0].cifras.total_faltante, 336);
    let r = await usar('registrar_solicitud', { caso: 'CANT-P4', ...quien('DES-01', 'whatsapp', 'Luis, con el piso 4…', 'wa-0001') });
    assert.equal(r.ok, true);
    assert.equal(r.version, 1);
    r = await usar('registrar_solicitud', { caso: 'CANT-P4', ...quien('DES-01', 'whatsapp', 'Luis, con el piso 4…', 'wa-0001') });
    assert.equal(r.repetido, true);
    r = await usar('registrar_aprobacion', { caso: 'CANT-P4', version: 1, ...quien('BOD-01', 'whatsapp', 'Ya, dale.', 'wa-0002') });
    assert.equal(r.ok, true);
    r = await usar('registrar_contraoferta', { caso: 'CANT-P4', ...quien('PRV-01', 'whatsapp', '130 ST y 48 RH', 'wa-0003'),
      lineas: [{ sku: 'YC-ST15', cantidad: 130, llegada: '2027-12-17 08:30' }, { sku: 'YC-RH15', cantidad: 48, llegada: '2027-12-17 08:30' }] });
    assert.equal(r.ok, true);
    assert.equal(r.version, 2);
    r = await usar('registrar_confirmacion', { caso: 'CANT-P4', version: 2, ...quien('PRV-01', 'whatsapp', 'Confirmado', 'wa-0004') });
    assert.deepEqual([r.ok, r.codigo], [false, 'sin_aprobacion_vigente']);
    r = await usar('registrar_aprobacion', { caso: 'CANT-P4', version: 1, ...quien('BOD-01', 'whatsapp', 'ok', 'wa-0005') });
    assert.deepEqual([r.ok, r.codigo], [false, 'version_superada']);
    r = await usar('registrar_aprobacion', { caso: 'CANT-P4', version: 2, ...quien('BOD-01', 'whatsapp', 'Ok, con eso parten.', 'wa-0006') });
    assert.equal(r.ok, true);
    r = await usar('registrar_confirmacion', { caso: 'CANT-P4', version: 2, ...quien('PRV-01', 'whatsapp', 'Confirmado.', 'wa-0007') });
    assert.equal(r.ok, true);
    bj = await usar('bandeja', { caso: 'CANT-P4' });
    assert.equal(bj.acciones[0].accion, 'recibir');
    r = await usar('registrar_aviso_transporte', { caso: 'IDEN-1847', transporte: 'en_planta', ...quien('PLA-01', 'telefono', 'Sigue en planta', 'll-1') });
    assert.equal(r.ok, true);
    r = await usar('registrar_rechazo', { caso: 'IDEN-1852', version: 1, ...quien('PLA-01', 'telefono', 'No puedo', 'll-2') });
    assert.equal(r.ok, false); // IDEN-1852 aún no tiene propuesta: el motor responde con un código
    const c = validar(await fuente.leer());
    assert.equal(c.fase, 'confirmada');
    assert.deepEqual(c.cobertura, { utiles: 22, a_tiempo: 178, faltan: 158, saldo: 1432 });
    t.diagnostic(`MCP: rechazo IDEN-1852 → ${r.codigo}; pantalla tras Dani: fase ${c.fase}, revisión ${c.revision}`);
  });

test('e2e: «Corregir» desde la API registra el rechazo de bodega y el caso pasa a Compras',
  { skip: !RUTA_2 && 'sin DESPACHO_E2E_DB_ENV_2' }, async (t) => {
    const { motor, vista, fuente } = await entorno(t, RUTA_2);
    await motor(`nexo.cad_registrar_programa(p_filas => $1, p_emitida_por => 'OTE-01', p_motivo => 'Segunda cuadrilla', p_clave => 'prog-rev2')`,
      ['[{"ID": 46, "Inicio": "2027-12-20", "Fin": "2027-12-31"}]']);
    await motor(`nexo.cad_registrar_solicitud(p_caso => 'CANT-P4', p_persona_id => 'DES-01', p_canal => 'whatsapp', p_texto => 'Propuesta', p_clave => 'wa-1')`);
    await motor(`nexo.cad_registrar_contraoferta(p_caso => 'CANT-P4', p_persona_id => 'PRV-01', p_canal => 'whatsapp', p_texto => '130 y 48', p_clave => 'wa-2', p_lineas => $1::jsonb)`, [ST2]);
    let c = validar(await fuente.leer());
    assert.deepEqual(c.acciones, ['aprobacion', 'correccion']);
    const pedida = c.contexto.ofertas.find((o) => o.cantidad === 336);
    c = validar(await fuente.enviar(evento(c, 'correccion', pedida)));
    assert.equal(c.fase, 'escalada');
    assert.deepEqual(c.acciones, []);
    assert.equal(c.historial.at(-1).tipo, 'correccion');
    assert.match(c.historial.at(-1).detalle, /pide 336 planchas/);
    const [r] = await vista(`select persona_id, canal from nexo.cad_evento where caso = 'CANT-P4' and tipo = 'rechazo'`);
    assert.deepEqual(r, { persona_id: 'BOD-01', canal: 'sistema' });
    const [b] = await vista(`select accion, contacto_rol from nexo.cad_bandeja where caso = 'CANT-P4'`);
    assert.deepEqual(b, { accion: 'escalar', contacto_rol: 'compras' });
    t.diagnostic(`corrección: fase ${c.fase}; bandeja ${b.accion} a ${b.contacto_rol}; siguiente: ${c.siguiente}`);
  });
