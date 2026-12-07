import { expect, test, type Page } from '@playwright/test';

interface P {
  id: string;
  x: number;
  y: number;
  hp: number;
  alive: boolean;
  attacking: boolean;
  attackAngle: number;
}
interface S {
  x: number;
  y: number;
  hp: number;
  phase: string;
  flashing: boolean;
  alive: boolean;
}
interface State {
  players: P[];
  skeletons: S[];
  toast: string;
  nextSkeletonMs: number;
  sound: { unlocked: boolean; enabled: boolean; played: Record<string, number> };
}

const state = (page: Page) => page.evaluate(() => window.__pixelGame!.state() as unknown as State);
const p = async (page: Page, id = 'p1') => (await state(page)).players.find((x) => x.id === id)!;
const spawn = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => window.__pixelGame!.spawnSkeleton(x, y), [x, y]);

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.waitForFunction(() => window.__pixelGame?.state()?.players?.length === 1);
});
test.afterEach(() => expect(errors).toEqual([]));

test('звук: до первого нажатия молчит без ошибок, после — включается и играет взмах', async ({ page }) => {
  let s = await state(page);
  expect(s.sound.unlocked).toBe(false);
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(100);
  s = await state(page);
  expect(s.sound.unlocked).toBe(true);
  expect(s.sound.played.swing).toBe(1);
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(50);
  s = await state(page);
  expect(s.sound.enabled).toBe(false);
  expect(s.toast).toContain('Звук выключен');
});

test('1 — вызвать скелета, не больше пяти сразу', async ({ page }) => {
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(40);
  }
  const s = await state(page);
  expect(s.skeletons.length).toBe(5);
  expect(s.toast).toContain('максимум');
});

test('игрок 1 бьёт G по направлению движения: 20 урона, белая вспышка, отброс; три удара — скелет рассыпается', async ({ page }) => {
  const me = await p(page);
  await spawn(page, me.x + 22, me.y + 6); // чуть ниже направления — автоприцел доворачивает
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(30);
  await page.keyboard.up('KeyD');
  await page.waitForTimeout(450); // скелет поднялся из пола
  const before = (await state(page)).skeletons[0];
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(120);
  let s = await state(page);
  expect(s.skeletons[0].hp).toBe(40);
  expect(s.skeletons[0].flashing).toBe(true);
  expect(s.players[0].attacking).toBe(true);
  expect(s.players[0].attackAngle).toBeGreaterThan(0.05); // автоприцел повернул удар к скелету
  await page.waitForTimeout(100);
  s = await state(page);
  expect(s.skeletons[0].x).toBeGreaterThan(before.x + 2); // отброс
  // Добиваем: подходим к скелету (после отброса он дальше) и бьём, пока не рассыпется.
  for (let i = 0; i < 6 && (await state(page)).skeletons[0]?.alive; i++) {
    await page.waitForTimeout(250);
    const [sk, pl] = [(await state(page)).skeletons[0], await p(page)];
    if (!sk?.alive) break;
    const keys = [sk.x > pl.x + 4 ? 'KeyD' : sk.x < pl.x - 4 ? 'KeyA' : '', sk.y > pl.y + 4 ? 'KeyS' : sk.y < pl.y - 4 ? 'KeyW' : ''].filter(Boolean);
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(120);
    for (const k of keys) await page.keyboard.up(k);
    await page.keyboard.press('KeyG');
  }
  await page.waitForTimeout(600);
  s = await state(page);
  expect(s.skeletons.length).toBe(0);
  expect(s.sound.played.hit).toBe(2); // третий, добивающий удар звучит звуком смерти
  expect(s.sound.played.killThud).toBe(1);
});

test('игрок 2 бьёт ЛКМ в сторону курсора', async ({ page }) => {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  const me = await p(page, 'p2');
  await spawn(page, me.x - 22, me.y);
  await page.waitForTimeout(450);
  const box = (await page.locator('canvas').boundingBox())!;
  const k = box.width / 480;
  // курсор слева от игрока 2
  await page.mouse.move(box.x + (me.x - 60) * k, box.y + (me.y - 10) * k);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(120);
  const s = await state(page);
  const p2 = s.players.find((x) => x.id === 'p2')!;
  expect(Math.abs(Math.abs(p2.attackAngle) - Math.PI)).toBeLessThan(0.3);
  expect(s.skeletons[0].hp).toBe(40);
});

test('скелет подходит, замахивается 0,7 с и бьёт на 20; деш во время замаха спасает', async ({ page }) => {
  const me = await p(page);
  await spawn(page, me.x + 18, me.y);
  await page.waitForFunction(() => window.__pixelGame!.state()!.skeletons[0]?.phase === 'windup');
  await page.waitForTimeout(400);
  expect((await p(page)).hp).toBe(100); // замах ещё идёт
  await page.waitForFunction(() => window.__pixelGame!.state()!.skeletons[0]?.phase === 'recover');
  expect((await p(page)).hp).toBe(80);
  // следующий замах — уходим дешем
  await page.waitForFunction(() => window.__pixelGame!.state()!.skeletons[0]?.phase === 'windup', null, { timeout: 4000 });
  await page.waitForTimeout(500);
  await page.keyboard.down('KeyA');
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyA');
  expect((await p(page)).hp).toBe(80);
});

test('смерть и возрождение через 5 с с полным здоровьем', async ({ page }) => {
  test.setTimeout(20_000);
  await page.evaluate(() => window.__pixelGame!.setHp('p1', 20));
  const me = await p(page);
  await spawn(page, me.x + 18, me.y);
  await page.waitForFunction(() => window.__pixelGame!.state()!.players[0].alive === false, null, { timeout: 5000 });
  const t0 = Date.now();
  await page.keyboard.press('Digit2'); // оверлей не мешает
  await page.waitForTimeout(4000);
  expect((await p(page)).alive).toBe(false);
  await page.waitForFunction(() => window.__pixelGame!.state()!.players[0].alive === true, null, { timeout: 3000 });
  expect(Date.now() - t0).toBeGreaterThan(4300);
  const back = await p(page);
  expect(back.hp).toBe(100);
  expect([back.x, back.y]).toEqual([200, 160]);
  const s = await state(page);
  expect(s.sound.played.playerDeath).toBe(1);
  expect(s.sound.played.respawn).toBe(1);
});

test('скелеты появляются сами: первый через 5 с, следующий через 20 с', async ({ page }) => {
  await page.waitForFunction(() => window.__pixelGame!.state()!.skeletons.length === 1, null, { timeout: 7000 });
  const s = await state(page);
  expect(s.nextSkeletonMs).toBeGreaterThan(18_000);
});
