import { describe, expect, it } from 'vitest';
import { CONTROLS, WARRIOR } from '../src/config/game';
import { SHEETS, animationFrames, DIRECTIONS } from '../src/config/animations';
import { moveVectorFrom, collectBlockedCodes } from '../src/systems/input';
import { DashState } from '../src/entities/dash';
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

describe('деш (вместо кувырка)', () => {
  it('короткий и резкий: ~32 px за 0,12 с, неуязвим весь деш, перезарядка 0,6 с после конца', () => {
    const d = WARRIOR.dash;
    expect(d.distance).toBeLessThanOrEqual(36);
    expect(d.durationMs).toBeLessThanOrEqual(150);
    expect(d.invulnerableMs).toBeGreaterThanOrEqual(d.durationMs);
    expect(d.cooldownMs).toBe(600);
    const r = new DashState(d);
    expect(r.start(1000, { x: 1, y: 0 })).toBe(true);
    expect(r.isInvulnerable(1000)).toBe(true);
    expect(r.isInvulnerable(1000 + d.durationMs - 1)).toBe(true);
    r.update(1000 + d.durationMs - 1);
    expect(r.isDashing()).toBe(true);
    r.update(1000 + d.durationMs);
    expect(r.isDashing()).toBe(false);
    expect(r.isInvulnerable(1000 + d.invulnerableMs)).toBe(false);
    const end = 1000 + d.durationMs;
    expect(r.start(end + d.cooldownMs - 1, { x: 1, y: 0 })).toBe(false);
    expect(r.start(end + d.cooldownMs, { x: 1, y: 0 })).toBe(true);
  });
  it('в начале быстрее, в конце медленнее, а путь — ровно distance', () => {
    const d = WARRIOR.dash;
    const r = new DashState(d);
    r.start(0, { x: 1, y: 0 });
    expect(r.speedAt(0)).toBeGreaterThan(r.speedAt(d.durationMs - 1));
    let path = 0;
    const step = 1;
    for (let t = 0; t < d.durationMs; t += step) path += (r.speedAt(t + step / 2) * step) / 1000;
    expect(path).toBeCloseTo(d.distance, 1);
  });
  it('нельзя начать новый деш во время текущего', () => {
    const r = new DashState(WARRIOR.dash);
    r.start(0, { x: 0, y: 1 });
    expect(r.start(50, { x: 0, y: 1 })).toBe(false);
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
