// Herramientas de escritura de Dani y lectura de la bandeja, con ejecutores falsos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { crearServidorMcp, ejecutarEscritura, ejecutarHerramienta, INSTRUCCIONES, INSTRUCCIONES_ESCRITURA } from '../src/mcp.js';
import { ESCRITURAS, escrituraHabilitada } from '../src/escritura.js';
import { HERRAMIENTAS } from '../src/herramientas.js';

// Sin directorio de contactos (archivo inexistente): estas pruebas no dependen del archivo real.
// La regla del remitente se prueba en directorio.test.js.
process.env.DESPACHO_CONTACTOS = join(mkdtempSync(join(tmpdir(), 'despacho-esc-')), 'no-existe.json');

const NOMBRES = ['registrar_solicitud', 'registrar_aprobacion', 'registrar_contraoferta', 'registrar_confirmacion',
  'registrar_rechazo', 'registrar_aviso_transporte'];
const def = (n) => ESCRITURAS.find((d) => d.nombre === n);

async function conectar(opciones) {
  const servidor = crearServidorMcp(async () => [], opciones);
  const [a, b] = InMemoryTransport.createLinkedPair();
  await servidor.connect(a);
  const cliente = new Client({ name: 'prueba', version: '0' });
  await cliente.connect(b);
  return cliente;
}

test('escritura apagada por defecto: solo DESPACHO_ESCRITURA=1 la enciende', async () => {
  assert.equal(escrituraHabilitada({}), false);
  assert.equal(escrituraHabilitada({ DESPACHO_ESCRITURA: 'true' }), false);
  assert.equal(escrituraHabilitada({ DESPACHO_ESCRITURA: '1' }), true);
  const sin = await conectar();
  const { tools } = await sin.listTools();
  assert.equal(tools.length, 11);
  assert.ok(tools.every((t) => t.annotations.readOnlyHint === true));
  assert.equal(sin.getInstructions(), INSTRUCCIONES);
  await sin.close();
});

test('con escritura: 6 herramientas registrar_* 1:1 con el contrato, sin recepción, reloj, programa ni reinicio', async () => {
  const llamadas = [];
  const cliente = await conectar({ escribir: async (n, p) => { llamadas.push([n, p]); return { ok: true, repetido: false, caso: p[0] }; } });
  const { tools } = await cliente.listTools();
  const escritura = tools.filter((t) => t.annotations.readOnlyHint === false).map((t) => t.name).sort();
  assert.deepEqual(escritura, [...NOMBRES].sort());
  assert.equal(cliente.getInstructions(), INSTRUCCIONES_ESCRITURA);
  for (const d of ESCRITURAS) {
    assert.match(d.sql, new RegExp(`^select nexo\\.cad_${d.nombre}\\(p_caso => \\$1`));
    assert.doesNotMatch(d.sql, /recepcion|reloj|programa|reiniciar|insert|update|delete/);
  }
  const r = await cliente.callTool({ name: 'registrar_aprobacion', arguments: {
    caso: 'CANT-P4', version: 2, persona_id: 'BOD-01', canal: 'whatsapp', texto: 'Ok, con eso parten el lunes.', clave: 'wa-0004' } });
  assert.equal(r.isError, undefined);
  assert.deepEqual(llamadas, [['registrar_aprobacion', ['CANT-P4', 2, 'BOD-01', 'whatsapp', 'Ok, con eso parten el lunes.', 'wa-0004']]]);
  await cliente.close();
});

test('entradas de escritura estrictas; las líneas y la carga viajan como JSON', async () => {
  let n = 0;
  const escribir = async (nombre, p) => { n += 1; return { ok: true, p }; };
  const malas = [
    ['registrar_aprobacion', { caso: 'CANT-P4', version: 0, persona_id: 'BOD-01', canal: 'whatsapp', texto: 't', clave: 'k' }],
    ['registrar_aprobacion', { caso: 'CANT-P4', version: 1, persona_id: 'BOD-01', canal: 'fax', texto: 't', clave: 'k' }],
    ['registrar_aprobacion', { caso: 'CANT-P4', version: 1, persona_id: 'BOD-01', canal: 'sistema', texto: 't', clave: 'k', p_momento: 'x' }],
    ['registrar_solicitud', { caso: "CANT-P4'; drop", persona_id: 'DES-01', canal: 'sistema', texto: 't', clave: 'k' }],
    ['registrar_solicitud', { caso: 'CANT-P4', persona_id: 'DES-01', canal: 'sistema', texto: '', clave: 'k' }],
    ['registrar_solicitud', { caso: 'CANT-P4', persona_id: 'DES-01', canal: 'sistema', texto: 't', clave: 'k k' }],
    ['registrar_contraoferta', { caso: 'CANT-P4', persona_id: 'PRV-01', canal: 'sistema', texto: 't', clave: 'k',
      lineas: [{ sku: 'YC-ST15', cantidad: 130, llegada: '17-dic 08:30' }] }],
    ['registrar_contraoferta', { caso: 'CANT-P4', persona_id: 'PRV-01', canal: 'sistema', texto: 't', clave: 'k',
      lineas: [{ sku: 'YC-ST15', entrega_id: 'E-1795-P4-ST', cantidad: 130, llegada: '2027-12-17 08:30' }] }],
    ['registrar_aviso_transporte', { caso: 'IDEN-1847', transporte: 'volando', persona_id: 'PLA-01', canal: 'telefono', texto: 't', clave: 'k' }],
  ];
  for (const [nombre, args] of malas) {
    const r = await ejecutarEscritura(def(nombre), args, escribir);
    assert.equal(r.isError, true, `${nombre} ${JSON.stringify(args)}`);
    assert.match(r.content[0].text, /^Entrada no válida/);
  }
  assert.equal(n, 0);
  const lineas = [{ sku: 'YC-ST15', cantidad: 130, llegada: '2027-12-17 08:30' }, { sku: 'YC-RH15', cantidad: 48, llegada: '2027-12-17 08:30' }];
  const r = await ejecutarEscritura(def('registrar_contraoferta'), { caso: 'CANT-P4', persona_id: 'PRV-01', canal: 'whatsapp',
    texto: '130 y 48', clave: 'wa-0003', lineas }, escribir);
  assert.deepEqual(r.structuredContent.p, ['CANT-P4', 'PRV-01', 'whatsapp', '130 y 48', 'wa-0003', JSON.stringify(lineas), 0]);
  const c = await ejecutarEscritura(def('registrar_confirmacion'), { caso: 'IDEN-1847', version: 1, persona_id: 'PLA-01',
    canal: 'telefono', texto: 'Va la A10', clave: 'll-1', carga: ['A1 Rev. B', { pieza: 'A10', revision: 'B' }] }, escribir);
  assert.equal(c.structuredContent.p[6], '["A1 Rev. B",{"pieza":"A10","revision":"B"}]');
});

test('un rechazo del motor llega como dato; un error de base llega limpio', async () => {
  const d = def('registrar_confirmacion');
  const args = { caso: 'CANT-P4', version: 2, persona_id: 'PRV-01', canal: 'whatsapp', texto: 'Confirmado', clave: 'wa-0005' };
  const r = await ejecutarEscritura(d, args, async () => ({ ok: false, codigo: 'sin_aprobacion_vigente', mensaje: 'Falta el OK.', detalle: {} }));
  assert.equal(r.isError, undefined);
  assert.equal(r.structuredContent.codigo, 'sin_aprobacion_vigente');
  const e = await ejecutarEscritura(d, args, async () => {
    throw Object.assign(new Error('connect ECONNREFUSED db.secreto password=x'), { code: 'ECONNREFUSED' });
  });
  assert.equal(e.isError, true);
  assert.doesNotMatch(e.content[0].text, /secreto|password/);
});

test('bandeja: lee cad_bandeja y, si la vista no existe (42P01), responde con cad_estado_caso', async () => {
  const bandeja = HERRAMIENTAS.find((h) => h.nombre === 'bandeja');
  const fila = { accion_id: 'CANT-P4:aprobar:v2', caso: 'CANT-P4', caso_tipo: 'cantidad', oc: 'OC-1795', desfase: 'aprobacion_caducada',
    accion: 'aprobar', contacto_id: 'BOD-01', contacto_nombre: 'Luis Vera', contacto_rol: 'bodega', contacto_canal: 'whatsapp',
    aprobador_id: 'BOD-01', aprobador_nombre: 'Luis Vera', aprobador_rol: 'bodega', aprobada: false, propuesta_version: 2,
    recargo_clp: 0, vence: new Date('2027-12-16T15:00:00Z'), vence_texto: 'jueves 16-dic 12:00', vencida: false,
    cifras: { total_cantidad: 178 }, hechos: 'La propuesta v2 pide 130 planchas ST y 48 RH.',
    ultimo_tipo: 'contraoferta', ultimo_canal: 'whatsapp', ultimo_texto: 'alcanzo con 130 ST y 48 RH no más',
    ultimo_momento: new Date('2027-12-15T12:10:00Z'), ultimo_persona_id: 'PRV-01', ultimo_nombre: 'Andrea Rojas', ultimo_rol: 'proveedor' };
  let sql0 = '';
  const r = await ejecutarHerramienta(bandeja, { caso: 'cant-p4' }, async (sql, p) => {
    sql0 = sql;
    assert.match(sql, /from nexo\.cad_bandeja/);
    assert.deepEqual(p, ['CANT-P4']);
    return [fila];
  });
  const d = JSON.parse(r.content[0].text);
  assert.equal(d.acciones[0].propuesta_version, 2);
  assert.equal(d.acciones[0].vence.iso, '2027-12-16T12:00:00-03:00');
  assert.match(sql0, /cad_evento/);
  assert.deepEqual(d.acciones[0].ultimo_registro, { tipo: 'contraoferta', quien: { id: 'PRV-01', nombre: 'Andrea Rojas', rol: 'proveedor' },
    canal: 'whatsapp', cuando: '2027-12-15T09:10:00-03:00', texto: 'alcanzo con 130 ST y 48 RH no más' });
  assert.match(d.resumen, /CANT-P4: aprobar con Luis Vera \(bodega\), vence jueves 16-dic 12:00/);
  const sqls = [];
  const s = await ejecutarHerramienta(bandeja, {}, async (sql) => {
    sqls.push(sql);
    if (sql.includes('cad_bandeja')) throw Object.assign(new Error('relation "nexo.cad_bandeja" does not exist'), { code: '42P01' });
    return [];
  });
  assert.equal(s.isError, undefined);
  assert.match(JSON.parse(s.content[0].text).resumen, /^El motor de desfases no está aplicado/);
  assert.match(sqls[1], /from nexo\.cad_estado_caso/);
});
