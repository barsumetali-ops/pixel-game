import { expect, test, type Page } from '@playwright/test';

/* Круговая атака и «сочная» смерть врагов: хитстоп, вспышка, кровь, пятна, ошмётки, тряска, звук, серия, нагрузка. */

interface Fx {
  kills: number;
  bursts: number;
  killSounds: number;
  lastPitches: number[];
  lastBasePitch: number;
  comboStep: number;
  maxDropsAlive: number;
  dropsSpawned: number;
  wallStains: number;
  drops: number;
  stains: number;
  gibs: number;
  pending: number;
  frozen: boolean;
  limits: { bloodDrops: number; stains: number; gibs: number };
  impact: { hitStops: number; hitStopsMerged: number; shakes: number; shakesMerged: number; maxOffset: number };
}
interface State {
  players: Array<{ id: string; x: number; y: number; hp: number; attacking: boolean }>;
  skeletons: Array<{ x: number; y: number; hp: number; alive: boolean; flashing: boolean }>;
  sound: { played: Record<string, number> };
  fx: Fx;
  gameNow: number;
}

const state = (page: Page) => page.evaluate(() => window.__pixelGame!.state() as unknown as State);
const spawn = (page: Page, x: number, y: number, ignoreLimit = false) =>
  page.evaluate(([x, y, f]) => window.__pixelGame!.spawnSkeleton(x as number, y as number, f as boolean), [x, y, ignoreLimit]);

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await page.waitForFunction(() => window.__pixelGame?.state()?.players?.length === 1);
});
test.afterEach(() => expect(errors).toEqual([]));

/** Нажать G и в каждом кадре записывать реальное и игровое время (поймать хитстоп). */
async function strikeAndRecord(page: Page, ms: number) {
  return page.evaluate(async (ms) => {
    const rows: Array<{ real: number; game: number; frozen: boolean; white: boolean; skeletons: number; camX: number; camY: number }> = [];
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', key: 'g', bubbles: true }));
    const t0 = performance.now();
    while (performance.now() - t0 < ms) {
      await new Promise((r) => requestAnimationFrame(r));
      const s = window.__pixelGame!.state()!;
      const cam = window.__pixelGame!.game.scene.getScene('room')!.cameras.main;
      rows.push({
        real: performance.now(),
        game: s.gameNow,
        frozen: s.fx.frozen,
        white: s.skeletons.some((k) => !k.alive && k.flashing),
        skeletons: s.skeletons.length,
        camX: cam.scrollX,
        camY: cam.scrollY,
      });
    }
    return rows;
  }, ms);
}

test('круговая атака бьёт и сзади: скелет за спиной получает 20', async ({ page }) => {
  await page.keyboard.down('KeyD'); // смотрим вправо
  await page.waitForTimeout(60);
  await page.keyboard.up('KeyD');
  const me = (await state(page)).players[0];
  await spawn(page, me.x - 20, me.y); // за спиной
  await page.waitForTimeout(450);
  await page.keyboard.press('KeyG');
  await page.waitForTimeout(150);
  expect((await state(page)).skeletons[0].hp).toBe(40);
});

test('убийство: хитстоп, белая вспышка, разлёт, кровь, пятна, ошмётки, тряска и три слоя звука', async ({ page }) => {
  const me = (await state(page)).players[0];
  await spawn(page, me.x + 20, me.y);
  await page.waitForTimeout(450);
  await page.evaluate(() => window.__pixelGame!.setSkeletonHp(20));
  const rows = await strikeAndRecord(page, 700);

  // Хитстоп: игровое время стоит, реальное идёт (60–100 мс).
  const frozen = rows.filter((r) => r.frozen);
  expect(frozen.length).toBeGreaterThan(0);
  const first = rows.findIndex((r) => r.frozen);
  const last = rows.length - 1 - [...rows].reverse().findIndex((r) => r.frozen);
  expect(rows[last].game).toBe(rows[first].game);
  const frozenReal = rows[last + 1].real - rows[first].real;
  expect(frozenReal).toBeGreaterThan(50);
  expect(frozenReal).toBeLessThan(160);
  // Враг белый во время хитстопа, потом исчезает (разлетается).
  expect(rows.slice(first, last + 1).every((r) => r.white)).toBe(true);
  const goneAt = rows.findIndex((r) => r.skeletons === 0);
  expect(goneAt).toBeGreaterThan(last);
  // Тряска после разлёта: смещения целые и не больше 5 px.
  const shakes = rows.slice(goneAt).filter((r) => r.camX !== 0 || r.camY !== 0);
  expect(shakes.length).toBeGreaterThan(0);
  for (const r of rows) {
    expect(Number.isInteger(r.camX) && Number.isInteger(r.camY)).toBe(true);
    expect(Math.max(Math.abs(r.camX), Math.abs(r.camY))).toBeLessThanOrEqual(5);
  }
  expect(rows[rows.length - 1].camX).toBe(0);

  const s = await state(page);
  expect(s.fx.kills).toBe(1);
  expect(s.fx.impact.hitStops).toBe(1);
  expect(s.fx.impact.shakes).toBe(1);
  expect(s.fx.dropsSpawned).toBeGreaterThanOrEqual(40);
  expect(s.fx.dropsSpawned).toBeLessThanOrEqual(60);
  expect(s.fx.stains).toBeGreaterThanOrEqual(30); // капли упали и стали пятнами
  expect(s.fx.gibs).toBeGreaterThanOrEqual(3);
  expect(s.fx.gibs).toBeLessThanOrEqual(6);
  for (const id of ['killThud', 'killSplat', 'killCrunch']) expect(s.sound.played[id], id).toBe(1);
  for (const p of s.fx.lastPitches) {
    expect(p).toBeGreaterThanOrEqual(0.9);
    expect(p).toBeLessThanOrEqual(1.1);
  }
});

test('серия: убийства подряд в пределах 2 с звучат всё выше', async ({ page }) => {
  const base: number[] = [];
  for (let i = 0; i < 3; i++) {
    const me = (await state(page)).players[0];
    await spawn(page, me.x + 20, me.y);
    await page.waitForTimeout(450);
    await page.evaluate(() => window.__pixelGame!.setSkeletonHp(20));
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(400);
    const s = await state(page);
    expect(s.fx.kills).toBe(i + 1);
    base.push(s.fx.lastBasePitch);
  }
  expect(base[1]).toBeGreaterThan(base[0]);
  expect(base[2]).toBeGreaterThan(base[1]);
});

test('пятна крови исчезают через 10–15 с', async ({ page }) => {
  test.setTimeout(30_000);
  const me = (await state(page)).players[0];
  await spawn(page, me.x + 20, me.y);
  await page.waitForTimeout(450);
  await page.evaluate(() => window.__pixelGame!.setSkeletonHp(20));
  await page.keyboard.press('KeyG');
  const t0 = Date.now();
  await page.waitForTimeout(9_500);
  expect((await state(page)).fx.stains).toBeGreaterThan(20);
  await page.waitForFunction(() => window.__pixelGame!.state()!.fx.stains === 0, null, { timeout: 8_500, polling: 250 });
  // 15 с игрового времени + запас на опрос (250 мс), хитстоп и медленный CI-раннер
  expect(Date.now() - t0).toBeLessThan(17_000);
});

test('нагрузка: 12 скелетов умирают одним ударом — один хитстоп, одна тряска, лимит капель, без провалов кадров', async ({ page }) => {
  const frameStats = (ms: number, strike: boolean) =>
    page.evaluate(
      async ([ms, strike]) => {
        if (strike) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', key: 'g', bubbles: true }));
        }
        const xs: number[] = [];
        let prev = performance.now();
        const t0 = prev;
        while (performance.now() - t0 < (ms as number)) {
          await new Promise((r) => requestAnimationFrame(r));
          const now = performance.now();
          xs.push(now - prev);
          prev = now;
        }
        const s = [...xs].sort((a, b) => a - b);
        return { avg: xs.reduce((a, b) => a + b, 0) / xs.length, p95: s[Math.floor(s.length * 0.95)], max: s[s.length - 1], n: xs.length };
      },
      [ms, strike] as const,
    );
  // Обычный кадр — до появления толпы.
  const before = await frameStats(1000, false);
  await page.evaluate(() => window.__pixelGame!.setHp('p1', 100000)); // толпа не успеет убить игрока
  const me = (await state(page)).players[0];
  const c = { x: me.x, y: me.y };
  for (let i = 0; i < 12; i++) {
    const r = i < 6 ? 16 : 28;
    const a = (i * Math.PI * 2) / 6 + (i < 6 ? 0 : Math.PI / 6);
    expect(await spawn(page, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.8, true)).toBe(true);
  }
  await page.waitForTimeout(450);
  await page.evaluate(() => window.__pixelGame!.setSkeletonHp(1));
  // Кадры 2 с после удара по всей толпе.
  const after = await frameStats(2000, true);
  const frames = { before, after };
  const s = await state(page);
  console.log('frame times ms', JSON.stringify(frames), 'fx', JSON.stringify(s.fx));
  test.info().annotations.push({ type: 'frame-times', description: JSON.stringify(frames) });
  expect(s.fx.kills).toBeGreaterThanOrEqual(10);
  expect(s.fx.impact.hitStops).toBe(1);
  expect(s.fx.impact.shakes).toBe(1);
  expect(s.fx.killSounds).toBe(1);
  expect(s.fx.maxDropsAlive).toBeLessThanOrEqual(s.fx.limits.bloodDrops);
  expect(s.fx.dropsSpawned).toBeLessThanOrEqual(s.fx.limits.bloodDrops);
  expect(s.fx.gibs).toBeLessThanOrEqual(s.fx.limits.gibs);
  // Кадр после массовой смерти не дольше обычного больше чем вдвое (с запасом на программный рендер CI).
  expect(frames.after.p95).toBeLessThan(Math.max(40, frames.before.p95 * 2));
});
