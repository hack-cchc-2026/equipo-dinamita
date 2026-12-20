#!/usr/bin/env node
// Lanza la pantalla de bodega de Clau en modo servidor contra la base:
//   npm run pantalla            → http://127.0.0.1:4180/ensayo.html?modo=servidor
//   npm run pantalla -- 4190    → otro puerto
// La conexión se lee de DESPACHO_DB_ENV (por defecto ~/.config/nexo-handoff/credenciales.env).
// Caso: DESPACHO_PANTALLA_CASO=OC-1795/CANT-P4 (valor por defecto).
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cargarConexion } from './config.js';
import { crearPool, leerSoloLectura, transaccionMotor } from './db.js';
import { crearPuente } from './api.js';
import { CASO_POR_DEFECTO } from './bodega.js';

export function leerCaso(texto) {
  if (!texto) return CASO_POR_DEFECTO;
  const m = /^(OC-\d{3,6})\/(CANT-[A-Z0-9]{1,10})$/.exec(texto);
  if (!m) throw new Error('Uso: DESPACHO_PANTALLA_CASO=OC-1795/CANT-P4');
  return { oc: m[1], id: m[2] };
}

function main() {
  const puerto = Number.parseInt(process.argv[2] || '4180', 10);
  if (!Number.isInteger(puerto) || puerto < 1024 || puerto > 65535) throw new Error('Uso: npm run pantalla -- <puerto entre 1024 y 65535>');
  const caso = leerCaso(process.env.DESPACHO_PANTALLA_CASO);
  let pool = null;
  const obtener = () => (pool ??= crearPool(cargarConexion()));
  const servidor = crearPuente({
    caso,
    leer: (trabajo) => leerSoloLectura(obtener(), trabajo),
    escribir: (config, trabajo) => transaccionMotor(obtener(), config, trabajo),
  });
  const salir = async () => {
    servidor.close();
    if (pool) await pool.end().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', salir);
  process.on('SIGTERM', salir);
  servidor.listen(puerto, '127.0.0.1', () => {
    process.stderr.write(`[despacho-pantalla] ${caso.oc}/${caso.id} · http://127.0.0.1:${puerto}/ensayo.html?modo=servidor\n`);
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
  try {
    main();
  } catch (err) {
    process.stderr.write(`[despacho-pantalla] no pudo arrancar: ${/^Uso:/.test(err?.message) ? err.message : 'error interno'}\n`);
    process.exit(1);
  }
}
