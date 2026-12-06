import { describe, expect, it } from 'vitest';
import { CONTROLS, WARRIOR } from '../src/config/game';
import { SHEETS, animationFrames, DIRECTIONS } from '../src/config/animations';
import { moveVectorFrom, collectBlockedCodes } from '../src/systems/input';
import { RollState } from '../src/entities/roll';
import { directionFromVector } from '../src/utils/vector';

const held = (...codes: string[]) => (keys: readonly string[]) => keys.some((k) => codes.includes(k));

describe('движение', () => {
  it('диагональ нормализуется и не быстрее прямой', () => {
    const v = moveVectorFrom(held('KeyW', 'KeyD'), CONTROLS.player1);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
    expect(v.x).toBeGreaterThan(0);
    expect(v.y).toBeLessThan(0);
  });
  it('противоположные клавиши гасят друг друга', () => {
    expect(moveVectorFrom(held('KeyA', 'KeyD'), CONTROLS.player1)).toEqual({ x: 0, y: 0 });
  });
  it('игрок 2 ходит стрелками', () => {
    expect(moveVectorFrom(held('ArrowDown'), CONTROLS.player2)).toEqual({ x: 0, y: 1 });
  });
  it('направление спрайта по вектору', () => {
    expect(directionFromVector({ x: 0.7, y: 0.7 }, 'down')).toBe('right');
    expect(directionFromVector({ x: 0, y: -1 }, 'down')).toBe('up');
    expect(directionFromVector({ x: 0, y: 0 }, 'left')).toBe('left');
  });
});

describe('клавиши — через event.code', () => {
  it('все привязки — коды физических клавиш или кнопки мыши', () => {
    const codes = [...collectBlockedCodes(CONTROLS)];
    for (const c of codes) expect(c).toMatch(/^(Key[A-Z]|Digit\d|Numpad\w+|Arrow\w+|Space|Enter|Slash|Period)$/);
    expect(codes).toContain('Space');
    expect(codes).not.toContain('Mouse0');
  });
});

describe('кувырок', () => {
  it('неуязвимость 0,3 с, затем перезарядка 0,6 с', () => {
    const r = new RollState(WARRIOR.roll);
    expect(r.start(1000, { x: 1, y: 0 })).toBe(true);
    expect(r.isInvulnerable(1000)).toBe(true);
    expect(r.isInvulnerable(1299)).toBe(true);
    r.update(1299);
    expect(r.isRolling()).toBe(true);
    r.update(1300);
    expect(r.isRolling()).toBe(false);
    expect(r.isInvulnerable(1300)).toBe(false);
    expect(r.start(1899, { x: 1, y: 0 })).toBe(false);
    expect(r.start(1900, { x: 1, y: 0 })).toBe(true);
  });
  it('нельзя начать новый кувырок во время текущего', () => {
    const r = new RollState(WARRIOR.roll);
    r.start(0, { x: 0, y: 1 });
    expect(r.start(100, { x: 0, y: 1 })).toBe(false);
  });
});

describe('анимации', () => {
  it('кадры всех анимаций лежат внутри листа', () => {
    for (const sheet of Object.values(SHEETS)) {
      for (const anim of Object.values(sheet.animations)) {
        for (const d of DIRECTIONS) {
          for (const f of animationFrames(sheet, anim, d)) {
            expect(f).toBeGreaterThanOrEqual(0);
            expect(f).toBeLessThan(sheet.columns * DIRECTIONS.length);
          }
        }
      }
    }
  });
});
