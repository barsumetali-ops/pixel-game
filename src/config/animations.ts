/**
 * Все анимации игры в одном месте.
 *
 * Формат листа спрайтов (одинаковый для нарисованных кодом и для картинок из /assets):
 *   - кадр frameWidth x frameHeight (по умолчанию 32x32);
 *   - строка = направление в порядке DIRECTIONS: вниз, влево, вправо, вверх;
 *   - столбцы = кадры анимаций подряд, где начинается каждая — поле `start`.
 *
 * Чтобы заменить временную графику, положите PNG с тем же расположением кадров
 * в папку /assets под именем из поля `file` (например /assets/warrior-p1.png)
 * и пересоберите игру. Если файла нет, лист рисуется кодом (src/graphics/placeholders.ts).
 */

export const DIRECTIONS = ['down', 'left', 'right', 'up'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export interface AnimationDef {
  /** Первый столбец анимации в листе. */
  start: number;
  /** Количество кадров. */
  frames: number;
  frameRate: number;
  /** -1 — бесконечно, 0 — один раз. */
  repeat: number;
}

export interface SheetDef {
  /** Ключ текстуры в Phaser. */
  key: string;
  /** Имя файла в /assets. */
  file: string;
  frameWidth: number;
  frameHeight: number;
  /** Сколько столбцов в листе (для временной графики). */
  columns: number;
  /** Чем рисовать временную графику, если файла нет. */
  placeholder: { kind: 'warrior'; accent: number; accentDark: number } | { kind: 'skeleton' };
  animations: Record<string, AnimationDef>;
}

const WARRIOR_ANIMATIONS = {
  idle: { start: 0, frames: 2, frameRate: 3, repeat: -1 },
  walk: { start: 2, frames: 4, frameRate: 10, repeat: -1 },
  // Деш: 4 кадра на 0,12 с — рывок вперёд с наклоном, в конце выпрямляется.
  dash: { start: 6, frames: 4, frameRate: 33, repeat: 0 },
  // 3 кадра на 0,35 с атаки: замах, удар, доводка.
  attack: { start: 10, frames: 3, frameRate: 9, repeat: 0 },
} satisfies Record<string, AnimationDef>;

export type WarriorAnimation = keyof typeof WARRIOR_ANIMATIONS;

const SKELETON_ANIMATIONS = {
  idle: { start: 0, frames: 2, frameRate: 3, repeat: -1 },
  walk: { start: 2, frames: 4, frameRate: 7, repeat: -1 },
  // Замах 0,7 с: оружие уходит за голову и дрожит.
  windup: { start: 6, frames: 2, frameRate: 8, repeat: -1 },
  // Удар 0,15 с.
  strike: { start: 8, frames: 2, frameRate: 14, repeat: 0 },
} satisfies Record<string, AnimationDef>;

export type SkeletonAnimation = keyof typeof SKELETON_ANIMATIONS;

export const SHEETS = {
  warriorP1: {
    key: 'warrior-p1',
    file: 'warrior-p1.png',
    frameWidth: 32,
    frameHeight: 32,
    columns: 13,
    placeholder: { kind: 'warrior', accent: 0x5fd8ff, accentDark: 0x2a7fb8 },
    animations: WARRIOR_ANIMATIONS,
  },
  warriorP2: {
    key: 'warrior-p2',
    file: 'warrior-p2.png',
    frameWidth: 32,
    frameHeight: 32,
    columns: 13,
    placeholder: { kind: 'warrior', accent: 0xff6fb5, accentDark: 0xb03a7a },
    animations: WARRIOR_ANIMATIONS,
  },
  skeleton: {
    key: 'skeleton',
    file: 'skeleton.png',
    frameWidth: 32,
    frameHeight: 32,
    columns: 10,
    placeholder: { kind: 'skeleton' },
    animations: SKELETON_ANIMATIONS,
  },
} satisfies Record<string, SheetDef>;

export type SheetId = keyof typeof SHEETS;

/** Ключ анимации в Phaser: `<лист>:<анимация>:<направление>`. */
export function animationKey(sheetKey: string, animation: string, direction: Direction): string {
  return `${sheetKey}:${animation}:${direction}`;
}

/** Номера кадров анимации для направления (строки листа идут в порядке DIRECTIONS). */
export function animationFrames(sheet: SheetDef, animation: AnimationDef, direction: Direction): number[] {
  const row = DIRECTIONS.indexOf(direction);
  return Array.from({ length: animation.frames }, (_, i) => row * sheet.columns + animation.start + i);
}
