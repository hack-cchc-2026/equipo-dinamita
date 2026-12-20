// Los errores de pg y de red pueden traer el servidor, el usuario o fragmentos
// de SQL. Al cliente solo le llega un mensaje fijo según la clase del error.
import { ErrorConfig } from './config.js';

const RED = new Set(['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT', 'EAI_AGAIN', 'EHOSTUNREACH', 'EPIPE']);
const TLS = /^(ERR_TLS|CERT_|UNABLE_TO|DEPTH_ZERO|SELF_SIGNED|ERR_SSL)/;

export function clasificar(err) {
  const codigo = typeof err?.code === 'string' ? err.code : '';
  const texto = typeof err?.message === 'string' ? err.message : '';
  if (err instanceof ErrorConfig) return 'configuracion';
  if (codigo === '57014' || /Query read timeout|timeout exceeded/i.test(texto)) return 'tiempo';
  if (codigo === '55P03') return 'bloqueo';
  if (codigo === '25006') return 'solo_lectura';
  if (codigo === '28P01' || codigo === '28000') return 'acceso';
  if (codigo === '53300' || /too many (clients|connections)|max.*clients/i.test(texto)) return 'saturada';
  if (RED.has(codigo) || TLS.test(codigo) || /Connection terminated|connect/i.test(texto)) return 'conexion';
  return 'consulta';
}

const MENSAJES = {
  configuracion: 'El servidor de Despacho no tiene bien configurada la conexión a la base.',
  tiempo: 'La consulta tardó más de lo permitido.',
  bloqueo: 'La base está ocupada y no respondió a tiempo.',
  solo_lectura: 'La consulta intentó modificar datos y fue bloqueada.',
  acceso: 'La base rechazó el acceso del servidor de Despacho.',
  saturada: 'La base no tiene conexiones libres en este momento.',
  conexion: 'No pude conectarme con la base de datos.',
  consulta: 'La base devolvió un error al consultar.',
};

export function mensajeSeguro(err) {
  const clase = clasificar(err);
  return {
    clase,
    texto: `${MENSAJES[clase]} No hay cifras disponibles: no las inventes ni las saques de memoria. Avisa que no pudiste consultar y vuelve a intentar en un momento.`,
  };
}

// Para stderr: solo la clase y el código SQLSTATE, nunca el mensaje.
export function registro(nombre, err) {
  const codigo = typeof err?.code === 'string' && /^[A-Z0-9_]{1,40}$/.test(err.code) ? err.code : 'sin_codigo';
  return `[despacho-mcp] ${nombre}: ${clasificar(err)} (${codigo})\n`;
}
