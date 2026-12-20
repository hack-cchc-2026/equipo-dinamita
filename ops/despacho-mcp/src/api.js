// Puente HTTP para la pantalla de bodega de Clau (demo/bodega/ensayo.html en
// «modo servidor»). Sirve sus archivos públicos sin modificarlos y, en el mismo
// origen, GET /api/caso y POST /api/eventos según demo/bodega/INTEGRACION.md.
// Solo 127.0.0.1, sin cookies, sin CORS, cuerpo de 8 KB como máximo, entradas
// estrictas y errores con mensaje fijo.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  CONFLICTOS_MOTOR, LLAMADAS, PREFIJO_CLAVE, Rechazo, SQL_CLAVE_ACEPTADA, SQL_ESTADO_BASE, SQL_ESTADO_MOTOR,
  SQL_MOTOR_PRESENTE, BODEGA, CANAL, armarEstado, decidir, esquemaEvento, textoCaso,
} from './bodega.js';
import { mensajeSeguro, registro } from './errores.js';

export const RAIZ_BODEGA = fileURLToPath(new URL('../../../demo/bodega/', import.meta.url));
const MAX_CUERPO = 8 * 1024;

// Lista cerrada, igual que demo/bodega/abrir.mjs. caso.json y simulacion.json
// no se leen del disco: la pantalla siempre corre en modo servidor.
const ARCHIVOS = new Map([
  ['/ensayo.html', 'text/html'], ['/estilos.css', 'text/css'], ['/app.mjs', 'text/javascript'],
  ['/adaptador.mjs', 'text/javascript'], ['/modelo.mjs', 'text/javascript'],
]);
const CABECERAS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

function json(res, estado, cuerpo) {
  res.writeHead(estado, { ...CABECERAS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(cuerpo));
}
const fallo = (res, estado, codigo, mensaje, extra = {}) => json(res, estado, { ok: false, codigo, mensaje, ...extra });

function leerCuerpo(req) {
  return new Promise((resolver, rechazar) => {
    const partes = [];
    let largo = 0;
    req.on('data', (c) => {
      largo += c.length;
      if (largo <= MAX_CUERPO) partes.push(c);
      else if (largo > 128 * MAX_CUERPO) req.destroy(); // no seguir drenando un cuerpo enorme
    });
    req.on('end', () => {
      if (largo > MAX_CUERPO) return rechazar(new Rechazo(413, 'cuerpo_grande', 'El cuerpo supera 8 KB.'));
      try {
        resolver(JSON.parse(Buffer.concat(partes).toString('utf8')));
      } catch {
        rechazar(new Rechazo(400, 'json_invalido', 'El cuerpo no es JSON válido.'));
      }
    });
    req.on('error', () => rechazar(new Rechazo(400, 'cuerpo_invalido', 'No se pudo leer el cuerpo.')));
  });
}

// leer(trabajo): transacción de solo lectura; escribir(config, trabajo): transacción del motor.
export function crearPuente({ leer, escribir, caso, raiz = RAIZ_BODEGA, registrar = (t) => process.stderr.write(t) }) {
  const casoTexto = textoCaso(caso);

  async function motorPresente() {
    return leer(async (q) => Boolean((await q(SQL_MOTOR_PRESENTE))[0]?.motor));
  }

  async function estadoActual() {
    return leer(async (q) => {
      const motor = Boolean((await q(SQL_MOTOR_PRESENTE))[0]?.motor);
      const filas = await q(motor ? SQL_ESTADO_MOTOR : SQL_ESTADO_BASE, [caso.id, caso.oc]);
      return filas.length ? armarEstado(filas[0], { motor }) : null;
    });
  }

  async function registrarEvento(cuerpo) {
    const v = esquemaEvento.safeParse(cuerpo);
    if (!v.success) throw new Rechazo(400, 'evento_invalido', 'El evento no tiene la forma esperada (id, caso, revision, rol bodega, tipo, datos).');
    const ev = v.data;
    if (ev.caso !== casoTexto) throw new Rechazo(404, 'caso_desconocido', 'Este servicio solo atiende el caso ' + casoTexto + '.');
    // Primero una lectura: si el motor no está aplicado no se abre ninguna transacción de escritura.
    if (!(await motorPresente())) {
      throw new Rechazo(503, 'motor_no_aplicado',
        'El motor de desfases no está aplicado en esta base: la pantalla solo puede leer el caso.');
    }
    const clave = PREFIJO_CLAVE + ev.id;
    const resultado = await escribir({ llamadas: LLAMADAS, lecturas: [SQL_CLAVE_ACEPTADA, SQL_ESTADO_MOTOR] },
      async ({ leer: q, llamar }) => {
        // Un id ya aceptado se procesa una sola vez: se responde con el estado actual.
        if ((await q(SQL_CLAVE_ACEPTADA, [clave])).length) return { repetido: true };
        const filas = await q(SQL_ESTADO_MOTOR, [caso.id, caso.oc]);
        if (!filas.length) throw new Rechazo(404, 'caso_desconocido', 'El caso no existe en la base.');
        const d = decidir(armarEstado(filas[0], { motor: true }), ev);
        const r = await llamar(d.nombre, [caso.id, d.version, BODEGA, CANAL, d.texto, clave]);
        return { motor: r };
      });
    const r = resultado.motor;
    if (r && r.ok === false) {
      const estado = CONFLICTOS_MOTOR.has(r.codigo) ? 409 : 422;
      throw new Rechazo(estado, r.codigo, typeof r.mensaje === 'string' ? r.mensaje : 'El motor rechazó la decisión.');
    }
    if (!resultado.repetido && !(r && r.ok === true)) throw new Error('respuesta del motor sin ok');
    const estado = await estadoActual();
    if (!estado) throw new Rechazo(404, 'caso_desconocido', 'El caso no existe en la base.');
    return estado;
  }

  return createServer(async (req, res) => {
    const puerto = req.socket.localPort;
    const origen = `http://127.0.0.1:${puerto}`;
    let url;
    try {
      url = new URL(req.url, origen);
    } catch {
      return fallo(res, 400, 'ruta_invalida', 'Ruta inválida.');
    }
    try {
      // Contra DNS rebinding: solo el host local exacto.
      if (![`127.0.0.1:${puerto}`, `localhost:${puerto}`].includes(req.headers.host || '')) {
        return fallo(res, 403, 'host_no_permitido', 'Host no permitido.');
      }
      const ruta = url.pathname;
      // Solo la API exige mismo origen. Los archivos estáticos deben abrirse también
      // desde un enlace o desde otra pestaña, donde el navegador envía «cross-site».
      const sitio = req.headers['sec-fetch-site'];
      if (ruta.startsWith('/api/') && sitio && !['same-origin', 'none'].includes(sitio)) {
        return fallo(res, 403, 'origen_no_permitido', 'Solo mismo origen.');
      }

      if (ruta === '/api/eventos') {
        if (req.method !== 'POST') return fallo(res, 405, 'metodo', 'Usa POST.');
        const o = req.headers.origin;
        if (o && o !== origen && o !== `http://localhost:${puerto}`) return fallo(res, 403, 'origen_no_permitido', 'Solo mismo origen.');
        if (!/^application\/json(\s*;|$)/i.test(req.headers['content-type'] || '')) {
          return fallo(res, 415, 'tipo_contenido', 'Usa Content-Type: application/json.');
        }
        const estado = await registrarEvento(await leerCuerpo(req));
        registrar(`[despacho-pantalla] evento aceptado, revisión ${estado.revision}\n`);
        return json(res, 200, estado);
      }
      if (req.method !== 'GET') return fallo(res, 405, 'metodo', 'Solo GET.');
      if (ruta === '/api/caso') {
        if (url.searchParams.get('caso') !== casoTexto || [...url.searchParams.keys()].length !== 1) {
          return fallo(res, 404, 'caso_desconocido', 'Este servicio solo atiende el caso ' + casoTexto + '.');
        }
        const estado = await estadoActual();
        if (!estado) return fallo(res, 404, 'caso_desconocido', 'El caso no existe en la base.');
        return json(res, 200, estado);
      }
      if (ruta === '/caso.json') return json(res, 200, { simulado: true, caso: casoTexto });
      if (ruta === '/' || (ruta === '/ensayo.html' && url.searchParams.get('modo') !== 'servidor')) {
        res.writeHead(302, { ...CABECERAS, Location: '/ensayo.html?modo=servidor' });
        return res.end();
      }
      if (!ARCHIVOS.has(ruta)) return fallo(res, 404, 'no_encontrado', 'No encontrado.');
      let cuerpo;
      try {
        cuerpo = await readFile(raiz + ruta.slice(1));
      } catch {
        return fallo(res, 500, 'archivo', 'No se pudo abrir el archivo de la pantalla.');
      }
      res.writeHead(200, { ...CABECERAS, 'Content-Type': ARCHIVOS.get(ruta) + '; charset=utf-8' });
      return res.end(cuerpo);
    } catch (err) {
      if (err instanceof Rechazo) return fallo(res, err.estado, err.codigo, err.message, err.extra);
      registrar(registro('pantalla', err));
      const { clase } = mensajeSeguro(err);
      return fallo(res, clase === 'saturada' || clase === 'conexion' ? 503 : 500, 'error_base',
        mensajeSeguro(err).texto.split(' No hay cifras')[0]);
    }
  });
}
