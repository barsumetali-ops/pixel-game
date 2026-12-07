import type { Vec2 } from '../utils/vector';

export interface DashTuning {
  distance: number;
  durationMs: number;
  /** Насколько рывок быстрее в начале и медленнее в конце (0 — ровно). */
  burst: number;
  invulnerableMs: number;
  cooldownMs: number;
}

/**
 * Состояние деша без Phaser — легко тестировать.
 * Время передаётся снаружи (мс игрового времени).
 */
export class DashState {
  private startedAt = -Infinity;
  private endedAt = -Infinity;
  private active = false;
  direction: Vec2 = { x: 0, y: 1 };

  constructor(private readonly tuning: DashTuning) {}

  canStart(now: number): boolean {
    return !this.active && now - this.endedAt >= this.tuning.cooldownMs;
  }

  start(now: number, direction: Vec2): boolean {
    if (!this.canStart(now)) return false;
    this.active = true;
    this.startedAt = now;
    this.direction = direction;
    return true;
  }

  /** Возвращает true, пока деш идёт. */
  update(now: number): boolean {
    if (this.active && now - this.startedAt >= this.tuning.durationMs) {
      this.active = false;
      this.endedAt = this.startedAt + this.tuning.durationMs;
    }
    return this.active;
  }

  isDashing(): boolean {
    return this.active;
  }

  /** Сколько мс осталось до конца деша (0, если не идёт). */
  msLeft(now: number): number {
    return this.active ? Math.max(0, this.startedAt + this.tuning.durationMs - now) : 0;
  }

  /**
   * Скорость (px/с) в момент `now`: быстрее в начале, медленнее в конце;
   * в среднем ровно distance за durationMs.
   */
  speedAt(now: number): number {
    const t = Math.min(1, Math.max(0, (now - this.startedAt) / this.tuning.durationMs));
    const avg = this.tuning.distance / (this.tuning.durationMs / 1000);
    return avg * (1 + this.tuning.burst - 2 * this.tuning.burst * t);
  }

  isInvulnerable(now: number): boolean {
    return now - this.startedAt < this.tuning.invulnerableMs && now >= this.startedAt;
  }

  /** Доля оставшейся перезарядки 0..1 (для интерфейса). */
  cooldownLeft(now: number): number {
    if (this.active) return 1;
    return Math.max(0, 1 - (now - this.endedAt) / this.tuning.cooldownMs);
  }

  reset(): void {
    this.active = false;
    this.startedAt = -Infinity;
    this.endedAt = -Infinity;
  }
}
