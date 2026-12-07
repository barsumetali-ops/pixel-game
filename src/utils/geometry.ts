/** Геометрия ударов без Phaser — легко тестировать. */

export interface Point {
  x: number;
  y: number;
}

/** Разница углов в радианах, по модулю, 0..π. */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}

/**
 * Попадает ли дуга удара в цель: цель (её центр с радиусом) ближе `reach` от `origin`
 * и в пределах `arcDegrees` вокруг направления `angle`.
 */
export function inArc(origin: Point, angle: number, reach: number, arcDegrees: number, target: Point, targetRadius = 6): boolean {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist > reach + targetRadius) return false;
  if (dist <= targetRadius) return true;
  // Край цели может зайти в дугу, даже если центр чуть снаружи.
  const slack = Math.asin(Math.min(1, targetRadius / dist));
  return angleDiff(Math.atan2(dy, dx), angle) <= (arcDegrees * Math.PI) / 360 + slack;
}

/**
 * Лёгкий автоприцел: из целей в пределах `maxDegrees` от направления и не дальше `range`
 * выбирает ту, что ближе к направлению удара. Возвращает новый угол или исходный.
 */
export function autoAim(origin: Point, angle: number, targets: readonly Point[], maxDegrees: number, range: number): number {
  let best = angle;
  let bestDiff = (maxDegrees * Math.PI) / 180;
  let found = false;
  for (const t of targets) {
    const dx = t.x - origin.x;
    const dy = t.y - origin.y;
    if (Math.hypot(dx, dy) > range) continue;
    const a = Math.atan2(dy, dx);
    const d = angleDiff(a, angle);
    if (d <= bestDiff) {
      bestDiff = d;
      best = a;
      found = true;
    }
  }
  return found ? best : angle;
}

/**
 * Поворот серпа кругового взмаха на доле `t` (0..1) взмаха при направлении `angle`.
 * Начинается за спиной (angle + π) и проходит ровно один круг через верх: лицом вправо —
 * против часовой стрелки на экране, лицом влево — по ней (зеркально).
 * Phaser хранит rotation в пределах −π..π, поэтому твин нельзя вести по самому rotation:
 * у углов за ±π начало и конец совпадали после обёртки, и серп стоял на месте
 * (или делал два круга). Твин ведёт t, а угол считается здесь.
 */
export function spinRotationAt(angle: number, t: number): number {
  const dir = Math.cos(angle) >= -1e-9 ? 1 : -1;
  return angle + Math.PI + dir * Math.PI * 2 * t;
}
