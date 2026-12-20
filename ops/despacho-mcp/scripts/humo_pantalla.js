// Prueba de humo de la pantalla de bodega contra la base indicada por
// DESPACHO_DB_ENV (por defecto la compartida). Solo lee: hace GET /api/caso y
// valida la respuesta con el adaptador y los validadores de Clau. Si la base NO
// tiene el motor, envía además una aprobación para comprobar el 503; con el
// motor aplicado no envía nada, para no escribir.
import { once } from 'node:events';
import { cargarConexion } from '../src/config.js';
import { crearPool, leerSoloLectura, transaccionMotor } from '../src/db.js';
import { crearPuente } from '../src/api.js';
import { CASO_POR_DEFECTO } from '../src/bodega.js';
import { validarCaso, validarContexto } from '../../../demo/bodega/modelo.mjs';
import { evento, servidor } from '../../../demo/bodega/adaptador.mjs';

const pool = crearPool({ ...cargarConexion(), max: 1 }); // una conexión a la vez
const s = crearPuente({
  caso: CASO_POR_DEFECTO,
  leer: (trabajo) => leerSoloLectura(pool, trabajo),
  escribir: () => { throw new Error('La prueba de humo no escribe.'); },
});
void transaccionMotor; // el camino de escritura no se usa aquí
s.listen(0, '127.0.0.1');
await once(s, 'listening');
const url = `http://127.0.0.1:${s.address().port}`;
let codigo = 0;
try {
  const c = await servidor(url + '/api', 'OC-1795/CANT-P4').leer();
  validarCaso(c);
  validarContexto(c.contexto);
  console.log(`GET /api/caso → ${c.caso}, revisión ${c.revision}, fase ${c.fase}, motor aplicado: ${c.contexto.motor.aplicado}`);
  console.log(`  inicio ${c.inicio}; necesarias ${c.necesarias}; cobertura ${JSON.stringify(c.cobertura)}; aceptadas ${c.aceptadas}; ` +
    `reservadas otro frente ${c.reservadas_otro_frente} (${c.contexto.otro_frente}); oferta ${JSON.stringify(c.oferta)}`);
  console.log(`  siguiente: ${c.siguiente}`);
  console.log(`  historial: ${c.historial.map((e) => e.titulo).join(' · ')}`);
  if (c.contexto.motor.aplicado === false) {
    const r = await fetch(url + '/api/eventos', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(evento(c, 'aprobacion', c.oferta)) });
    console.log(`POST /api/eventos → HTTP ${r.status} ${await r.text()}`);
    if (r.status !== 503) codigo = 1;
  } else {
    console.log('El motor está aplicado: no se envía ningún evento para no escribir.');
  }
} catch (err) {
  console.error('Falló la prueba de humo:', err.message);
  codigo = 1;
} finally {
  s.close();
  await pool.end();
}
process.exit(codigo);
