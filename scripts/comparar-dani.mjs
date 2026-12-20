import { readFileSync } from 'node:fs';

const [version, campo] = process.argv.slice(2);
if (!/^v\d{3,}$/.test(version) || !['system-prompt', 'first-message'].includes(campo)) {
  console.error('Uso: pbpaste | node scripts/comparar-dani.mjs v002 system-prompt|first-message');
  process.exit(2);
}

const archivo = new URL(`../agents/dani/${version}/${campo}.txt`, import.meta.url);
const lineas = texto => texto.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
const repo = lineas(readFileSync(archivo, 'utf8'));
const editor = lineas(readFileSync(0, 'utf8'));
for (let i = 0; i < Math.max(repo.length, editor.length); i++) {
  if (repo[i] !== editor[i]) {
    console.error(`${version}/${campo} difiere en la línea ${i + 1}.`);
    process.exit(1);
  }
}
console.log(`${version}/${campo} coincide.`);
