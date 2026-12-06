// Проверка сборки: игра должна открываться и с диска (PLAY.html, file://).
// Для этого: один JS-файл, без import()/import.meta/import/export, без файлов кроме JS и CSS
// (картинки и звуки из /assets встраиваются в JS). Запуск: npm run check:dist (после npm run build).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist/assets';
const files = readdirSync(dir);
const js = files.filter((f) => f.endsWith('.js'));
const other = files.filter((f) => !f.endsWith('.js') && !f.endsWith('.css'));
const problems = [];
if (js.length !== 1) problems.push(`нужен ровно один JS-файл, а их ${js.length}: ${js.join(', ')}`);
if (other.length) problems.push(`в dist/assets лишние файлы (ассеты должны встраиваться в JS): ${other.join(', ')}`);
for (const f of js) {
  const code = readFileSync(join(dir, f), 'utf8');
  if (/\bimport\.meta\b/.test(code)) problems.push(`${f}: остался import.meta`);
  if (/(^|[^.\w$])import\s*\(/.test(code)) problems.push(`${f}: есть динамический import()`);
  if (/^\s*(import|export)\s/m.test(code)) problems.push(`${f}: есть import/export верхнего уровня`);
}
const html = readFileSync('dist/index.html', 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (!m[1].startsWith('./assets/')) problems.push(`index.html ссылается на ${m[1]}`);
}
if (problems.length) {
  console.error('dist не годится для PLAY.html:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(`dist ок: ${js[0]}, ${files.length} файл(ов) в dist/assets`);
