/**
 * Все настраиваемые числа игры: клавиши, скорости, урон, тайминги, спавн.
 * Время — в миллисекундах, скорости — в пикселях игрового экрана (480x270) в секунду.
 * Клавиши задаются через KeyboardEvent.code (физическая клавиша), поэтому
 * управление одинаково работает в русской и английской раскладке.
 * Кнопки мыши: 'Mouse0' — левая, 'Mouse2' — правая.
 */

export const DISPLAY = {
  width: 480,
  height: 270,
  /** Цвет за пределами комнаты. */
  background: '#07060f',
} as const;

export interface PlayerBindings {
  up: string[];
  down: string[];
  left: string[];
  right: string[];
  dash: string[];
  attack: string[];
  counter: string[];
  lunge: string[];
}

export const CONTROLS = {
  player1: {
    up: ['KeyW'],
    down: ['KeyS'],
    left: ['KeyA'],
    right: ['KeyD'],
    dash: ['Space'],
    attack: ['KeyG'],
    counter: ['KeyH'],
    lunge: ['KeyJ'],
  } satisfies PlayerBindings,
  player2: {
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    dash: ['Slash'],
    attack: ['Mouse0'],
    counter: ['Mouse2'],
    lunge: ['Period'],
  } satisfies PlayerBindings,
  /** Включить / выключить второго игрока. */
  togglePlayer2: ['Enter', 'NumpadEnter'],
  /** Звук вкл / выкл. */
  toggleSound: ['KeyM'],
  debug: {
    spawnSkeleton: ['Digit1', 'Numpad1'],
    toggleOverlay: ['Digit2', 'Numpad2'],
    restart: ['Digit3', 'Numpad3'],
  },
} as const;

export const WARRIOR = {
  maxHp: 100,
  /** Скорость ходьбы. */
  moveSpeed: 90,
  /**
   * Деш (вместо кувырка): короткий резкий рывок. Расстояние — в пикселях игрового экрана.
   * В начале рывок быстрее, к концу замедляется (burst), в среднем — distance за durationMs.
   */
  dash: {
    distance: 32,
    durationMs: 120,
    /** 0 — ровная скорость; 0.4 — в начале на 40% быстрее, в конце на 40% медленнее. */
    burst: 0.4,
    /** Неуязвимость считается от начала деша (сейчас — весь деш). */
    invulnerableMs: 120,
    /** Перезарядка отсчитывается от конца деша. */
    cooldownMs: 600,
    /** Атака, нажатая во время деша, сработает сразу после него, если нажата не раньше чем за столько мс до конца. */
    attackBufferMs: 120,
    /** Как часто оставлять силуэт в шлейфе. */
    trailIntervalMs: 20,
    trailFadeMs: 180,
  },
  attack: {
    damage: 20,
    /** Вся атака от нажатия до готовности к следующей. */
    durationMs: 350,
    /** Окно, в котором дуга наносит урон (от начала атаки). Каждого врага — не больше раза за взмах. */
    hitStartMs: 60,
    hitEndMs: 200,
    /** Дальность удара от центра воина и ширина дуги: 360 — круговой удар, задевает и сзади. */
    reach: 30,
    arcDegrees: 360,
    /** За сколько мс клинок проходит полный круг (картинка взмаха). */
    sweepMs: 150,
    /** Скорость ходьбы во время атаки, доля от обычной. */
    moveFactor: 0.25,
    /** Автоприцел игрока 1: доворачивает удар (куда смотрит воин и откуда начинается круг) на врага. */
    autoAimDegrees: 30,
    autoAimRange: 64,
    /** Сколько тает след круга после взмаха. */
    slashFadeMs: 160,
  },
  /** Белая вспышка при получении урона. */
  hurtFlashMs: 120,
  // Этап 3: значения уже здесь, логика появится позже.
  counter: {
    invulnerableMs: 350,
    riposteDamage: 40,
    stunMs: 1000,
    whiffVulnerableMs: 500,
  },
  lunge: { windupMs: 1000, damage: 60, cooldownMs: 4000 },
  respawnMs: 5000,
  /** Неуязвимость после возрождения, чтобы не умереть сразу же (в ТЗ нет, можно поставить 0). */
  respawnInvulnerableMs: 1000,
  /** Прямоугольник столкновений (у ног), относительно кадра 32x32. */
  body: { width: 12, height: 8, offsetX: 10, offsetY: 22 },
  /** Прямоугольник, по которому попадают удары. */
  hurtbox: { width: 14, height: 22, offsetX: 9, offsetY: 8 },
} as const;

export const SKELETON = {
  maxHp: 60,
  /** Доля от скорости воина. */
  speedFactor: 0.6,
  /** С какого расстояния (между центрами) начинает замах. */
  attackRange: 22,
  /** Замах: стоит, красная вспышка. Направление удара фиксируется в начале замаха. */
  windupMs: 700,
  damage: 20,
  /** Сколько длится сам удар (анимация), урон — в первый его кадр. */
  strikeMs: 150,
  /** Дальность и ширина удара. */
  strikeReach: 26,
  strikeArcDegrees: 100,
  /** Пауза после удара. */
  recoverMs: 1000,
  /** Отброс при получении урона: скорость (px/с) и длительность. */
  knockback: 120,
  knockbackMs: 90,
  hurtFlashMs: 100,
  /** Тип врага для эффектов смерти (цвет крови, ошмётки) — см. src/config/kill-effects.ts. */
  deathType: 'skeleton',
  /** Поднимается из пола при появлении (не атакует и не ходит). */
  riseMs: 400,
  body: { width: 12, height: 8, offsetX: 10, offsetY: 22 },
  hurtbox: { width: 14, height: 22, offsetX: 9, offsetY: 8 },
} as const;

export const SPAWN = {
  player1: { x: 200, y: 160 },
  player2: { x: 280, y: 160 },
  skeletonIntervalMs: 20000,
  /** Первый скелет — через столько после старта (дальше каждые skeletonIntervalMs). */
  firstSkeletonMs: 5000,
  maxSkeletons: 5,
  /** Где появляются скелеты; выбирается точка подальше от игроков. */
  skeletonPoints: [
    { x: 40, y: 70 },
    { x: 440, y: 70 },
    { x: 40, y: 245 },
    { x: 440, y: 245 },
    { x: 240, y: 60 },
  ],
} as const;

export const ROOM = {
  tile: 16,
  /** Ширина и высота комнаты в тайлах (480/16 x 270/16, округлено вверх). */
  cols: 30,
  rows: 17,
  /** Высота задней стены в тайлах (видна её лицевая сторона — вид 3/4). */
  backWallRows: 3,
  /** Внутренняя область, где можно ходить (в пикселях). */
  walkable: { left: 20, top: 50, right: 460, bottom: 258 },
  /** Колонны-препятствия: центр основания в пикселях. */
  pillars: [
    { x: 112, y: 120 },
    { x: 368, y: 120 },
    { x: 112, y: 214 },
    { x: 368, y: 214 },
  ],
} as const;

/** Звук. Громкость 0..1. Сами звуки описаны в src/config/sounds.ts. */
export const SOUND = {
  enabled: true,
  masterVolume: 0.5,
} as const;

/** Эффекты смерти врагов (хитстоп, кровь, тряска, звук) — в src/config/kill-effects.ts. */
export const FX = {
  dustParticles: 28,
  /** Хитстоп при обычном попадании — появится на этапе 4 (та же система, что и при убийстве). */
  hitStopMs: 70,
} as const;
