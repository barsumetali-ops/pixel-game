// Собирает из dist один файл PLAY.html (JS и CSS внутри), который открывается двойным щелчком с диска.
// Запуск: node scripts/make-play-html.mjs [выходной файл], по умолчанию dist-play/PLAY.html.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function makePlayHtml(distDir = 'dist') {
  let html = readFileSync(join(distDir, 'index.html'), 'utf8');
  const assets = readdirSync(join(distDir, 'assets'));
  const js = assets.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(distDir, 'assets', f), 'utf8'));
  if (js.length !== 1) throw new Error(`нужен один JS-файл, найдено ${js.length}`);
  const css = assets.filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(distDir, 'assets', f), 'utf8')).join('');
  const code = js[0].replace(/<\/script/gi, '<\\/script');
  html = html.replace(/\s*<script[^>]*src="\.\/assets\/[^"]+"[^>]*><\/script>/g, '');
  html = html.replace(/\s*<link[^>]*href="\.\/assets\/[^"]+\.css"[^>]*>/g, '');
  html = html.replace('</head>', `<style>${css}</style>\n  </head>`);
  // Обычный (не module) скрипт в конце body, в строгом режиме — как ведёт себя module.
  html = html.replace('</body>', () => `<script>(function(){"use strict";\n${code}\n})();</script>\n  </body>`);
  return html;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] ?? 'dist-play/PLAY.html';
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, makePlayHtml());
  console.log(out);
}
