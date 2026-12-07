import { describe, expect, it } from 'vitest';
import { ENEMY_DEATH, KILL } from '../src/config/kill-effects';
import { SKELETON } from '../src/config/game';
import { SOUNDS } from '../src/config/sounds';
import { Impact } from '../src/systems/impact';
import { KillCombo, jitterPitch, launchDrop, snapRotation, splitBudget, stepDrop, stepGib, type Gib } from '../src/systems/gore';

const bounds = { left: 20, top: 50, right: 460, bottom: 258 };
/** Детерминированный генератор для тестов. */
function seeded(seed = 1) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

describe('настройки по ТЗ пользователя', () => {
  it('хитстоп 60–100 мс, вспышка 50–80 мс, кровь 40–60 капель 1–3 px, пятна 10–15 с, ошмётки 3–6, тряска 3–5 px ~0,15 с', () => {
    expect(KILL.hitStop.ms).toBeGreaterThanOrEqual(60);
    expect(KILL.hitStop.ms).toBeLessThanOrEqual(100);
    expect(KILL.flash.ms).toBeGreaterThanOrEqual(50);
    expect(KILL.flash.ms).toBeLessThanOrEqual(80);
    expect(KILL.blood.count).toEqual([40, 60]);
    expect(Math.min(...KILL.blood.sizes)).toBe(1);
    expect(Math.max(...KILL.blood.sizes)).toBe(3);
    expect(KILL.stains.lifeMs).toEqual([10000, 15000]);
    expect(ENEMY_DEATH.skeleton.gibs).toEqual([3, 6]);
    expect(ENEMY_DEATH.skeleton.bloodColors.length).toBeGreaterThanOrEqual(2);
    expect(ENEMY_DEATH.skeleton.bloodColors.length).toBeLessThanOrEqual(3);
    expect(KILL.shake.px).toBeGreaterThanOrEqual(3);
    expect(KILL.shake.px).toBeLessThanOrEqual(5);
    expect(KILL.shake.ms).toBe(150);
    expect(KILL.sound.pitchRandom).toBe(0.1);
    expect(KILL.combo.windowMs).toBe(2000);
    expect(SKELETON.deathType in ENEMY_DEATH).toBe(true);
  });
  it('у трёх слоёв звука есть слоты под файлы', () => {
    expect([SOUNDS.killThud.file, SOUNDS.killSplat.file, SOUNDS.killCrunch.file]).toEqual(['kill-thud.wav', 'kill-splat.wav', 'kill-crunch.wav']);
  });
});

describe('хитстоп и тряска не складываются', () => {
  it('десять убийств в один момент — один хитстоп; новый — не раньше minGap', () => {
    const im = new Impact();
    let started = 0;
    for (let i = 0; i < 10; i++) if (im.hitStop(1000, 80, 150)) started++;
    expect(started).toBe(1);
    expect(im.isFrozen(1079)).toBe(true);
    expect(im.isFrozen(1080)).toBe(false);
    expect(im.hitStop(1100, 80, 150)).toBe(false);
    expect(im.hitStop(1150, 80, 150)).toBe(true);
    expect(im.frozenLeft(1150)).toBe(80);
  });
  it('тряска: не больше px, затухает до нуля за ms, одновременные не усиливают', () => {
    const im = new Impact(seeded(3));
    for (let i = 0; i < 10; i++) im.shake(0, 4, 150);
    expect(im.stats.shakes).toBe(1);
    let max = 0;
    for (let t = 0; t < 150; t += 5) {
      const o = im.offset(t);
      max = Math.max(max, Math.abs(o.x), Math.abs(o.y));
      expect(Number.isInteger(o.x) && Number.isInteger(o.y)).toBe(true);
    }
    expect(max).toBeLessThanOrEqual(4);
    expect(max).toBeGreaterThanOrEqual(3);
    expect(im.offset(150)).toEqual({ x: 0, y: 0 });
    expect(im.shakeAmplitude(75)).toBeCloseTo(2);
  });
});

describe('кровь', () => {
  it('летит в основном по направлению удара и падает на пол под гравитацией', () => {
    const rng = seeded(7);
    let forward = 0;
    const n = 400;
    for (let i = 0; i < n; i++) {
      const d = launchDrop({ x: 240, y: 150 }, 0, KILL.blood, rng);
      if (d.vx > 0) forward++;
      let landed = null;
      for (let k = 0; k < 200 && !landed; k++) landed = stepDrop(d, 1 / 60, KILL.blood.gravity, bounds);
      expect(landed).not.toBeNull();
    }
    expect(forward / n).toBeGreaterThan(0.8);
  });
  it('капля, долетевшая до задней стены, прилипает к стене', () => {
    const d = { x: 200, y: 52, z: 10, vx: 0, vy: -200, vz: 50 };
    let landed = null;
    for (let k = 0; k < 10 && !landed; k++) landed = stepDrop(d, 1 / 60, 480, bounds);
    expect(landed?.kind).toBe('wall');
    expect(landed!.y).toBeLessThan(bounds.top);
  });
  it('при массовой смерти капли делятся в пределах лимита', () => {
    const wanted = Array.from({ length: 12 }, () => 60);
    const got = splitBudget(KILL.limits.bloodDrops, wanted);
    expect(got.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(KILL.limits.bloodDrops);
    expect(Math.min(...got)).toBeGreaterThan(30);
    expect(splitBudget(600, [50, 40])).toEqual([50, 40]);
  });
});

describe('ошмётки', () => {
  it('отскакивают от пола, крутятся и ложатся', () => {
    const g: Gib = { x: 200, y: 150, z: 10, vx: 80, vy: 0, vz: 120, rot: 0, spin: 10, resting: false, bounces: 0 };
    let t = 0;
    while (!g.resting && t < 10) {
      stepGib(g, 1 / 60, KILL.gibs, bounds);
      t += 1 / 60;
    }
    expect(g.bounces).toBeGreaterThanOrEqual(1);
    expect(g.resting).toBe(true);
    expect(g.x).toBeGreaterThan(200);
    expect(g.rot).not.toBe(0);
  });
  it('поворот шагами по 90° — пиксели остаются чёткими', () => {
    expect(snapRotation(1.0, 90)).toBeCloseTo(Math.PI / 2);
    expect(snapRotation(1.0, 0)).toBe(1.0);
  });
});

describe('звук убийства', () => {
  it('±10% случайно', () => {
    const rng = seeded(11);
    for (let i = 0; i < 200; i++) {
      const p = jitterPitch(1, KILL.sound.pitchRandom, rng);
      expect(p).toBeGreaterThanOrEqual(0.9);
      expect(p).toBeLessThanOrEqual(1.1);
    }
  });
  it('серия в пределах 2 с поднимает тон, пауза сбрасывает', () => {
    const c = new KillCombo(KILL.combo);
    c.register(0);
    const p0 = c.pitch();
    c.register(1500);
    const p1 = c.pitch();
    c.register(3400);
    const p2 = c.pitch();
    expect(p1).toBeGreaterThan(p0);
    expect(p2).toBeGreaterThan(p1);
    c.register(5500);
    expect(c.pitch()).toBe(1);
    for (let i = 0; i < 50; i++) c.register(6000 + i * 10);
    expect(c.pitch()).toBeCloseTo(1 + KILL.combo.maxSteps * KILL.combo.pitchStep);
  });
});
