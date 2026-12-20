// Directorio de contactos: quién escribe según el número del canal, y la regla
// del remitente en las herramientas registrar_*. Archivos temporales, base falsa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cargarDirectorio, normalizarNumero, resolverNumero, verificarRemitente } from '../src/directorio.js';
import { ESCRITURAS } from '../src/escritura.js';
import { HERRAMIENTAS } from '../src/herramientas.js';
import { ejecutarEscritura, ejecutarHerramienta } from '../src/mcp.js';

const CARPETA = mkdtempSync(join(tmpdir(), 'despacho-directorio-'));
function archivo(nombre, contenido) {
  const ruta = join(CARPETA, nombre);
  writeFileSync(ruta, typeof contenido === 'string' ? contenido : JSON.stringify(contenido));
  return { DESPACHO_CONTACTOS: ruta };
}

const LUIS = '+56911112222';
const CARLOS = '+56933334444';
const OTRO = '+56955556666';
const entorno = archivo('contactos.json', { 'BOD-01': LUIS, 'TER-01': '+569 3333-4444', 'PRV-01': '+56977778888' });
const SIN_ARCHIVO = { DESPACHO_CONTACTOS: join(CARPETA, 'no-existe.json') };

const PERSONAS = [
  { id: 'BOD-01', nombre: 'Luis Vera', cargo: 'Jefe de bodega', rol: 'bodega', empresa: 'Constructora Aromos', telefono: LUIS },
  { id: 'TER-01', nombre: 'Carlos Soto', cargo: 'Jefe de terreno', rol: 'terreno', empresa: 'Constructora Aromos', telefono: CARLOS },
];
// Base falsa de lectura: responde cad_persona por id y anota cada consulta.
function baseFalsa() {
  const consultas = [];
  const consultar = async (sql, p) => {
    consultas.push([sql, p]);
    return PERSONAS.filter((x) => p[0].includes(x.id));
  };
  return { consultar, consultas };
}

const quienEscribe = HERRAMIENTAS.find((h) => h.nombre === 'quien_escribe');
const aprobacion = ESCRITURAS.find((d) => d.nombre === 'registrar_aprobacion');
const APROBAR = { caso: 'IDEN-1847', version: 1, persona_id: 'BOD-01', canal: 'whatsapp', texto: 'Ok, dale', clave: 'wa-0101' };

test('normaliza números y JID de WhatsApp a E.164', () => {
  for (const entrada of ['+56911112222', '56911112222', '+56 9 1111 2222', '+56-9-1111-2222', ' (+56) 9 1111.2222 ',
    '56911112222@s.whatsapp.net', '56911112222:12@s.whatsapp.net', '56911112222@c.us', 'whatsapp:+56911112222']) {
    assert.equal(normalizarNumero(entrada), LUIS, entrada);
  }
  for (const malo of ['', 'hola', '+0123', '56911112222@g.us', '123456789012345@lid', '+56 9 1111 2222 3333 4444', null, 56911112222]) {
    assert.equal(normalizarNumero(malo), null, String(malo));
  }
});

test('directorio: resuelve en E.164, sin archivo queda sin configurar, archivo roto es inválido', () => {
  assert.deepEqual(resolverNumero('56911112222@s.whatsapp.net', entorno), { estado: 'conocido', persona_id: 'BOD-01' });
  assert.deepEqual(resolverNumero(CARLOS, entorno), { estado: 'conocido', persona_id: 'TER-01' });
  assert.deepEqual(resolverNumero(OTRO, entorno), { estado: 'desconocido' });
  assert.deepEqual(resolverNumero('no es número', entorno), { estado: 'desconocido' });
  assert.deepEqual(cargarDirectorio(SIN_ARCHIVO), { estado: 'sin_configurar' });
  assert.deepEqual(resolverNumero(LUIS, SIN_ARCHIVO), { estado: 'sin_configurar' });
  assert.deepEqual(resolverNumero(LUIS, archivo('roto.json', '{"BOD-01": ')), { estado: 'invalido' });
  assert.deepEqual(resolverNumero(LUIS, archivo('lista.json', [LUIS])), { estado: 'invalido' });
});

test('directorio: un número repetido para dos personas no resuelve a ninguna', () => {
  const dup = archivo('duplicado.json', { 'BOD-01': LUIS, 'TER-01': '56911112222', 'PRV-01': OTRO });
  assert.deepEqual(resolverNumero(LUIS, dup), { estado: 'duplicado', personas: ['BOD-01', 'TER-01'] });
  assert.deepEqual(resolverNumero(OTRO, dup), { estado: 'conocido', persona_id: 'PRV-01' });
});

test('directorio: se lee en cada consulta, sin reiniciar', () => {
  const cambiante = archivo('cambia.json', { 'BOD-01': LUIS });
  assert.equal(resolverNumero(CARLOS, cambiante).estado, 'desconocido');
  archivo('cambia.json', { 'BOD-01': LUIS, 'TER-01': CARLOS });
  assert.deepEqual(resolverNumero(CARLOS, cambiante), { estado: 'conocido', persona_id: 'TER-01' });
});

test('quien_escribe: número conocido devuelve la persona de cad_persona, sin teléfono', async () => {
  const { consultar, consultas } = baseFalsa();
  const r = await ejecutarHerramienta(quienEscribe, { numero: '56911112222:3@s.whatsapp.net' }, consultar, { entorno });
  assert.equal(r.isError, undefined);
  assert.deepEqual(r.structuredContent.persona,
    { id: 'BOD-01', nombre: 'Luis Vera', cargo: 'Jefe de bodega', rol: 'bodega', empresa: 'Constructora Aromos' });
  assert.equal(r.structuredContent.conocido, true);
  assert.deepEqual(consultas[0][1], [['BOD-01']]);
  assert.match(consultas[0][0], /from nexo\.cad_persona/);
  assert.doesNotMatch(r.content[0].text, /\d{8}/);
});

test('quien_escribe: número desconocido y directorio sin configurar no consultan la base', async () => {
  const { consultar, consultas } = baseFalsa();
  const d = await ejecutarHerramienta(quienEscribe, { numero: OTRO }, consultar, { entorno });
  assert.equal(d.structuredContent.conocido, false);
  assert.match(d.structuredContent.mensaje, /no está registrado en la obra: no se registra nada a su nombre/);
  const s = await ejecutarHerramienta(quienEscribe, { numero: LUIS }, consultar, { entorno: SIN_ARCHIVO });
  assert.deepEqual(Object.keys(s.structuredContent).sort(), ['conocido', 'directorio', 'mensaje']);
  assert.equal(s.structuredContent.directorio, 'sin_configurar');
  const dup = await ejecutarHerramienta(quienEscribe, { numero: LUIS }, consultar,
    { entorno: archivo('dup2.json', { 'BOD-01': LUIS, 'TER-01': LUIS }) });
  assert.equal(dup.structuredContent.conocido, false);
  assert.match(dup.structuredContent.mensaje, /más de una persona .*BOD-01 y TER-01/);
  assert.equal(consultas.length, 0);
});

test('registrar_*: rechazos del remitente sin llamar a la base de escritura', async () => {
  let escrituras = 0;
  const escribir = async () => { escrituras += 1; return { ok: true }; };
  const { consultar } = baseFalsa();
  const opciones = { consultar, entorno };

  const falta = await ejecutarEscritura(aprobacion, APROBAR, escribir, opciones);
  assert.equal(falta.isError, undefined);
  assert.equal(falta.structuredContent.ok, false);
  assert.equal(falta.structuredContent.codigo, 'falta_remitente');

  const desconocido = await ejecutarEscritura(aprobacion, { ...APROBAR, remitente: OTRO }, escribir, opciones);
  assert.equal(desconocido.structuredContent.codigo, 'remitente_desconocido');
  assert.match(desconocido.structuredContent.mensaje, /no está en el directorio .* no se registra nada a nombre de BOD-01/);

  // Carlos escribe desde su número diciendo que es Luis, de bodega.
  const ajeno = await ejecutarEscritura(aprobacion, { ...APROBAR, remitente: '56933334444@s.whatsapp.net' }, escribir, opciones);
  assert.equal(ajeno.structuredContent.ok, false);
  assert.equal(ajeno.structuredContent.codigo, 'remitente_no_autorizado');
  assert.match(ajeno.structuredContent.mensaje, /llegó del número de Carlos Soto \(terreno\), no del de Luis Vera \(bodega\)/);
  assert.deepEqual(ajeno.structuredContent.detalle, { remitente: { id: 'TER-01', nombre: 'Carlos Soto', rol: 'terreno' } });
  assert.doesNotMatch(ajeno.content[0].text, /\d{8}/);

  // Si la lectura de nombres falla, el rechazo sigue en pie con los ids.
  const sinNombres = await ejecutarEscritura(aprobacion, { ...APROBAR, remitente: CARLOS }, escribir,
    { entorno, consultar: async () => { throw new Error('sin conexión'); } });
  assert.equal(sinNombres.structuredContent.codigo, 'remitente_no_autorizado');
  assert.match(sinNombres.structuredContent.mensaje, /número de TER-01, no del de BOD-01/);

  const roto = await ejecutarEscritura(aprobacion, { ...APROBAR, remitente: LUIS }, escribir,
    { entorno: archivo('roto2.json', 'no json') });
  assert.equal(roto.structuredContent.codigo, 'directorio_invalido');

  assert.equal(escrituras, 0);
});

test('registrar_*: remitente correcto registra y no viaja a la base; otros canales, Dani y sin directorio no cambian', async () => {
  const llamadas = [];
  const escribir = async (nombre, p) => { llamadas.push([nombre, p]); return { ok: true, caso: p[0] }; };
  const ok = await ejecutarEscritura(aprobacion, { ...APROBAR, remitente: '+56 9 1111 2222' }, escribir, { entorno });
  assert.equal(ok.structuredContent.ok, true);
  assert.deepEqual(llamadas[0], ['registrar_aprobacion', ['IDEN-1847', 1, 'BOD-01', 'whatsapp', 'Ok, dale', 'wa-0101']]);

  await ejecutarEscritura(aprobacion, { ...APROBAR, canal: 'telefono', clave: 'll-1' }, escribir, { entorno });
  await ejecutarEscritura(aprobacion, { ...APROBAR, clave: 'wa-0102' }, escribir, { entorno: SIN_ARCHIVO });
  const solicitud = ESCRITURAS.find((d) => d.nombre === 'registrar_solicitud');
  await ejecutarEscritura(solicitud, { caso: 'IDEN-1847', persona_id: 'DES-01', canal: 'whatsapp', texto: 'Propuesta', clave: 'wa-0103' },
    escribir, { entorno });
  assert.equal(llamadas.length, 4);
  assert.ok(llamadas.every(([, p]) => !p.some((x) => String(x).includes('1111'))));

  // La regla está en las seis herramientas: todas aceptan remitente.
  for (const d of ESCRITURAS) assert.ok(d.entrada.remitente, d.nombre);
  assert.equal(await verificarRemitente({ ...APROBAR, remitente: LUIS }, { entorno }), null);
});
