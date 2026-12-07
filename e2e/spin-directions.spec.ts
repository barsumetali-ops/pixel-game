import { expect, test, type Page } from '@playwright/test';

// Правка 2.2: серп кругового взмаха должен каждый раз проходить ровно один круг,
// в какую бы сторону ни смотрел воин (раньше влево он стоял на месте, вправо делал два круга).

async function record(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __rot: number[]; __pixelGame: { game: Phaser.Game } };
    w.__rot = [];
    const loop = () => {
      const sc = w.__pixelGame.game.scene.getScene('room');
      for (const c of sc.children.list as Phaser.GameObjects.Image[]) {
        if (c.texture?.key?.startsWith('spin-blade')) w.__rot.push(c.rotation);
      }
      requestAnimationFrame(loop);
    };
    loop();
  });
}

/** Сумма поворотов между кадрами, с учётом обёртки −π..π (шаг за кадр меньше π). */
async function sweep(page: Page): Promise<{ total: number; frames: number; maxStep: number }> {
  return page.evaluate(() => {
    const r = (window as unknown as { __rot: number[] }).__rot.slice();
    (window as unknown as { __rot: number[] }).__rot.length = 0;
    let total = 0;
    let maxStep = 0;
    for (let i = 1; i < r.length; i++) {
      let d = r[i] - r[i - 1];
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      total += d;
      maxStep = Math.max(maxStep, Math.abs(d));
    }
    return { total, frames: r.length, maxStep };
  });
}

test('игрок 1: один круг в каждом из 8 направлений, влево — зеркально вправо', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__pixelGame?.state()?.players?.length === 1);
  await record(page);
  const dirs: Record<string, string[]> = {
    right: ['KeyD'], left: ['KeyA'], up: ['KeyW'], down: ['KeyS'],
    upright: ['KeyW', 'KeyD'], upleft: ['KeyW', 'KeyA'], downright: ['KeyS', 'KeyD'], downleft: ['KeyS', 'KeyA'],
  };
  const got: Record<string, number> = {};
  for (const [name, keys] of Object.entries(dirs)) {
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(80);
    for (const k of keys) await page.keyboard.up(k);
    await page.waitForTimeout(450);
    await sweep(page);
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(350);
    const s = await sweep(page);
    expect(s.frames, name).toBeGreaterThan(3);
    expect(Math.abs(s.total), name).toBeGreaterThan(Math.PI * 1.6);
    expect(Math.abs(s.total), name).toBeLessThan(Math.PI * 2 + 0.01);
    got[name] = s.total;
    await page.keyboard.press('Digit3');
    await page.waitForTimeout(400);
  }
  // Вправо угол растёт (за спиной → верх → вперёд), влево убывает: зеркально.
  expect(Math.sign(got.right)).toBe(1);
  expect(Math.sign(got.left)).toBe(-1);
});

test('игрок 2: один круг при любом угле курсора', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__pixelGame?.state()?.players?.length === 1);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => (window as any).__pixelGame.state().players.length === 2);
  await record(page);
  const box = (await page.locator('canvas').boundingBox())!;
  const z = box.width / 480;
  for (const d of [0, 45, 90, 135, 170, 180, -170, -135, -90, -45]) {
    const p2 = await page.evaluate(() => (window as any).__pixelGame.state().players[1]);
    const a = (d * Math.PI) / 180;
    await sweep(page);
    await page.mouse.click(box.x + (p2.x + Math.cos(a) * 60) * z, box.y + (p2.y - 10 + Math.sin(a) * 60) * z);
    await page.waitForTimeout(750);
    const s = await sweep(page);
    expect(s.frames, `${d}°`).toBeGreaterThan(3);
    expect(Math.abs(s.total), `${d}°`).toBeGreaterThan(Math.PI * 1.6);
    expect(Math.abs(s.total), `${d}°`).toBeLessThan(Math.PI * 2 + 0.01);
  }
});
