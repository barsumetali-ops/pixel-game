/** Физика крови и ошмётков без Phaser — легко тестировать. Координаты: x, y — точка на полу, z — высота над ним. */

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Rng = () => number;

export function between(range: readonly [number, number] | readonly number[], rng: Rng = Math.random): number {
  return range[0] + (range[1] - range[0]) * rng();
}

export function intBetween(range: readonly [number, number] | readonly number[], rng: Rng = Math.random): number {
  return Math.floor(range[0] + (range[1] - range[0] + 1) * rng());
}

export function pick<T>(items: readonly T[], rng: Rng = Math.random): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

/** В виде 3/4 пол сжат по вертикали: скорость по y на полу — с этим множителем. */
export const FLOOR_Y_SCALE = 0.7;

export interface Drop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export type DropLanding = { kind: 'floor' | 'wall'; x: number; y: number } | null;

/**
 * Шаг капли крови. Возвращает, где она осела: на полу (x, y на полу) или на стене
 * (x, y — точка на экране, где капля прилипла), или null, пока летит.
 */
export function stepDrop(d: Drop, dt: number, gravity: number, b: Bounds): DropLanding {
  d.x += d.vx * dt;
  d.y += d.vy * dt;
  d.vz -= gravity * dt;
  d.z += d.vz * dt;
  // Задняя стена (вид 3/4: её лицевая сторона видна над полом).
  if (d.y < b.top) {
    if (d.z > 1) return { kind: 'wall', x: d.x, y: Math.max(4, b.top - d.z) };
    return { kind: 'floor', x: d.x, y: b.top };
  }
  if (d.x < b.left || d.x > b.right) {
    const x = Math.min(b.right, Math.max(b.left, d.x));
    if (d.z > 1) return { kind: 'wall', x, y: d.y - d.z };
    return { kind: 'floor', x, y: d.y };
  }
  if (d.y > b.bottom) {
    d.y = b.bottom;
    d.vy = 0;
  }
  if (d.z <= 0) return { kind: 'floor', x: d.x, y: d.y };
  return null;
}

/** Капля, вылетающая по направлению удара `angle` (радианы) с разбросом. */
export function launchDrop(
  origin: { x: number; y: number },
  angle: number,
  t: {
    speed: readonly number[];
    spreadDegrees: number;
    randomShare: number;
    upSpeed: readonly number[];
    startHeight: number;
  },
  rng: Rng = Math.random,
): Drop {
  const spread = (t.spreadDegrees * Math.PI) / 180;
  // Сумма двух случайных — больше капель ближе к центру струи.
  const a = rng() < t.randomShare ? rng() * Math.PI * 2 : angle + (rng() + rng() - 1) * spread;
  const v = between(t.speed, rng);
  return {
    x: origin.x + (rng() * 2 - 1) * 2,
    y: origin.y + (rng() * 2 - 1) * 2,
    z: Math.max(1, t.startHeight + (rng() * 2 - 1) * 3),
    vx: Math.cos(a) * v,
    vy: Math.sin(a) * v * FLOOR_Y_SCALE,
    vz: between(t.upSpeed, rng),
  };
}

/**
 * Сколько капель дать каждому из одновременно умерших врагов, если свободно `free` мест:
 * поровну урезает, чтобы толпа не превысила лимит и каждому досталось.
 */
export function splitBudget(free: number, wanted: readonly number[]): number[] {
  const total = wanted.reduce((a, b) => a + b, 0);
  if (total <= free) return [...wanted];
  const k = Math.max(0, free) / (total || 1);
  return wanted.map((w) => Math.floor(w * k));
}

export interface Gib extends Drop {
  rot: number;
  spin: number;
  resting: boolean;
  bounces: number;
}

/** Шаг ошмётка: летит, крутится, отскакивает от пола и стен, потом ложится. Возвращает true в момент отскока. */
export function stepGib(
  g: Gib,
  dt: number,
  t: { gravity: number; bounce: number; friction: number },
  b: Bounds,
): boolean {
  if (g.resting) return false;
  g.x += g.vx * dt;
  g.y += g.vy * dt;
  g.vz -= t.gravity * dt;
  g.z += g.vz * dt;
  g.rot += g.spin * dt;
  if (g.x < b.left || g.x > b.right) {
    g.x = Math.min(b.right, Math.max(b.left, g.x));
    g.vx = -g.vx * 0.5;
  }
  if (g.y < b.top || g.y > b.bottom) {
    g.y = Math.min(b.bottom, Math.max(b.top, g.y));
    g.vy = -g.vy * 0.5;
  }
  let bounced = false;
  if (g.z <= 0) {
    g.z = 0;
    if (-g.vz > 25) {
      g.vz = -g.vz * t.bounce;
      g.vx *= 1 - t.friction;
      g.vy *= 1 - t.friction;
      g.spin *= 0.6;
      g.bounces++;
      bounced = true;
    } else {
      g.vz = 0;
      // скольжение по полу
      const k = Math.pow(0.02, dt);
      g.vx *= k;
      g.vy *= k;
      g.spin *= k;
      if (Math.hypot(g.vx, g.vy) < 3) {
        g.resting = true;
        g.vx = g.vy = g.spin = 0;
      }
    }
  }
  return bounced;
}

/** Поворот шагами (для чётких пикселей); step 0 — без шагов. Радианы. */
export function snapRotation(rot: number, stepDegrees: number): number {
  if (stepDegrees <= 0) return rot;
  const s = (stepDegrees * Math.PI) / 180;
  return Math.round(rot / s) * s;
}

/** Серия убийств: каждое следующее в пределах окна поднимает тон. */
export class KillCombo {
  private lastAt = -Infinity;
  /** Номер убийства в серии: 0 — первое. */
  step = 0;

  constructor(private readonly t: { windowMs: number; pitchStep: number; maxSteps: number }) {}

  register(now: number): number {
    this.step = now - this.lastAt <= this.t.windowMs ? this.step + 1 : 0;
    this.lastAt = now;
    return this.step;
  }

  pitch(): number {
    return 1 + Math.min(this.step, this.t.maxSteps) * this.t.pitchStep;
  }
}

/** Случайный тон слоя: base ± random (0.1 = ±10%). */
export function jitterPitch(base: number, random: number, rng: Rng = Math.random): number {
  return base * (1 + (rng() * 2 - 1) * random);
}
