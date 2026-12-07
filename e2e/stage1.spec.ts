import { expect, test, type Page } from '@playwright/test';

interface PlayerState {
  id: string;
  x: number;
  y: number;
  facing: string;
  dashing: boolean;
  lastDash: { fromX: number; fromY: number; toX: number; toY: number; startedAt: number; endedAt: number } | null;
  invulnerable: boolean;
  anim: string;
}
interface State {
  debugOverlay: boolean;
  toast: string;
  players: PlayerState[];
  skeletons: unknown[];
}

const state = (page: Page) => page.evaluate(() => window.__pixelGame!.state() as unknown as State);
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

test('деш: короткий (~32 px) и быстрый (~0,12 с), неуязвим во время деша, затем перезарядка', async ({ page }) => {
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(100);
  // Нажимаем Space и в следующих кадрах смотрим состояние (без задержек Playwright).
  const during = await page.evaluate(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));
    const frames: Array<{ dashing: boolean; invulnerable: boolean; anim: string }> = [];
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const p = window.__pixelGame!.state()!.players[0];
      frames.push({ dashing: p.dashing, invulnerable: p.invulnerable, anim: p.anim });
    }
    return frames;
  });
  const dashing = during.filter((f) => f.dashing);
  expect(dashing.length).toBeGreaterThan(0);
  expect(dashing.every((f) => f.invulnerable)).toBe(true);
  expect(dashing[0].anim).toBe('warrior-p1:dash:left');
  await page.waitForTimeout(250);
  const p = (await player(page, 'p1'))!;
  expect(p.dashing).toBe(false);
  expect(p.invulnerable).toBe(false);
  const d = p.lastDash!;
  const dist = Math.hypot(d.toX - d.fromX, d.toY - d.fromY);
  expect(dist).toBeGreaterThan(24);
  expect(dist).toBeLessThan(42);
  expect(d.endedAt - d.startedAt).toBeGreaterThanOrEqual(110);
  expect(d.endedAt - d.startedAt).toBeLessThan(160);
  await page.keyboard.press('Space'); // ещё перезарядка (0,6 с с конца деша)
  await page.waitForTimeout(30);
  expect((await player(page, 'p1'))!.lastDash!.startedAt).toBe(d.startedAt);
  await page.keyboard.up('KeyA');
});

test('Enter включает и выключает второго игрока, он ходит стрелками и делает деш на Slash', async ({ page }) => {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(50);
  const start = (await player(page, 'p2'))!;
  expect(start).toBeTruthy();
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(300);
  await page.keyboard.press('Slash');
  await page.waitForTimeout(200);
  const mid = (await player(page, 'p2'))!;
  expect(mid.lastDash).not.toBeNull();
  expect(mid.lastDash!.toY - mid.lastDash!.fromY).toBeGreaterThan(20);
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
