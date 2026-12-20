import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const dir = new URL('./', import.meta.url)
const leer = fichero => readFile(new URL(fichero, dir), 'utf8')
const datos = await Promise.all(['caso.json', 'simulacion.json'].map(async f => JSON.parse(await leer(f))))
const compilar = define => build({
  entryPoints: [fileURLToPath(new URL('app.mjs', dir))], write: false, bundle: true, define
}).then(r => r.outputFiles[0].text)
const portatil = await compilar({ 'globalThis.ENSAYO_PORTATIL': JSON.stringify(datos) })
const css = await leer('estilos.css')
const plantilla = await leer('ensayo.html')
const html = plantilla
  .replace('<link rel="stylesheet" href="./estilos.css">', () => '<style>' + css + '</style>')
  .replace(/<script type="module">[\s\S]*?<\/script>/, () => '<script>' +
    portatil.replaceAll('</script', '<\\/script') + '</script>')
await mkdir(new URL('output/', dir), { recursive: true })
await writeFile(new URL('output/Ensayo.html', dir), html)
// El acceso anterior a la presentación exige siempre el servidor conectado.
await writeFile(new URL('output/Despacho.html', dir),
  '<!doctype html><html lang="es"><meta charset="utf-8"><title>Despacho en vivo</title>' +
  '<p><a href="http://127.0.0.1:4173/">Abrir Despacho en vivo</a> en el equipo conectado a Supabase.</p></html>')
console.log('Simulación autónoma en demo/bodega/output/Ensayo.html')

// El puente de Carlos solo sirve un conjunto fijo de nombres. Unir los módulos de
// la interfaz sin incluir los JSON locales. El puente proporciona su propio caso.
const puente = new URL('output/puente/', dir)
await mkdir(puente, { recursive: true })
await writeFile(new URL('ensayo.html', puente), plantilla)
await writeFile(new URL('estilos.css', puente), css)
await writeFile(new URL('app.mjs', puente), await compilar({}))
console.log('Interfaz para el puente en demo/bodega/output/puente/')
