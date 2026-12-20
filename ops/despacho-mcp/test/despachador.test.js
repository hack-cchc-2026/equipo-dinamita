import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { consultarSoloLectura, PREPARAR_TRANSACCION } from '../src/db.js';
import { claveAviso, despachar, planificar, rutaEstado, SQL_BANDEJA, textoAviso } from '../src/despachador.js';
import { claveSesion, comandoRemoto, ErrorTurno, leerVm, NOTA_ENSAYO, turnoDani } from '../src/turno.js';

const CONTACTOS = { 'BOD-01': '+56900000001', 'PRV-01': '+56900000003', 'COM-01': '569 mal' };
const AVISO = '[Despacho · aviso interno] Avisa la acción pendiente del caso CANT-P4 a Luis Vera (BOD-01, bodega).';
const AHORA = new Date('2027-12-15T12:00:00Z');

const fila = (x = {}) => ({
  accion_id: 'CANT-P4:aprobar:v1', caso: 'CANT-P4', caso_tipo: 'cantidad', accion: 'aprobar', contacto_id: 'BOD-01',
  contacto_nombre: 'Luis Vera', contacto_rol: 'bodega', contacto_canal: 'whatsapp', propuesta_version: 1, aprobada: false,
  vence: new Date('2027-12-16T15:00:00Z'), vence_texto: 'jueves 16-dic 12:00', vencida: false, ahora: AHORA, ...x,
});

const BANDEJA = [
  fila(),
  fila({ accion_id: 'IDEN-1847:proponer', caso: 'IDEN-1847', caso_tipo: 'identidad', accion: 'proponer', propuesta_version: null,
    vence: new Date('2027-12-15T18:00:00Z'), vence_texto: 'miércoles 15-dic 15:00' }),
  fila({ accion_id: 'IDEN-1852:proponer', caso: 'IDEN-1852', caso_tipo: 'identidad', accion: 'proponer', propuesta_version: null }),
];

// Ejecutor falso: registra cada llamada y responde como OpenClaw.
function ejecutorFalso({ permitidos = ['+56900000001'], estadoEntrega = 'sent', codigo = 0 } = {}) {
  const llamadas = [];
  const ejecutar = async ({ argumentos, entrada }) => {
    llamadas.push({ argumentos, entrada });
    if (argumentos.includes('config')) return { codigo: 0, salida: JSON.stringify(permitidos), error: '' };
    const entregar = argumentos.includes('--deliver');
    const salida = { runId: 'r1', status: 'ok', result: { payloads: [{ text: 'Hola Luis, soy Dani.' }] } };
    if (entregar) salida.deliveryStatus = { requested: true, attempted: true, status: estadoEntrega, succeeded: estadoEntrega === 'sent' };
    return { codigo, salida: JSON.stringify(salida), error: '' };
  };
  return { ejecutar, llamadas };
}

const entornoTemporal = () => ({ DESPACHO_ESTADO_DIR: mkdtempSync(join(tmpdir(), 'despachador-')) });

// ---------------------------------------------------------------- turnoDani

test('turnoDani rechaza persona fuera del mapeo o con número mal formado, sin ejecutar nada', async () => {
  const { ejecutar, llamadas } = ejecutorFalso();
  await assert.rejects(turnoDani({ persona: 'PLA-01', mensaje: AVISO, contactos: CONTACTOS, ejecutar }), (e) => e.codigo === 'sin_numero');
  await assert.rejects(turnoDani({ persona: 'COM-01', mensaje: AVISO, contactos: CONTACTOS, ejecutar }), (e) => e.codigo === 'numero_invalido');
  await assert.rejects(turnoDani({ persona: 'bod-1; rm', mensaje: AVISO, contactos: CONTACTOS, ejecutar }), (e) => e.codigo === 'persona');
  await assert.rejects(turnoDani({ persona: 'BOD-01', mensaje: 'hola', contactos: CONTACTOS, ejecutar }), (e) => e.codigo === 'mensaje');
  assert.equal(llamadas.length, 0);
});

test('turnoDani lee el mapeo privado desde DESPACHO_CONTACTOS', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'contactos-'));
  const ruta = join(dir, 'contactos.json');
  writeFileSync(ruta, JSON.stringify({ 'BOD-01': '+56900000001' }));
  const { ejecutar, llamadas } = ejecutorFalso();
  const r = await turnoDani({ persona: 'BOD-01', mensaje: AVISO, ejecutar, entorno: { DESPACHO_CONTACTOS: ruta } });
  assert.equal(r.entregado, false);
  assert.equal(llamadas.length, 1);
  await assert.rejects(turnoDani({ persona: 'BOD-01', mensaje: AVISO, ejecutar, entorno: { DESPACHO_CONTACTOS: join(dir, 'no') } }),
    (e) => e.codigo === 'contactos');
});

test('entregar exige que el número esté en allowFrom; si no, no corre el turno', async () => {
  const { ejecutar, llamadas } = ejecutorFalso({ permitidos: ['+56999999999'] });
  await assert.rejects(turnoDani({ persona: 'BOD-01', mensaje: AVISO, entregar: true, contactos: CONTACTOS, ejecutar }),
    (e) => e.codigo === 'fuera_de_allowfrom' && !e.incierto && !/56900000001/.test(e.message));
  assert.equal(llamadas.length, 1);
  assert.deepEqual(llamadas[0].argumentos, ['openclaw', 'config', 'get', 'channels.whatsapp.allowFrom', '--json']);
});

test('entregar corre en la sesión DM de la persona y el mensaje va solo por stdin', async () => {
  const { ejecutar, llamadas } = ejecutorFalso();
  const r = await turnoDani({ persona: 'BOD-01', mensaje: AVISO, entregar: true, contactos: CONTACTOS, ejecutar });
  const turno = llamadas[1];
  assert.equal(turno.entrada, AVISO);
  assert.ok(!turno.argumentos.some((a) => a.includes('aviso interno')), 'el texto no va en la línea de comandos');
  const a = turno.argumentos;
  assert.equal(a[a.indexOf('--session-key') + 1], 'agent:main:whatsapp:direct:+56900000001');
  assert.equal(a[a.indexOf('--message-file') + 1], '-');
  assert.equal(a[a.indexOf('--reply-to') + 1], '+56900000001');
  assert.ok(a.includes('--deliver') && a.includes('--json'));
  assert.equal(r.entregado, true);
  assert.equal(r.respuesta, 'Hola Luis, soy Dani.');
  assert.ok(!JSON.stringify(r).includes('56900000001'), 'el resultado no muestra el número completo');
});

test('sin entregar corre en una sesión de prueba, sin --deliver y sin leer allowFrom', async () => {
  const { ejecutar, llamadas } = ejecutorFalso();
  const r = await turnoDani({ persona: 'BOD-01', mensaje: AVISO, contactos: CONTACTOS, ejecutar, sesionPrueba: 'prueba-despachador-7' });
  assert.equal(llamadas.length, 1);
  const a = llamadas[0].argumentos;
  assert.ok(!a.includes('--deliver') && !a.includes('--session-key') && !a.includes('--reply-to'));
  assert.equal(a[a.indexOf('--session-id') + 1], 'prueba-despachador-7');
  assert.ok(!a.join(' ').includes('5690000'));
  assert.ok(llamadas[0].entrada.startsWith(AVISO) && llamadas[0].entrada.endsWith(NOTA_ENSAYO));
  assert.equal(r.sesion, 'prueba-despachador-7');
});

test('enSesion usa la sesión real de la persona sin --deliver, sin nota de ensayo y exige allowFrom', async () => {
  const { ejecutar, llamadas } = ejecutorFalso();
  const r = await turnoDani({ persona: 'BOD-01', mensaje: AVISO, enSesion: true, contactos: CONTACTOS, ejecutar });
  const turno = llamadas.find((l) => l.argumentos.includes('agent'));
  assert.ok(turno.argumentos.includes('--session-key'));
  assert.ok(turno.argumentos.includes('agent:main:whatsapp:direct:+56900000001'));
  assert.ok(!turno.argumentos.includes('--deliver') && !turno.argumentos.includes('--reply-to'));
  assert.equal(turno.entrada, AVISO);
  assert.equal(r.entregado, false);
  assert.equal(r.enSesion, true);
  const fuera = ejecutorFalso({ permitidos: ['+56999999999'] });
  await assert.rejects(turnoDani({ persona: 'BOD-01', mensaje: AVISO, enSesion: true, contactos: CONTACTOS, ejecutar: fuera.ejecutar }),
    (e) => e.codigo === 'fuera_de_allowfrom');
  assert.ok(!fuera.llamadas.some((l) => l.argumentos.includes('agent')));
});

test('una entrega no confirmada es un error; si es ambigua queda como incierta', async () => {
  const fallida = ejecutorFalso({ estadoEntrega: 'failed' });
  await assert.rejects(turnoDani({ persona: 'BOD-01', mensaje: AVISO, entregar: true, contactos: CONTACTOS, ejecutar: fallida.ejecutar }),
    (e) => e.codigo === 'entrega' && !e.incierto);
  const caida = ejecutorFalso({ codigo: 1 });
  await assert.rejects(turnoDani({ persona: 'BOD-01', mensaje: AVISO, entregar: true, contactos: CONTACTOS, ejecutar: caida.ejecutar }),
    (e) => e.codigo === 'agente' && e.incierto);
});

test('el comando remoto cita cada argumento y la VM sale solo del entorno', () => {
  const c = comandoRemoto('~/despacho-openclaw', ['openclaw', 'agent', "--x'y"]);
  assert.equal(c, "cd ~/'despacho-openclaw' && docker compose exec -T gateway 'openclaw' 'agent' '--x'\\''y'");
  assert.throws(() => leerVm({ DESPACHO_VM_CONFIG: '/no/existe' }), ErrorTurno);
  assert.throws(() => leerVm({ DESPACHO_VM: 'u@h; rm -rf', DESPACHO_VM_DIR: 'x' }), ErrorTurno);
  assert.deepEqual(leerVm({ DESPACHO_VM: 'u@vm.example', DESPACHO_VM_DIR: '~/d' }), { vm: 'u@vm.example', dir: '~/d' });
  assert.equal(claveSesion('+56900000001'), 'agent:main:whatsapp:direct:+56900000001');
});

// ---------------------------------------------------------------- plan

test('el aviso lleva ids y nombres, sin cifras', () => {
  const t = textoAviso(fila());
  assert.match(t, /^\[Despacho · aviso interno\] Avisa la acción pendiente del caso CANT-P4 a Luis Vera \(BOD-01, bodega\)/);
  assert.doesNotMatch(t.replace(/CANT-P4|BOD-01/g, ''), /\d/);
});

test('reglas: vencida, otro canal, Dani misma, sin número y tope por corrida', () => {
  const filas = [
    fila({ accion_id: 'A:aprobar:v1', vencida: true }),
    fila({ accion_id: 'B:aprobar:v1', vence: new Date('2027-12-15T11:00:00Z') }), // vence antes del reloj
    fila({ accion_id: 'C:pedir_confirmacion:v1', accion: 'pedir_confirmacion', contacto_id: 'PLA-01', contacto_canal: 'telefono' }),
    fila({ accion_id: 'D:escalar', accion: 'escalar', contacto_id: 'DES-01' }),
    fila({ accion_id: 'E:escalar', accion: 'escalar', contacto_id: 'COM-01' }),
    fila({ accion_id: 'F:aprobar:v1', vence: null }),
    fila({ accion_id: 'G:aprobar:v1' }),
    fila({ accion_id: 'H:aprobar:v1' }),
  ];
  const plan = planificar(filas, { contactos: CONTACTOS, max: 2 });
  const motivo = Object.fromEntries(plan.map((x) => [x.clave.split('|')[0], x.omitir]));
  assert.equal(motivo['A:aprobar:v1'], 'ya venció');
  assert.equal(motivo['B:aprobar:v1'], 'ya venció');
  assert.match(motivo['C:pedir_confirmacion:v1'], /telefono/);
  assert.match(motivo['D:escalar'], /Dani/);
  assert.match(motivo['E:escalar'], /E\.164/);
  assert.equal(motivo['F:aprobar:v1'], null);
  assert.equal(motivo['G:aprobar:v1'], null);
  assert.match(motivo['H:aprobar:v1'], /tope de 2/);
});

test('una versión nueva de la propuesta o un plazo nuevo es otro aviso', () => {
  const base = claveAviso(fila());
  assert.notEqual(claveAviso(fila({ accion_id: 'CANT-P4:aprobar:v2', propuesta_version: 2 })), base);
  assert.notEqual(claveAviso(fila({ vence: new Date('2027-12-17T15:00:00Z') })), base);
  assert.equal(claveAviso(fila()), base);
});

// ---------------------------------------------------------------- despachar

test('el ensayo en seco no ejecuta nada ni escribe estado', async () => {
  const entorno = entornoTemporal();
  let turnos = 0;
  const r = await despachar({ consultar: async () => BANDEJA, turno: async () => { turnos++; }, contactos: CONTACTOS, entorno });
  assert.equal(turnos, 0);
  assert.equal(r.plan.filter((x) => !x.omitir).length, 3);
  assert.throws(() => statSync(rutaEstado(entorno)));
});

test('--enviar con --caso avisa solo ese caso y la segunda corrida no repite', async () => {
  const entorno = entornoTemporal();
  const { ejecutar, llamadas } = ejecutorFalso();
  const turno = (o) => turnoDani({ ...o, ejecutar });
  const correr = () => despachar({ consultar: async () => BANDEJA, turno, modo: 'enviar', caso: 'CANT-P4', contactos: CONTACTOS, entorno });

  const r1 = await correr();
  assert.equal(r1.plan.length, 1);
  assert.equal(r1.plan[0].resultado, 'enviado');
  const turnos = llamadas.filter((l) => l.argumentos.includes('agent'));
  assert.equal(turnos.length, 1);
  assert.match(turnos[0].entrada, /caso CANT-P4 a Luis Vera \(BOD-01, bodega\)/);
  const estado = JSON.parse(readFileSync(rutaEstado(entorno), 'utf8'));
  assert.equal(Object.values(estado.avisos)[0].estado, 'enviado');
  assert.equal(statSync(rutaEstado(entorno)).mode & 0o777, 0o600);

  const r2 = await correr();
  assert.equal(r2.plan[0].omitir, 'ya se avisó');
  assert.equal(llamadas.filter((l) => l.argumentos.includes('agent')).length, 1);
});

test('un envío fuera de allowFrom no queda anotado; uno incierto no se repite', async () => {
  const entorno = entornoTemporal();
  const fuera = ejecutorFalso({ permitidos: [] });
  const r1 = await despachar({ consultar: async () => BANDEJA, turno: (o) => turnoDani({ ...o, ejecutar: fuera.ejecutar }),
    modo: 'enviar', caso: 'CANT-P4', contactos: CONTACTOS, entorno });
  assert.equal(r1.plan[0].resultado, 'no_enviado');
  assert.deepEqual(JSON.parse(readFileSync(rutaEstado(entorno), 'utf8')).avisos, {});

  const caida = ejecutorFalso({ codigo: 1 });
  const r2 = await despachar({ consultar: async () => BANDEJA, turno: (o) => turnoDani({ ...o, ejecutar: caida.ejecutar }),
    modo: 'enviar', caso: 'CANT-P4', contactos: CONTACTOS, entorno });
  assert.equal(r2.plan[0].resultado, 'incierto');
  const r3 = await despachar({ consultar: async () => BANDEJA, contactos: CONTACTOS, entorno, caso: 'CANT-P4' });
  assert.match(r3.plan[0].omitir, /sin confirmar/);
});

test('la bandeja se lee en una transacción de solo lectura (pg falso)', async () => {
  const consultas = [];
  const pool = {
    async connect() {
      return {
        async query(q) {
          const texto = typeof q === 'string' ? q : q.text;
          consultas.push(texto);
          return { rows: texto === SQL_BANDEJA ? BANDEJA : [] };
        },
        release() {},
      };
    },
  };
  const r = await despachar({ consultar: (sql) => consultarSoloLectura(pool, sql), contactos: CONTACTOS, entorno: entornoTemporal() });
  assert.deepEqual(consultas, [PREPARAR_TRANSACCION, SQL_BANDEJA, 'rollback']);
  assert.equal(r.plan.length, 3);
  assert.doesNotMatch(SQL_BANDEJA, /\b(insert|update|delete|cad_registrar)/i);
});

test('el ejecutor SSH real manda el aviso por stdin y no por argv (ssh falso)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ssh-falso-'));
  const ssh = join(dir, 'ssh');
  writeFileSync(ssh, `#!/bin/sh\nprintf '%s\\n' "$@" > "${dir}/argv"\ncat > "${dir}/stdin"\necho '{"result":{"payloads":[{"text":"ok"}]}}'\n`, { mode: 0o755 });
  const { ejecutorSsh } = await import('../src/turno.js');
  const entorno = { DESPACHO_SSH: ssh, DESPACHO_VM: 'u@vm.example', DESPACHO_VM_DIR: '~/d' };
  const r = await turnoDani({ persona: 'BOD-01', mensaje: AVISO, contactos: CONTACTOS, ejecutar: ejecutorSsh(entorno), sesionPrueba: 'prueba-despachador-1' });
  assert.equal(r.respuesta, 'ok');
  const argv = readFileSync(join(dir, 'argv'), 'utf8');
  assert.ok(argv.includes('BatchMode=yes') && argv.includes('u@vm.example'));
  assert.ok(argv.includes("docker compose exec -T gateway 'openclaw' 'agent'") && argv.includes("'--message-file' '-'"));
  assert.ok(!argv.includes('aviso interno'));
  assert.ok(readFileSync(join(dir, 'stdin'), 'utf8').startsWith(AVISO));
});
