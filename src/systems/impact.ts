/**
 * Хитстоп и тряска камеры — общая система для всех ударов и смертей (этап 4 её переиспользует).
 * Без Phaser: время передаётся снаружи (реальное время, мс), камера — любой объект с setScroll.
 *
 * Ни хитстоп, ни тряска не складываются: одновременные события дают один хитстоп
 * и одну тряску силой самого сильного из них.
 */
export class Impact {
  private frozenUntil = -Infinity;
  private lastStopAt = -Infinity;
  private shakeStart = -Infinity;
  private shakeUntil = -Infinity;
  private shakePx = 0;
  readonly stats = { hitStops: 0, hitStopsMerged: 0, shakes: 0, shakesMerged: 0, maxOffset: 0 };

  constructor(private readonly rng: () => number = Math.random) {}

  /**
   * Заморозить игру на `ms`. Если игра уже стоит или прошлый хитстоп был меньше
   * `minGapMs` назад — ничего не добавляет (возвращает false).
   */
  hitStop(now: number, ms: number, minGapMs = 0): boolean {
    if (ms <= 0) return false;
    if (now < this.frozenUntil || now - this.lastStopAt < minGapMs) {
      this.stats.hitStopsMerged++;
      return false;
    }
    this.frozenUntil = now + ms;
    this.lastStopAt = now;
    this.stats.hitStops++;
    return true;
  }

  isFrozen(now: number): boolean {
    return now < this.frozenUntil;
  }

  /** Сколько ещё стоять, мс. */
  frozenLeft(now: number): number {
    return Math.max(0, this.frozenUntil - now);
  }

  /** Тряска силой `px` на `ms` с затуханием. Слабее текущей — игнорируется, сильнее — заменяет. */
  shake(now: number, px: number, ms: number): boolean {
    if (px <= 0 || ms <= 0) return false;
    if (this.shakeAmplitude(now) >= px) {
      this.stats.shakesMerged++;
      return false;
    }
    this.shakeStart = now;
    this.shakeUntil = now + ms;
    this.shakePx = px;
    this.stats.shakes++;
    return true;
  }

  /** Текущая сила тряски: линейно затухает от px до 0. */
  shakeAmplitude(now: number): number {
    if (now >= this.shakeUntil) return 0;
    return this.shakePx * (1 - (now - this.shakeStart) / (this.shakeUntil - this.shakeStart));
  }

  /** Смещение камеры в целых пикселях (пиксель-арт не размывается). */
  offset(now: number): { x: number; y: number } {
    const a = this.shakeAmplitude(now);
    if (a < 0.5) return { x: 0, y: 0 };
    const x = Math.round((this.rng() * 2 - 1) * a) || 0; // без «-0»
    const y = Math.round((this.rng() * 2 - 1) * a) || 0;
    this.stats.maxOffset = Math.max(this.stats.maxOffset, Math.abs(x), Math.abs(y));
    return { x, y };
  }

  /** Раз в кадр: сдвигает камеру. */
  apply(now: number, camera: { setScroll(x: number, y: number): unknown }): void {
    const o = this.offset(now);
    camera.setScroll(o.x, o.y);
  }
}
