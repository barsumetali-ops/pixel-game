import type { Direction } from '../config/animations';

export interface Vec2 {
  x: number;
  y: number;
}

/** Нормализует вектор; нулевой остаётся нулевым. Диагональ не быстрее прямой. */
export function normalize(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y);
  return len === 0 ? { x: 0, y: 0 } : { x: v.x / len, y: v.y / len };
}

/** Одно из 4 направлений спрайта по вектору (по горизонтали при равенстве). */
export function directionFromVector(v: Vec2, fallback: Direction): Direction {
  if (v.x === 0 && v.y === 0) return fallback;
  if (Math.abs(v.x) >= Math.abs(v.y)) return v.x < 0 ? 'left' : 'right';
  return v.y < 0 ? 'up' : 'down';
}

export function vectorFromDirection(d: Direction): Vec2 {
  switch (d) {
    case 'left':
      return { x: -1, y: 0 };
    case 'right':
      return { x: 1, y: 0 };
    case 'up':
      return { x: 0, y: -1 };
    default:
      return { x: 0, y: 1 };
  }
}
