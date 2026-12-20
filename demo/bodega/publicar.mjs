// Arma en output/vercel/ lo que se publica: el panel, su hoja de estilos y una función
// de solo lectura. No copia el ensayo, el .env ni ninguna credencial.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'

const dir = new URL('./', import.meta.url)
const salida = new URL('output/vercel/', dir)
const certificado = process.env.PGSSLROOTCERT
if (!certificado) throw new Error('Falta PGSSLROOTCERT con la ruta del certificado raíz.')

await rm(salida, { recursive: true, force: true })
await mkdir(new URL('api/', salida), { recursive: true })
await cp(new URL('directo.html', dir), new URL('index.html', salida))
for (const nombre of ['directo.css', 'panel.mjs']) await cp(new URL(nombre, dir), new URL(nombre, salida))
await cp(new URL('lectura.mjs', dir), new URL('api/_lectura.js', salida))
await cp(new URL('vercel/panel.js', dir), new URL('api/panel.js', salida))
await cp(new URL('vercel/vercel.json', dir), new URL('vercel.json', salida))
// El certificado raíz es público. La consulta viaja dentro de la función, no al navegador.
const [ca, sql] = await Promise.all([readFile(certificado, 'utf8'), readFile(new URL('panel.sql', dir), 'utf8')])
await writeFile(new URL('api/_datos.js', salida),
  'export const ca = ' + JSON.stringify(ca) + '\nexport const sql = ' + JSON.stringify(sql) + '\n')
const { dependencies } = JSON.parse(await readFile(new URL('package.json', dir), 'utf8'))
await writeFile(new URL('package.json', salida), JSON.stringify({
  name: 'despacho-panel', private: true, type: 'module', engines: { node: '22.x' }, dependencies: { pg: dependencies.pg }
}, null, 2) + '\n')
console.log('Listo para publicar en demo/bodega/output/vercel/')
