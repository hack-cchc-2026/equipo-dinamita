#!/usr/bin/env node
// Único camino por el que nuestros scripts hacen que Dani tome un turno en la
// conversación de WhatsApp de una persona. Corre `openclaw agent` en el gateway
// de la VM por SSH. El mensaje viaja por stdin (`--message-file -`), nunca en la
// línea de comandos.
//
// Con entregar=false el turno corre en una sesión de prueba desechable
// (`prueba-despachador-…`) y no se envía nada. Con entregar=true corre en la
// sesión real de esa persona (`agent:main:whatsapp:direct:<E.164>`, la que crea
// `session.dmScope: per-channel-peer`) y OpenClaw entrega la respuesta por
// WhatsApp; antes se comprueba que el número esté en channels.whatsapp.allowFrom.
//
// Los números reales, la VM y la carpeta del compose salen de archivos privados
// fuera de Git o del entorno. Nada de eso se imprime: los números se enmascaran.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RUTA_CONTACTOS = '~/.config/dani-despacho/contactos.json';
export const RUTA_VM = '~/.config/dani-despacho/vm.json';
export const PREFIJO_AVISO = '[Despacho · aviso interno]';
export const AGENTE = 'main';
const PERSONA = /^[A-Z]{3}-\d{2}$/;
const E164 = /^\+[1-9]\d{7,14}$/;
const DESTINO_VM = /^(?:[A-Za-z0-9._-]+@)?[A-Za-z0-9.-]+$/;
const CARPETA_VM = /^[A-Za-z0-9._~/-]+$/;
const MAX_MENSAJE = 20000;
export const NOTA_ENSAYO = '(Ensayo del despachador: nadie recibe este turno. Redacta el mensaje que le enviarías a esa persona y no registres nada con las herramientas.)';
const PLAZO_TURNO_S = 300;

export class ErrorTurno extends Error {
  constructor(mensaje, { codigo = 'turno', incierto = false } = {}) {
    super(mensaje);
    this.codigo = codigo;
    // incierto: el gateway pudo haber aceptado el turno (y entregado) aunque
    // nosotros no vimos el resultado. Quien llama no debe reintentar a ciegas.
    this.incierto = incierto;
  }
}

function expandir(ruta) {
  return ruta.startsWith('~/') ? resolve(homedir(), ruta.slice(2)) : resolve(ruta);
}

export function enmascarar(numero) {
  const s = String(numero ?? '');
  return s.length > 6 ? `${s.slice(0, 4)}${'•'.repeat(s.length - 6)}${s.slice(-2)}` : '••••';
}

// Borra cualquier secuencia que parezca un teléfono antes de mostrar un error.
export function limpiar(texto) {
  return String(texto ?? '').replace(/\+?\d[\d ]{6,}\d/g, '<número>').slice(0, 600);
}

export const rutaContactos = (entorno = process.env) => expandir(entorno.DESPACHO_CONTACTOS || RUTA_CONTACTOS);

export function leerContactos(entorno = process.env) {
  const ruta = rutaContactos(entorno);
  let datos;
  try {
    datos = JSON.parse(readFileSync(ruta, 'utf8'));
  } catch {
    throw new ErrorTurno('No pude leer el archivo privado de contactos (DESPACHO_CONTACTOS).', { codigo: 'contactos' });
  }
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new ErrorTurno('El archivo de contactos debe ser un objeto {"BOD-01": "+569…"}.', { codigo: 'contactos' });
  }
  return datos;
}

export function numeroDe(persona, contactos) {
  if (typeof persona !== 'string' || !PERSONA.test(persona)) {
    throw new ErrorTurno('Persona inválida: se espera un id como BOD-01.', { codigo: 'persona' });
  }
  if (!Object.hasOwn(contactos, persona)) {
    throw new ErrorTurno(`${persona} no está en el archivo de contactos.`, { codigo: 'sin_numero' });
  }
  const numero = typeof contactos[persona] === 'string' ? contactos[persona].replace(/[\s-]/g, '') : '';
  if (!E164.test(numero)) {
    throw new ErrorTurno(`El número de ${persona} no tiene formato E.164 (+569…).`, { codigo: 'numero_invalido' });
  }
  return numero;
}

export function leerVm(entorno = process.env) {
  let vm = entorno.DESPACHO_VM;
  let dir = entorno.DESPACHO_VM_DIR;
  if (!vm || !dir) {
    try {
      const datos = JSON.parse(readFileSync(expandir(entorno.DESPACHO_VM_CONFIG || RUTA_VM), 'utf8'));
      vm = vm || datos.vm;
      dir = dir || datos.dir;
    } catch {
      // sin archivo: se valida abajo
    }
  }
  if (typeof vm !== 'string' || !DESTINO_VM.test(vm)) {
    throw new ErrorTurno('Falta DESPACHO_VM (usuario@host) o no es válido.', { codigo: 'vm' });
  }
  if (typeof dir !== 'string' || !CARPETA_VM.test(dir)) {
    throw new ErrorTurno('Falta DESPACHO_VM_DIR (carpeta del compose en la VM) o no es válida.', { codigo: 'vm' });
  }
  return { vm, dir };
}

const citar = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

// Comando remoto: entra a la carpeta del compose y corre openclaw en el servicio
// gateway sin TTY (-T), con stdin conectado.
export function comandoRemoto(dir, argumentos) {
  // `~/` va sin comillas para que el shell remoto lo expanda.
  const carpeta = dir.startsWith('~/') ? `~/${citar(dir.slice(2))}` : citar(dir);
  return `cd ${carpeta} && docker compose exec -T gateway ${argumentos.map(citar).join(' ')}`;
}

// Ejecutor por defecto: ssh a la VM. `entrada` va por stdin.
export function ejecutorSsh(entorno = process.env) {
  return ({ argumentos, entrada = '' }) => {
    const { vm, dir } = leerVm(entorno);
    const opciones = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'StrictHostKeyChecking=yes',
      '-o', 'ForwardAgent=no', '-o', 'ClearAllForwardings=yes'];
    return new Promise((resolver, rechazar) => {
      const hijo = spawn(entorno.DESPACHO_SSH || 'ssh', [...opciones, vm, comandoRemoto(dir, argumentos)], { stdio: ['pipe', 'pipe', 'pipe'] });
      let salida = '';
      let error = '';
      hijo.stdout.on('data', (d) => { salida += d; });
      hijo.stderr.on('data', (d) => { error += d; });
      hijo.on('error', rechazar);
      hijo.on('close', (codigo) => resolver({ codigo, salida, error }));
      hijo.stdin.end(entrada);
    });
  };
}

export async function allowFrom(ejecutar) {
  const r = await ejecutar({ argumentos: ['openclaw', 'config', 'get', 'channels.whatsapp.allowFrom', '--json'], entrada: '' });
  let lista;
  try {
    lista = r.codigo === 0 ? JSON.parse(r.salida) : null;
  } catch {
    lista = null;
  }
  if (!Array.isArray(lista)) {
    throw new ErrorTurno('No pude leer channels.whatsapp.allowFrom de OpenClaw.', { codigo: 'allowfrom' });
  }
  return lista.map((x) => String(x).replace(/[\s-]/g, ''));
}

// Lee la respuesta JSON de `openclaw agent --json`. Por Gateway trae
// result.payloads y result.deliveryStatus; con --deliver también deliveryStatus
// arriba (docs/cli/agent.md, «JSON delivery status»).
export function leerRespuesta(salida) {
  let j;
  try {
    j = JSON.parse(salida);
  } catch {
    return { texto: null, entrega: null, json: null };
  }
  const cargas = j?.payloads ?? j?.result?.payloads ?? [];
  const texto = Array.isArray(cargas) ? cargas.map((p) => p?.text).filter(Boolean).join('\n\n') || null : null;
  return { texto, entrega: j?.deliveryStatus ?? j?.result?.deliveryStatus ?? null, json: j };
}

export const claveSesion = (numero) => `agent:${AGENTE}:whatsapp:direct:${numero}`;

// enSesion: el turno corre en la sesión real de la persona sin enviarle nada.
// Sirve para pasarle a Dani la transcripción de una llamada: ella registra lo
// acordado y el chat de esa persona queda con ese contexto.
export async function turnoDani({ persona, mensaje, entregar = false, enSesion = false, ejecutar, entorno = process.env, contactos, sesionPrueba } = {}) {
  if (typeof mensaje !== 'string' || !mensaje.trim()) throw new ErrorTurno('El mensaje está vacío.', { codigo: 'mensaje' });
  if (mensaje.length > MAX_MENSAJE) throw new ErrorTurno('El mensaje es demasiado largo.', { codigo: 'mensaje' });
  if (!mensaje.trimStart().startsWith(PREFIJO_AVISO)) {
    throw new ErrorTurno(`El mensaje debe empezar con «${PREFIJO_AVISO}».`, { codigo: 'mensaje' });
  }
  const numero = numeroDe(persona, contactos ?? leerContactos(entorno));
  const correr = ejecutar ?? ejecutorSsh(entorno);

  let argumentos;
  let sesion;
  const real = entregar || enSesion;
  if (real) {
    const permitidos = await allowFrom(correr);
    if (!permitidos.includes(numero)) {
      throw new ErrorTurno(`El número de ${persona} no está en channels.whatsapp.allowFrom: no se usa su sesión.`, { codigo: 'fuera_de_allowfrom' });
    }
    sesion = claveSesion(numero);
    argumentos = ['openclaw', 'agent', '--agent', AGENTE, '--session-key', sesion, '--message-file', '-',
      ...(entregar ? ['--deliver', '--reply-channel', 'whatsapp', '--reply-to', numero] : []),
      '--json', '--timeout', String(PLAZO_TURNO_S)];
  } else {
    sesion = sesionPrueba ?? `prueba-despachador-${persona.toLowerCase()}-${Date.now().toString(36)}`;
    if (!/^prueba-despachador-[a-z0-9-]+$/.test(sesion)) throw new ErrorTurno('Id de sesión de prueba inválido.', { codigo: 'sesion' });
    argumentos = ['openclaw', 'agent', '--agent', AGENTE, '--session-id', sesion, '--message-file', '-',
      '--json', '--timeout', String(PLAZO_TURNO_S)];
  }

  // En ensayo no hay persona al otro lado: se le pide a Dani que no registre
  // nada, por si algún día tiene herramientas de escritura habilitadas.
  const entrada = real ? mensaje : `${mensaje.trimEnd()}\n\n${NOTA_ENSAYO}`;
  let r;
  try {
    r = await correr({ argumentos, entrada });
  } catch {
    throw new ErrorTurno('No pude ejecutar ssh hacia la VM.', { codigo: 'ssh' });
  }
  const { texto, entrega } = leerRespuesta(r.salida);
  const sesionVisible = real ? claveSesion(enmascarar(numero)) : sesion;
  if (r.codigo === 255) {
    // ssh no conectó: el turno no llegó al gateway.
    throw new ErrorTurno(`ssh no conectó con la VM: ${limpiar(r.error)}`, { codigo: 'ssh' });
  }
  if (r.codigo !== 0) {
    // Exit 1 o 75 tras aceptar el turno: el gateway puede haberlo terminado.
    throw new ErrorTurno(`openclaw agent terminó con código ${r.codigo}: ${limpiar(r.error)}`, { codigo: 'agente', incierto: real });
  }
  if (entregar && entrega?.status !== 'sent') {
    throw new ErrorTurno(`OpenClaw no confirmó la entrega (${entrega?.status ?? 'sin deliveryStatus'}${entrega?.reason ? `, ${entrega.reason}` : ''}).`,
      { codigo: 'entrega', incierto: entrega?.status === 'partial_failed' || !entrega });
  }
  return { persona, numero: enmascarar(numero), entregado: Boolean(entregar), enSesion: Boolean(real), sesion: sesionVisible, respuesta: texto, entrega };
}

// ------------------------------------------------------------------ CLI
function argumentosCli(argv) {
  const o = { entregar: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--persona') o.persona = argv[++i];
    else if (a === '--mensaje-archivo') o.archivo = argv[++i];
    else if (a === '--entregar') o.entregar = true;
    else throw new ErrorTurno(`Opción desconocida: ${a}`, { codigo: 'uso' });
  }
  if (!o.persona || !o.archivo) throw new ErrorTurno('Uso: node src/turno.js --persona BOD-01 --mensaje-archivo <ruta|-> [--entregar]', { codigo: 'uso' });
  return o;
}

async function leerStdin() {
  let s = '';
  for await (const d of process.stdin) s += d;
  return s;
}

async function principal() {
  const o = argumentosCli(process.argv.slice(2));
  const mensaje = o.archivo === '-' ? await leerStdin() : readFileSync(o.archivo, 'utf8');
  const r = await turnoDani({ persona: o.persona, mensaje, entregar: o.entregar });
  process.stdout.write(`${JSON.stringify(r, null, 2)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  principal().catch((err) => {
    process.stderr.write(`[turno] ${err instanceof ErrorTurno ? err.message : 'error inesperado'}\n`);
    process.exit(err?.codigo === 'uso' ? 2 : 1);
  });
}
