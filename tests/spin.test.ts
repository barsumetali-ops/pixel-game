import { describe, expect, it } from 'vitest';
import { spinRotationAt } from '../src/utils/geometry';

const TAU = Math.PI * 2;
const deg = (d: number) => (d * Math.PI) / 180;
/** Как Phaser хранит rotation: обёртка в −π..π. */
const wrap = (a: number) => {
  const r = (((a + Math.PI) % TAU) + TAU) % TAU - Math.PI;
  return r;
};
const same = (a: number, b: number) => Math.abs(wrap(a - b)) < 1e-6;

const ANGLES = [0, 45, 90, 135, 170, 180, -180, -170, -135, -90, -45, 179.9, -179.9].map(deg);

describe('круговой взмах одинаков во все стороны (правка 2.2)', () => {
  for (const a of ANGLES) {
    it(`угол ${((a * 180) / Math.PI).toFixed(1)}°: старт за спиной и ровно один круг`, () => {
      expect(same(spinRotationAt(a, 0), a + Math.PI)).toBe(true);
      expect(same(spinRotationAt(a, 1), a + Math.PI)).toBe(true);
      expect(Math.abs(spinRotationAt(a, 1) - spinRotationAt(a, 0))).toBeCloseTo(TAU, 9);
      // По шагам, как в кадрах: каждый шаг сдвигает серп на одно и то же ненулевое значение.
      for (let i = 0; i < 10; i++) {
        const step = Math.abs(wrap(spinRotationAt(a, (i + 1) / 10) - spinRotationAt(a, i / 10)));
        expect(step).toBeCloseTo(TAU / 10, 9);
      }
    });
  }

  it('влево — зеркало вправо (через верх), под любым углом курсора', () => {
    for (const d of [0, 20, 45, 70, -20, -45, -70]) {
      const right = deg(d);
      const left = Math.PI - right;
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        expect(same(spinRotationAt(left, t), Math.PI - spinRotationAt(right, t))).toBe(true);
      }
    }
  });

  it('через верх: на середине взмаха серп над воином (угол вверх = −90°)', () => {
    expect(same(spinRotationAt(0, 0.25), deg(-90))).toBe(true);
    expect(same(spinRotationAt(Math.PI, 0.25), deg(-90))).toBe(true);
  });
});
