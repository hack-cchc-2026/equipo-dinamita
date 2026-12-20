#!/usr/bin/env node
// Punto de entrada. Por defecto habla MCP por stdio (así lo lanza OpenClaw).
// Con --http <puerto> sirve Streamable HTTP solo en 127.0.0.1 y exige un token
// bearer en DESPACHO_MCP_TOKEN.
import { createServer } from 'node:http';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual, createHash } from 'node:crypto';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { cargarConexion } from './config.js';
import { crearPool, consultarSoloLectura, transaccionMotor } from './db.js';
import { crearServidorMcp } from './mcp.js';
import { ESCRITURAS, escrituraHabilitada } from './escritura.js';

// Llamadas fijas permitidas al camino de escritura (una por herramienta registrar_*).
const LLAMADAS_DANI = Object.freeze(Object.fromEntries(ESCRITURAS.map((d) => [d.nombre, d.sql])));

const MAX_CUERPO = 64 * 1024;

// El pool se crea en la primera consulta: listar herramientas no abre conexiones.
function crearConsultor() {
  let pool = null;
  const consultar = (sql, parametros) => {
    if (!pool) pool = crearPool(cargarConexion());
    return consultarSoloLectura(pool, sql, parametros);
  };
  consultar.cerrar = async () => {
    if (pool) await pool.end().catch(() => {});
  };
  // Con DESPACHO_ESCRITURA=1, escribir ejecuta una llamada nexo.cad_registrar_* en su propia transacción.
  consultar.escribir = escrituraHabilitada()
    ? (nombre, parametros) => {
        if (!pool) pool = crearPool(cargarConexion());
        return transaccionMotor(pool, { llamadas: LLAMADAS_DANI, lecturas: [] }, ({ llamar }) => llamar(nombre, parametros));
      }
    : null;
  return consultar;
}

function leerArgumentos(argv) {
  const i = argv.indexOf('--http');
  if (i === -1) return { modo: 'stdio' };
  const puerto = Number.parseInt(argv[i + 1], 10);
  if (!Number.isInteger(puerto) || puerto < 1024 || puerto > 65535) {
    throw new Error('Uso: despacho-mcp --http <puerto entre 1024 y 65535>');
  }
  return { modo: 'http', puerto };
}

const huella = (s) => createHash('sha256').update(String(s)).digest();

export function tokenValido(cabecera, token) {
  const m = /^Bearer\s+(\S+)$/i.exec(cabecera || '');
  return Boolean(m) && timingSafeEqual(huella(m[1]), huella(token));
}

function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    const partes = [];
    let largo = 0;
    req.on('data', (c) => {
      largo += c.length;
      if (largo > MAX_CUERPO) {
        rechazar(Object.assign(new Error('cuerpo'), { estado: 413 }));
        req.destroy();
      } else partes.push(c);
    });
    req.on('end', () => {
      try {
        resolver(largo ? JSON.parse(Buffer.concat(partes).toString('utf8')) : undefined);
      } catch {
        rechazar(Object.assign(new Error('json'), { estado: 400 }));
      }
    });
    req.on('error', rechazar);
  });
}

function responder(res, estado, texto) {
  res.writeHead(estado, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: texto }, id: null }));
}

export function crearServidorHttp(puerto, token, consultar) {
  const hostsPermitidos = new Set([`127.0.0.1:${puerto}`, `localhost:${puerto}`]);
  return createServer(async (req, res) => {
    try {
      if (!hostsPermitidos.has(req.headers.host || '')) return responder(res, 403, 'Host no permitido');
      if (req.headers.origin) return responder(res, 403, 'Origen no permitido');
      if (!tokenValido(req.headers.authorization, token)) return responder(res, 401, 'No autorizado');
      if (new URL(req.url, 'http://127.0.0.1').pathname !== '/mcp') return responder(res, 404, 'No encontrado');
      if (req.method !== 'POST') return responder(res, 405, 'Usa POST');
      const cuerpo = await leerCuerpo(req);
      // Modo sin sesión: un servidor y un transporte por petición, el pool es compartido.
      const servidor = crearServidorMcp(consultar, { escribir: consultar.escribir });
      const transporte = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => {
        transporte.close().catch(() => {});
        servidor.close().catch(() => {});
      });
      await servidor.connect(transporte);
      await transporte.handleRequest(req, res, cuerpo);
    } catch (err) {
      if (!res.headersSent) responder(res, err?.estado || 500, 'Petición no válida');
    }
  });
}

async function main() {
  const { modo, puerto } = leerArgumentos(process.argv.slice(2));
  const consultar = crearConsultor();
  const salir = async () => {
    await consultar.cerrar();
    process.exit(0);
  };
  process.on('SIGINT', salir);
  process.on('SIGTERM', salir);

  if (modo === 'stdio') {
    const servidor = crearServidorMcp(consultar, { escribir: consultar.escribir });
    const transporte = new StdioServerTransport();
    transporte.onclose = salir;
    process.stdin.on('end', salir);
    await servidor.connect(transporte);
    process.stderr.write(`[despacho-mcp] listo por stdio${consultar.escribir ? ' (con escritura)' : ''}\n`);
    return;
  }

  const token = process.env.DESPACHO_MCP_TOKEN || '';
  if (token.length < 32) {
    process.stderr.write('[despacho-mcp] El modo HTTP exige DESPACHO_MCP_TOKEN con al menos 32 caracteres.\n');
    process.exit(2);
  }
  const http = crearServidorHttp(puerto, token, consultar);
  http.listen(puerto, '127.0.0.1', () => {
    process.stderr.write(`[despacho-mcp] listo en http://127.0.0.1:${puerto}/mcp\n`);
  });
}

function esPrincipal() {
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (esPrincipal()) {
  main().catch((err) => {
    process.stderr.write(`[despacho-mcp] no pudo arrancar: ${err instanceof Error && /^Uso:/.test(err.message) ? err.message : 'error interno'}\n`);
    process.exit(1);
  });
}
