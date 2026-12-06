import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makePlayHtml } from '../scripts/make-play-html.mjs';

// Пользователь играет из zip: PLAY.html (JS и CSS внутри) открывается двойным щелчком с диска.
test('PLAY.html из сборки работает с диска (file://) без сетевых запросов', async ({ page }) => {
  const file = resolve('test-results/play/PLAY.html');
  mkdirSync(resolve('test-results/play'), { recursive: true });
  writeFileSync(file, makePlayHtml('dist'));
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => window.__pixelGame?.state()?.players?.length === 1);
  await page.keyboard.press('Digit1');
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(200);
  const s = await page.evaluate(() => window.__pixelGame!.state()!);
  expect(s.skeletons.length).toBe(1);
  expect(s.sound.unlocked).toBe(true);
  expect(errors).toEqual([]);
  expect(requests.filter((u) => !u.startsWith('data:') && !u.startsWith('blob:') && u !== pathToFileURL(file).href)).toEqual([]);
});
