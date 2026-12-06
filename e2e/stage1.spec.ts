import { expect, test, type Page } from '@playwright/test';

interface PlayerState {
  id: string;
  x: number;
  y: number;
  facing: string;
  rolling: boolean;
  invulnerable: boolean;
  anim: string;
}
interface State {
  debugOverlay: boolean;
  toast: string;
  players: PlayerState[];
  skeletons: unknown[];
}

const state = (page: Page) => page.evaluate(() => window.__pixelGame!.state() as State);
const player = async (page: Page, id: string) => (await state(page)).players.find((p) => p.id === id);

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.waitForFunction(() => window.__pixelGame?.state()?.players?.length === 1);
  expect(errors).toEqual([]);
});

test('игрок 1 ходит по диагонали WASD', async ({ page }) => {
  const start = (await player(page, 'p1'))!;
  await page.keyboard.down('KeyD');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyW');
  const end = (await player(page, 'p1'))!;
  expect(end.x).toBeGreaterThan(start.x + 10);
  expect(end.y).toBeLessThan(start.y - 10);
});

test('кувырок: неуязвимость, затем перезарядка', async ({ page }) => {
  await page.keyboard.down('KeyA');
  await page.keyboard.press('Space');
  await page.waitForTimeout(60);
  let p = (await player(page, 'p1'))!;
  expect(p.rolling).toBe(true);
  expect(p.invulnerable).toBe(true);
  expect(p.anim).toBe('warrior-p1:roll:left');
  await page.waitForTimeout(400);
  p = (await player(page, 'p1'))!;
  expect(p.rolling).toBe(false);
  expect(p.invulnerable).toBe(false);
  await page.keyboard.press('Space'); // ещё перезарядка
  await page.waitForTimeout(30);
  expect((await player(page, 'p1'))!.rolling).toBe(false);
  await page.keyboard.up('KeyA');
});

test('Enter включает и выключает второго игрока, он ходит стрелками и кувыркается на Slash', async ({ page }) => {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  const start = (await player(page, 'p2'))!;
  expect(start).toBeTruthy();
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(300);
  await page.keyboard.press('Slash');
  await page.waitForTimeout(50);
  const mid = (await player(page, 'p2'))!;
  expect(mid.rolling).toBe(true);
  await page.keyboard.up('ArrowDown');
  expect(mid.y).toBeGreaterThan(start.y + 10);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  expect(await player(page, 'p2')).toBeUndefined();
});

test('отладка: 2 — оверлей, 1 — скелет, 3 — перезапуск', async ({ page }) => {
  await page.keyboard.press('Digit2');
  await page.waitForTimeout(50);
  expect((await state(page)).debugOverlay).toBe(true);
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(50);
  expect((await state(page)).skeletons.length).toBe(1);
  await page.keyboard.press('Enter');
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(200);
  await page.keyboard.up('KeyD');
  await page.keyboard.press('Digit3');
  await page.waitForTimeout(200);
  const s = await state(page);
  expect(s.debugOverlay).toBe(false);
  expect(s.players.map((p) => p.id)).toEqual(['p1']);
  expect(s.players[0].x).toBe(200);
  expect(s.skeletons).toEqual([]);
});

test('без контекстного меню и прокрутки страницы', async ({ page }) => {
  const prevented = await page.evaluate(() => {
    const ctx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 200 });
    const space = new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true });
    document.querySelector('canvas')!.dispatchEvent(ctx);
    document.querySelector('canvas')!.dispatchEvent(wheel);
    window.dispatchEvent(space);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
    return [ctx.defaultPrevented, wheel.defaultPrevented, space.defaultPrevented];
  });
  expect(prevented).toEqual([true, true, true]);
  expect(await page.evaluate(() => [window.scrollY, document.documentElement.scrollHeight <= window.innerHeight])).toEqual([0, true]);
});

test('русская раскладка: работает код клавиши, а не символ', async ({ page }) => {
  const start = (await player(page, 'p1'))!;
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'в', bubbles: true })));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'в', bubbles: true })));
  expect((await player(page, 'p1'))!.x).toBeGreaterThan(start.x + 10);
});

test('целочисленное масштабирование без сглаживания', async ({ page }) => {
  const box = await page.locator('canvas').boundingBox();
  expect(box!.width).toBe(960);
  expect(box!.height).toBe(540);
});
