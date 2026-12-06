import type { Point } from '../utils/geometry';

/** Часы появления врагов без Phaser: первый через firstMs, дальше каждые intervalMs; при максимуме — пропуск. */
export class SpawnClock {
  private nextAt: number;

  constructor(
    firstMs: number,
    private readonly intervalMs: number,
    private readonly max: number,
    startAt = 0,
  ) {
    this.nextAt = startAt + firstMs;
  }

  /** true — пора выпустить врага. */
  update(now: number, alive: number): boolean {
    if (now < this.nextAt) return false;
    this.nextAt += this.intervalMs;
    if (this.nextAt <= now) this.nextAt = now + this.intervalMs;
    return alive < this.max;
  }

  msUntilNext(now: number): number {
    return Math.max(0, this.nextAt - now);
  }
}

/** Точка появления, самая далёкая от ближайшего игрока. */
export function farthestPoint(points: readonly Point[], players: readonly Point[]): Point {
  if (players.length === 0) return points[0];
  let best = points[0];
  let bestD = -1;
  for (const p of points) {
    const d = Math.min(...players.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
    if (d > bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
