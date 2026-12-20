import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const dir = new URL('./', import.meta.url)
const leer = fichero => readFile(new URL(fichero, dir), 'utf8')
const datos = await Promise.all(['caso.json', 'simulacion.json'].map(async f => JSON.parse(await leer(f))))
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('app.mjs', dir))], write: false, bundle: true,
  define: { 'globalThis.ENSAYO_PORTATIL': JSON.stringify(datos) }
})
const css = await leer('estilos.css')
const html = (await leer('ensayo.html'))
  .replace('<link rel="stylesheet" href="./estilos.css">', () => '<style>' + css + '</style>')
  .replace(/<script type="module">[\s\S]*?<\/script>/, () => '<script>' +
    outputFiles[0].text.replaceAll('</script', '<\\/script') + '</script>')
await mkdir(new URL('output/', dir), { recursive: true })
await writeFile(new URL('output/Despacho.html', dir), html)
console.log('Copia autónoma en demo/bodega/output/Despacho.html')
