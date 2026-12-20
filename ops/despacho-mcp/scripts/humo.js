// Prueba de humo contra la base real: arranca el servidor por stdio, lista las
// herramientas, llama cada una una vez y verifica los hechos del estado base.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';

const servidor = fileURLToPath(new URL('../src/servidor.js', import.meta.url));
const env = { PATH: process.env.PATH, HOME: process.env.HOME };
if (process.env.DESPACHO_DB_ENV) env.DESPACHO_DB_ENV = process.env.DESPACHO_DB_ENV;

const llamadas = [
  ['reloj', {}],
  ['casos_pendientes', {}],
  ['faltante', { piso: 4, revision: 1 }],
  ['viabilidad', { caso: 'IDEN-1847' }],
  ['piezas', { oc: 'OC-1847' }],
  ['stock', { sku: 'YC-ST15' }],
  ['entregas', { oc: 'OC-1795' }],
  ['programa', { piso: 4 }],
  ['contactos', {}],
];

const transporte = new StdioClientTransport({ command: process.execPath, args: [servidor], env, stderr: 'inherit' });
const cliente = new Client({ name: 'humo', version: '0' });
await cliente.connect(transporte);
const { tools } = await cliente.listTools();
console.log(`Herramientas (${tools.length}): ${tools.map((t) => t.name).join(', ')}\n`);

const resultados = {};
const tabla = [];
for (const [nombre, args] of llamadas) {
  const t0 = performance.now();
  const r = await cliente.callTool({ name: nombre, arguments: args });
  const ms = Math.round(performance.now() - t0);
  const datos = r.isError ? null : JSON.parse(r.content[0].text);
  resultados[nombre] = datos;
  const lista = datos && Object.values(datos).find(Array.isArray);
  tabla.push({ nombre, ms, filas: datos ? (lista ? lista.length : 1) : 'ERROR', resumen: datos ? datos.resumen : r.content[0].text });
}
// Segunda vuelta para ver la latencia con la conexión ya abierta.
for (const fila of tabla) {
  const args = llamadas.find(([n]) => n === fila.nombre)[1];
  const t0 = performance.now();
  await cliente.callTool({ name: fila.nombre, arguments: args });
  fila.ms2 = Math.round(performance.now() - t0);
}
await cliente.close();

console.log('herramienta        | ms 1ª | ms 2ª | filas | resumen');
console.log('-------------------|-------|-------|-------|--------');
for (const f of tabla) {
  console.log(`${f.nombre.padEnd(18)} | ${String(f.ms).padStart(5)} | ${String(f.ms2).padStart(5)} | ${String(f.filas).padStart(5)} | ${f.resumen}`);
}

// Hechos esperados en el estado base aplicado.
const fallas = [];
const esperar = (cond, texto) => (cond ? null : fallas.push(texto));
const p = resultados.piezas?.frentes?.find((x) => x.oc === 'OC-1847' && x.frente === 'A');
esperar(p && p.en_carga === 10 && p.acordadas === 20, 'OC-1847: 10 de 20 en carga');
esperar(p && p.faltan.join() === 'A10 Rev. B', 'OC-1847: falta A10 Rev. B');
esperar(p && p.sobran.join() === 'B1 Rev. B', 'OC-1847: sobra B1 Rev. B');
const s = resultados.stock?.materiales?.[0];
esperar(s && s.fisico === 280 && s.reservado === 262 && s.libre === 18 && s.comprometido === 1048, 'YC-ST15: 280/262/18/1048');
const f = resultados.faltante?.actividades ?? [];
esperar(f.length > 0 && f.every((a) => a.materiales.every((m) => m.faltante === 0)), 'Piso 4 rev 1 sin faltante');
console.log(fallas.length ? `\nFALLAN: ${fallas.join('; ')}` : '\nHechos esperados: OK (OC-1847 10/20, falta A10 Rev. B, sobra B1 Rev. B; YC-ST15 280/262/18/1.048; piso 4 rev 1 sin faltante)');
process.exit(fallas.length ? 1 : 0);
