#!/usr/bin/env node
// Despachador: lee nexo.cad_bandeja (solo lectura), decide qué acciones piden
// que Dani abra la conversación por WhatsApp y, con --enviar, se lo pide a Dani
// con un aviso interno (ids y nombres, sin cifras) a través de turnoDani.
//
// Por defecto es un ensayo en seco: imprime el plan y no toca la VM.
// Cada acción se avisa una sola vez: la memoria vive en un JSON privado fuera
// de Git (DESPACHO_ESTADO_DIR, por defecto ~/.local/state/dani-despacho).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { cargarConexion } from './config.js';
import { consultarSoloLectura, crearPool } from './db.js';
import { mensajeSeguro } from './errores.js';
import { ErrorTurno, leerContactos, numeroDe, PREFIJO_AVISO, turnoDani } from './turno.js';

export const MAX_POR_CORRIDA = 3;
export const RUTA_ESTADO = '~/.local/state/dani-despacho';
// Personas que son Dani misma: sus acciones no se le avisan a nadie.
const PROPIAS = new Set(['DES-01']);

export const SQL_BANDEJA = `select b.accion_id, b.caso, b.caso_tipo, b.accion, b.contacto_id, b.contacto_nombre,
       b.contacto_rol, b.contacto_canal, b.propuesta_version, b.aprobada, b.vence, b.vence_texto, b.vencida, b.ahora
  from nexo.cad_bandeja b
 order by b.vence nulls last, b.caso, b.accion_id`;

// Qué le pide el aviso a Dani según la acción (CONTRATO.md, «Qué significa cada accion»).
const ENCARGO = {
  proponer: 'preséntale la propuesta y pídele su OK',
  aprobar: 'pídele que apruebe la propuesta vigente',
  pedir_confirmacion: 'pídele que confirme la propuesta aprobada',
  recibir: 'recuérdale la recepción comprometida',
  reponer: 'pídele que reponga lo que la guía trajo rechazado',
  escalar: 'avísale que el caso quedó escalado y qué tiene que decidir',
};

const expandir = (r) => (r.startsWith('~/') ? resolve(homedir(), r.slice(2)) : resolve(r));
const iso = (t) => (t instanceof Date ? t.toISOString() : t ? new Date(t).toISOString() : null);

// Clave de idempotencia: la acción (accion_id ya trae caso, acción y versión o
// entrega), la persona, la versión vigente de la propuesta y el vencimiento.
// Una versión nueva, otra acción o un ciclo nuevo con otro plazo es otro aviso.
export function claveAviso(f) {
  return [f.accion_id, f.contacto_id, `v${f.propuesta_version ?? 0}`, iso(f.vence) ?? 'sin-vence'].join('|');
}

export function textoAviso(f) {
  const encargo = ENCARGO[f.accion] ?? 'avísale la acción pendiente';
  return `${PREFIJO_AVISO} Avisa la acción pendiente del caso ${f.caso} a ${f.contacto_nombre} (${f.contacto_id}, ${f.contacto_rol}): ${encargo}. Las cifras y el plazo salen de la bandeja.`;
}

// Decide fila por fila. Devuelve el plan completo, con el motivo de cada omisión.
export function planificar(filas, { avisados = {}, contactos = null, caso, persona, max = MAX_POR_CORRIDA } = {}) {
  const plan = [];
  let elegidos = 0;
  for (const f of filas) {
    if (caso && f.caso !== caso) continue;
    if (persona && f.contacto_id !== persona) continue;
    const clave = claveAviso(f);
    const item = {
      clave, caso: f.caso, accion: f.accion, persona: f.contacto_id, nombre: f.contacto_nombre, rol: f.contacto_rol,
      canal: f.contacto_canal, version: f.propuesta_version ?? null, vence: f.vence_texto ?? null,
      aviso: textoAviso(f), omitir: null,
    };
    const vence = f.vence ? new Date(f.vence).getTime() : null;
    const ahora = f.ahora ? new Date(f.ahora).getTime() : null;
    if (!f.contacto_id) item.omitir = 'la acción no tiene contacto';
    else if (PROPIAS.has(f.contacto_id)) item.omitir = 'es trabajo de Dani, no de una persona';
    else if (!ENCARGO[f.accion]) item.omitir = `acción desconocida (${f.accion})`;
    else if (f.vencida || (vence !== null && ahora !== null && vence <= ahora)) item.omitir = 'ya venció';
    else if (f.contacto_canal !== 'whatsapp') item.omitir = `su canal es ${f.contacto_canal ?? 'desconocido'}, no WhatsApp`;
    else if (avisados[clave]) item.omitir = avisados[clave].estado === 'enviado' ? 'ya se avisó' : 'hay un envío sin confirmar: revisar la sesión';
    else if (contactos) {
      try {
        numeroDe(f.contacto_id, contactos);
      } catch (err) {
        item.omitir = err.message;
      }
    }
    if (!item.omitir && elegidos >= max) item.omitir = `tope de ${max} avisos por corrida`;
    if (!item.omitir) elegidos++;
    plan.push(item);
  }
  return plan;
}

// ------------------------------------------------------------- estado
export function rutaEstado(entorno = process.env) {
  return join(expandir(entorno.DESPACHO_ESTADO_DIR || RUTA_ESTADO), 'avisos.json');
}

export function leerEstado(ruta) {
  try {
    const d = JSON.parse(readFileSync(ruta, 'utf8'));
    return d && typeof d.avisos === 'object' ? d : { version: 1, avisos: {} };
  } catch {
    return { version: 1, avisos: {} };
  }
}

export function guardarEstado(ruta, estado) {
  mkdirSync(resolve(ruta, '..'), { recursive: true, mode: 0o700 });
  const tmp = `${ruta}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(estado, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, ruta);
}

// ------------------------------------------------------------- corrida
// consultar: (sql) => filas. turno: turnoDani (inyectable). modo: seco | ensayar | enviar.
export async function despachar({ consultar, turno = turnoDani, modo = 'seco', caso, persona, max = MAX_POR_CORRIDA,
  entorno = process.env, contactos, salida = () => {} } = {}) {
  const filas = await consultar(SQL_BANDEJA);
  const ruta = rutaEstado(entorno);
  const estado = leerEstado(ruta);
  let agenda = contactos;
  if (agenda === undefined) {
    try {
      agenda = leerContactos(entorno);
    } catch (err) {
      if (modo !== 'seco') throw err;
      agenda = null;
      salida(`Aviso: ${err.message} El plan no comprueba números.`);
    }
  }
  const plan = planificar(filas, { avisados: estado.avisos, contactos: agenda, caso, persona, max });
  if (modo === 'seco') return { modo, plan };

  for (const item of plan.filter((x) => !x.omitir)) {
    if (modo === 'ensayar') {
      try {
        const r = await turno({ persona: item.persona, mensaje: item.aviso, entregar: false, contactos: agenda, entorno });
        Object.assign(item, { resultado: 'ensayado', sesion: r.sesion, respuesta: r.respuesta });
      } catch (err) {
        Object.assign(item, { resultado: 'error', error: err instanceof ErrorTurno ? err.message : 'error inesperado' });
      }
      continue;
    }
    // Se anota antes de enviar: si el proceso muere a mitad, la próxima corrida
    // no repite el mensaje (queda «sin confirmar» para revisarlo a mano).
    estado.avisos[item.clave] = { caso: item.caso, accion: item.accion, persona: item.persona, estado: 'enviando', desde: new Date().toISOString() };
    guardarEstado(ruta, estado);
    try {
      const r = await turno({ persona: item.persona, mensaje: item.aviso, entregar: true, contactos: agenda, entorno });
      estado.avisos[item.clave] = { ...estado.avisos[item.clave], estado: 'enviado', enviado_en: new Date().toISOString() };
      Object.assign(item, { resultado: 'enviado', sesion: r.sesion, respuesta: r.respuesta });
    } catch (err) {
      const incierto = err instanceof ErrorTurno ? err.incierto : true;
      if (incierto) estado.avisos[item.clave].estado = 'incierto';
      else delete estado.avisos[item.clave];
      Object.assign(item, { resultado: incierto ? 'incierto' : 'no_enviado', error: err instanceof ErrorTurno ? err.message : 'error inesperado' });
    }
    guardarEstado(ruta, estado);
  }
  return { modo, plan };
}

// ------------------------------------------------------------- CLI
function opciones(argv) {
  const o = { modo: 'seco', max: MAX_POR_CORRIDA };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--enviar') o.modo = 'enviar';
    else if (a === '--ensayar') o.modo = 'ensayar';
    else if (a === '--caso') o.caso = String(argv[++i] ?? '').toUpperCase();
    else if (a === '--persona') o.persona = String(argv[++i] ?? '').toUpperCase();
    else if (a === '--max') o.max = Number.parseInt(argv[++i], 10);
    else if (a === '--vigilar') o.vigilar = Number.parseInt(argv[++i], 10);
    else if (a === '--json') o.json = true;
    else throw new Error(`Opción desconocida: ${a}`);
  }
  if (!Number.isInteger(o.max) || o.max < 1 || o.max > 20) throw new Error('--max debe ser un entero entre 1 y 20.');
  if (o.vigilar !== undefined && (!Number.isInteger(o.vigilar) || o.vigilar < 30)) throw new Error('--vigilar pide segundos (30 o más).');
  return o;
}

export function imprimirPlan({ modo, plan }) {
  const lineas = [`Despachador · modo ${modo === 'seco' ? 'ensayo en seco (no envía nada)' : modo} · ${plan.length} acciones`];
  for (const x of plan) {
    const estado = x.omitir ? `OMITE: ${x.omitir}` : modo === 'seco' ? 'SE AVISARÍA' : (x.resultado ?? '').toUpperCase();
    lineas.push(`- ${x.caso} · ${x.accion}${x.version ? ` v${x.version}` : ''} → ${x.nombre} (${x.persona}, ${x.rol}, ${x.canal}) · vence ${x.vence ?? '—'} · ${estado}`);
    if (!x.omitir) lineas.push(`    aviso: ${x.aviso}`);
    if (x.sesion) lineas.push(`    sesión: ${x.sesion}`);
    if (x.respuesta) lineas.push(`    Dani: ${x.respuesta.replace(/\n+/g, ' ')}`);
    if (x.error) lineas.push(`    error: ${x.error}`);
  }
  return lineas.join('\n');
}

async function unaCorrida(o) {
  const pool = crearPool(cargarConexion());
  try {
    const r = await despachar({
      consultar: (sql) => consultarSoloLectura(pool, sql),
      modo: o.modo, caso: o.caso, persona: o.persona, max: o.max,
      salida: (t) => process.stderr.write(`${t}\n`),
    });
    process.stdout.write(`${o.json ? JSON.stringify(r, null, 2) : imprimirPlan(r)}\n`);
  } finally {
    await pool.end();
  }
}

async function principal() {
  const o = opciones(process.argv.slice(2));
  if (!o.vigilar) return unaCorrida(o);
  let seguir = true;
  process.on('SIGINT', () => { seguir = false; });
  while (seguir) {
    try {
      await unaCorrida(o);
    } catch (err) {
      process.stderr.write(`[despachador] ${err instanceof ErrorTurno ? err.message : mensajeSeguro(err).texto.split('.')[0]}\n`);
    }
    for (let s = 0; s < o.vigilar && seguir; s++) await new Promise((r) => setTimeout(r, 1000));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  principal().catch((err) => {
    const texto = err instanceof ErrorTurno || /^(Opción|--)/.test(err?.message ?? '') ? err.message : mensajeSeguro(err).texto.split('.')[0];
    process.stderr.write(`[despachador] ${texto}\n`);
    process.exit(1);
  });
}
