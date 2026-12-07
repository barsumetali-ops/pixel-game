import Phaser from 'phaser';
import { DIRECTIONS, type AnimationDef, type Direction, type SheetDef } from '../config/animations';
import { ROOM, DISPLAY } from '../config/game';
import { PALETTE, css } from './palette';

/**
 * Временная графика, нарисованная кодом. Заменяется картинками из /assets
 * (см. src/config/animations.ts) без изменения игрового кода.
 */

type Ctx = CanvasRenderingContext2D;

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: number, alpha = 1): void {
  ctx.fillStyle = css(color, alpha);
  ctx.fillRect(x, y, w, h);
}

/** Обводка по контуру всех непрозрачных пикселей области (чёткий силуэт). */
function outline(ctx: Ctx, x0: number, y0: number, w: number, h: number, color: number): void {
  const img = ctx.getImageData(x0, y0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const opaque = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (opaque(x, y)) continue;
      if (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1)) {
        const i = (y * w + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, x0, y0);
}

function mirrorCell(ctx: Ctx, fromX: number, fromY: number, toX: number, toY: number, size: number): void {
  const img = ctx.getImageData(fromX, fromY, size, size);
  const out = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = (y * size + x) * 4;
      const d = (y * size + (size - 1 - x)) * 4;
      for (let k = 0; k < 4; k++) out.data[d + k] = img.data[s + k];
    }
  }
  ctx.putImageData(out, toX, toY);
}

interface WarriorColors {
  accent: number;
  accentDark: number;
}

/** Воин стоя / в шаге. `step` — смещение ног (-1, 0, 1), `bob` — покачивание корпуса. */
function drawWarriorStanding(ctx: Ctx, ox: number, oy: number, dir: Direction, step: number, bob: number, c: WarriorColors, sword = true) {
  const P = PALETTE;
  const y = oy + bob;
  // ноги
  const legL = step > 0 ? -1 : 0;
  const legR = step < 0 ? -1 : 0;
  if (dir === 'left') {
    rect(ctx, ox + 13, oy + 24 + legL, 3, 5, P.armorDark);
    rect(ctx, ox + 17, oy + 24 + legR, 3, 5, P.armorMid);
  } else {
    rect(ctx, ox + 12, oy + 24 + legL, 3, 5, P.armorDark);
    rect(ctx, ox + 17, oy + 24 + legR, 3, 5, P.armorDark);
  }
  // плащ сзади
  if (dir === 'up') {
    rect(ctx, ox + 10, y + 15, 12, 11, c.accentDark);
    rect(ctx, ox + 11, y + 25, 10, 1, c.accentDark);
    rect(ctx, ox + 15, y + 16, 2, 9, c.accent, 0.6);
  } else if (dir === 'left') {
    rect(ctx, ox + 17, y + 15, 5, 11, c.accentDark);
  } else {
    rect(ctx, ox + 10, y + 16, 2, 8, c.accentDark);
    rect(ctx, ox + 20, y + 16, 2, 8, c.accentDark);
  }
  // корпус
  rect(ctx, ox + 11, y + 15, 10, 10, P.armorMid);
  rect(ctx, ox + 11, y + 15, 10, 2, P.armorLight);
  rect(ctx, ox + 11, y + 22, 10, 1, c.accentDark);
  if (dir === 'down') {
    rect(ctx, ox + 15, y + 17, 2, 4, P.armorLight);
    rect(ctx, ox + 15, y + 22, 2, 1, c.accent);
  }
  // меч
  if (!sword) {
    // меч рисует анимация атаки
  } else if (dir === 'down') {
    rect(ctx, ox + 21, y + 14, 1, 11, P.steel);
    rect(ctx, ox + 20, y + 21, 3, 1, P.steelDark);
  } else if (dir === 'left') {
    rect(ctx, ox + 9, y + 15, 1, 10, P.steel);
    rect(ctx, ox + 8, y + 21, 3, 1, P.steelDark);
  } else {
    rect(ctx, ox + 10, y + 12, 1, 9, P.steelDark);
  }
  // шлем
  rect(ctx, ox + 11, y + 7, 10, 8, P.armorLight);
  rect(ctx, ox + 11, y + 7, 10, 2, P.armorShine);
  rect(ctx, ox + 11, y + 13, 10, 2, P.armorMid);
  if (dir === 'down') {
    rect(ctx, ox + 13, y + 11, 6, 2, P.outline);
    rect(ctx, ox + 14, y + 11, 1, 1, c.accent);
    rect(ctx, ox + 17, y + 11, 1, 1, c.accent);
  } else if (dir === 'left') {
    rect(ctx, ox + 11, y + 11, 4, 2, P.outline);
    rect(ctx, ox + 12, y + 11, 1, 1, c.accent);
  }
  // гребень
  if (dir === 'left') {
    rect(ctx, ox + 15, y + 5, 5, 2, c.accent);
    rect(ctx, ox + 19, y + 6, 3, 2, c.accentDark);
  } else {
    rect(ctx, ox + 15, y + 4, 2, 3, c.accent);
    rect(ctx, ox + 14, y + 5, 1, 2, c.accentDark);
    rect(ctx, ox + 17, y + 5, 1, 2, c.accentDark);
  }
}

/** Воин в кувырке: сжатый в клубок силуэт, повёрнутый на 90° в каждом кадре. */
/** Деш: воин низко наклонён вперёд, ноги в широком шаге, за спиной — полоски скорости цветом игрока. */
function drawWarriorDash(ctx: Ctx, ox: number, oy: number, dir: Direction, frame: number, c: WarriorColors) {
  // наклон по направлению рывка; последний кадр — выпрямляется
  const lean = frame === 3 ? 0 : frame === 0 ? 1 : 2;
  const dx = dir === 'left' ? -lean : 0;
  const dy = dir === 'down' ? Math.min(1, lean) : dir === 'up' ? -Math.min(1, lean) : 1;
  drawWarriorStanding(ctx, ox + dx, oy + dy, dir, frame % 2 === 0 ? 1 : -1, 0, c);
  if (frame === 3) return;
  // полоски скорости позади
  const len = frame === 1 ? 6 : 4;
  for (let i = 0; i < 3; i++) {
    if (dir === 'left') rect(ctx, ox + 24 + (i % 2), oy + 14 + i * 4, len, 1, c.accent, 0.8 - i * 0.2);
    else if (dir === 'up') rect(ctx, ox + 11 + i * 4, oy + 29 - (i % 2), 1, Math.min(3, len - 2), c.accent, 0.8 - i * 0.2);
    else rect(ctx, ox + 11 + i * 4, oy + 1 + (i % 2), 1, Math.min(4, len - 2), c.accent, 0.8 - i * 0.2);
  }
}

/** Меч: клинок от (x0, y0) до (x1, y1) и гарда у рукояти. */
function blade(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    rect(ctx, x, y, 1, 1, i < 2 ? PALETTE.steelDark : PALETTE.steel);
  }
  const vertical = Math.abs(y1 - y0) >= Math.abs(x1 - x0);
  const gx = Math.round(x0 + (x1 - x0) / n);
  const gy = Math.round(y0 + (y1 - y0) / n);
  if (vertical) rect(ctx, gx - 1, gy, 3, 1, PALETTE.steelDark);
  else rect(ctx, gx, gy - 1, 1, 3, PALETTE.steelDark);
}

/** Воин в атаке: 0 — замах, 1 — удар (корпус подан вперёд), 2 — доводка. */
function drawWarriorAttack(ctx: Ctx, ox: number, oy: number, dir: Direction, frame: number, c: WarriorColors) {
  const lean = frame === 1 ? 1 : 0;
  const dx = dir === 'left' ? -lean : 0;
  const dy = dir === 'down' ? lean : dir === 'up' ? -lean : 0;
  const behind = dir === 'up' ? frame !== 1 : false;
  const swordFor = () => {
    if (dir === 'down') {
      if (frame === 0) blade(ctx, ox + 10, oy + 15, ox + 6, oy + 6);
      else if (frame === 1) blade(ctx, ox + 18, oy + 22, ox + 18, oy + 31);
      else blade(ctx, ox + 21, oy + 22, ox + 28, oy + 27);
    } else if (dir === 'left') {
      if (frame === 0) blade(ctx, ox + 19, oy + 14, ox + 24, oy + 5);
      else if (frame === 1) blade(ctx, ox + 11, oy + 19, ox + 1, oy + 19);
      else blade(ctx, ox + 11, oy + 21, ox + 4, oy + 28);
    } else {
      if (frame === 0) blade(ctx, ox + 21, oy + 19, ox + 27, oy + 25);
      else if (frame === 1) blade(ctx, ox + 15, oy + 9, ox + 15, oy + 0);
      else blade(ctx, ox + 11, oy + 17, ox + 4, oy + 12);
    }
  };
  if (behind) swordFor();
  drawWarriorStanding(ctx, ox + dx, oy + dy, dir, frame === 1 ? 1 : 0, 0, c, false);
  if (!behind) swordFor();
}

export function drawWarriorSheet(scene: Phaser.Scene, sheet: SheetDef): void {
  const { frameWidth: fw, frameHeight: fh, columns } = sheet;
  const tex = scene.textures.createCanvas(sheet.key, fw * columns, fh * DIRECTIONS.length);
  if (!tex) throw new Error(`Не удалось создать текстуру ${sheet.key}`);
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  if (sheet.placeholder.kind !== 'warrior') throw new Error(`${sheet.key}: не лист воина`);
  const colors = sheet.placeholder;
  const anims = sheet.animations as Record<string, AnimationDef | undefined>;
  const drawCell = (dir: Direction, col: number, row: number) => {
    const ox = col * fw;
    const oy = row * fh;
    const idle = anims.idle;
    const walk = anims.walk;
    const dash = anims.dash;
    const attack = anims.attack;
    if (idle && col >= idle.start && col < idle.start + idle.frames) {
      drawWarriorStanding(ctx, ox, oy, dir, 0, col - idle.start, colors);
    } else if (walk && col >= walk.start && col < walk.start + walk.frames) {
      const i = col - walk.start;
      drawWarriorStanding(ctx, ox, oy, dir, [1, 0, -1, 0][i % 4], i % 2 === 1 ? 1 : 0, colors);
    } else if (dash && col >= dash.start && col < dash.start + dash.frames) {
      drawWarriorDash(ctx, ox, oy, dir, col - dash.start, colors);
    } else if (attack && col >= attack.start && col < attack.start + attack.frames) {
      drawWarriorAttack(ctx, ox, oy, dir, col - attack.start, colors);
    }
    outline(ctx, ox, oy, fw, fh, PALETTE.outline);
  };
  finishSheet(tex, ctx, sheet, drawCell);
}

/** Рисует все клетки листа, «вправо» — зеркало «влево» (силуэты совпадают), и нарезает кадры. */
function finishSheet(
  tex: Phaser.Textures.CanvasTexture,
  ctx: Ctx,
  sheet: SheetDef,
  drawCell: (dir: Direction, col: number, row: number) => void,
): void {
  const { frameWidth: fw, frameHeight: fh, columns } = sheet;
  DIRECTIONS.forEach((dir, row) => {
    for (let col = 0; col < columns; col++) {
      if (dir === 'right') continue;
      drawCell(dir, col, row);
    }
  });
  const leftRow = DIRECTIONS.indexOf('left');
  const rightRow = DIRECTIONS.indexOf('right');
  for (let col = 0; col < columns; col++) {
    mirrorCell(ctx, col * fw, leftRow * fh, col * fw, rightRow * fh, fw);
  }
  tex.refresh();
  for (let i = 0; i < columns * DIRECTIONS.length; i++) {
    tex.add(i, 0, (i % columns) * fw, Math.floor(i / columns) * fh, fw, fh);
  }
}

type SkeletonPose = { step: number; bob: number; weapon: 'low' | 'raised' | 'slam'; shake: number };

/** Скелет: тонкие кости, череп с красными глазницами и ржавый тесак. */
function drawSkeletonPose(ctx: Ctx, ox: number, oy: number, dir: Direction, pose: SkeletonPose): void {
  const P = PALETTE;
  const x = ox + pose.shake;
  const y = oy + pose.bob;
  const lean = pose.weapon === 'raised' ? -1 : pose.weapon === 'slam' ? 1 : 0;
  const lx = dir === 'left' ? -lean : 0;
  const ly = dir === 'down' ? lean : dir === 'up' ? -lean : 0;
  // ноги-кости
  const legL = pose.step > 0 ? -1 : 0;
  const legR = pose.step < 0 ? -1 : 0;
  rect(ctx, x + 13, oy + 23 + legL, 2, 6, P.boneShade);
  rect(ctx, x + 17, oy + 23 + legR, 2, 6, P.boneShade);
  rect(ctx, x + 12, oy + 28 + legL, 3, 1, P.bone);
  rect(ctx, x + 17, oy + 28 + legR, 3, 1, P.bone);
  const bx = x + lx;
  const by = y + ly;
  // таз
  rect(ctx, bx + 12, by + 21, 8, 2, P.boneShade);
  // позвоночник и рёбра
  rect(ctx, bx + 15, by + 14, 2, 8, P.boneShade);
  if (dir !== 'up') {
    for (let r = 0; r < 3; r++) {
      rect(ctx, bx + 12, by + 15 + r * 2, 8, 1, P.bone);
    }
    rect(ctx, bx + 13, by + 16, 6, 1, P.boneDark);
    rect(ctx, bx + 13, by + 18, 6, 1, P.boneDark);
  } else {
    rect(ctx, bx + 12, by + 15, 8, 5, P.boneShade);
    rect(ctx, bx + 15, by + 14, 2, 8, P.bone);
  }
  // руки
  const weaponHand = dir === 'left' ? { x: bx + 11, y: by + 18 } : { x: bx + 20, y: by + 18 };
  rect(ctx, bx + 11, by + 15, 1, 6, P.boneShade);
  rect(ctx, bx + 20, by + 15, 1, 6, P.boneShade);
  // тесак
  const drawWeapon = () => {
    const sx = dir === 'left' ? -1 : 1;
    if (pose.weapon === 'low') {
      for (let i = 0; i < 7; i++) rect(ctx, weaponHand.x + sx, weaponHand.y + 2 + i, 1, 1, i < 2 ? P.boneDark : P.rust);
    } else if (pose.weapon === 'raised') {
      // за головой, высоко: хорошо читаемый замах
      const hx = dir === 'down' || dir === 'up' ? bx + 21 : weaponHand.x - sx * 4;
      for (let i = 0; i < 9; i++) rect(ctx, hx + (dir === 'left' ? 1 : dir === 'down' || dir === 'up' ? 0 : -1) * Math.floor(i / 3), by + 12 - i, 2, 1, i < 2 ? P.boneDark : P.rust);
      rect(ctx, hx, by + 13, 1, 3, P.boneShade);
    } else {
      // удар вперёд по направлению взгляда
      if (dir === 'down') for (let i = 0; i < 9; i++) rect(ctx, bx + 17, by + 21 + i, 2, 1, i < 2 ? P.boneDark : P.rust);
      else if (dir === 'up') for (let i = 0; i < 9; i++) rect(ctx, bx + 15, by + 10 - i, 2, 1, i < 2 ? P.boneDark : P.rust);
      else for (let i = 0; i < 10; i++) rect(ctx, bx + 10 - i, by + 19, 1, 2, i < 2 ? P.boneDark : P.rust);
    }
  };
  if (dir === 'up') drawWeapon();
  // череп
  rect(ctx, bx + 11, by + 6, 10, 8, P.bone);
  rect(ctx, bx + 11, by + 6, 10, 1, P.boneShade);
  rect(ctx, bx + 12, by + 13, 8, 1, P.boneShade);
  if (dir === 'down') {
    rect(ctx, bx + 12, by + 9, 3, 2, P.outline);
    rect(ctx, bx + 17, by + 9, 3, 2, P.outline);
    rect(ctx, bx + 13, by + 9, 1, 1, P.eyeRed);
    rect(ctx, bx + 18, by + 9, 1, 1, P.eyeRed);
    rect(ctx, bx + 15, by + 11, 2, 1, P.boneDark);
    rect(ctx, bx + 13, by + 13, 6, 1, P.boneDark);
  } else if (dir === 'left') {
    rect(ctx, bx + 11, by + 9, 3, 2, P.outline);
    rect(ctx, bx + 12, by + 9, 1, 1, P.eyeRed);
    rect(ctx, bx + 11, by + 12, 4, 1, P.boneDark);
  } else {
    rect(ctx, bx + 13, by + 8, 6, 1, P.boneShade);
  }
  if (dir !== 'up') drawWeapon();
}

export function drawSkeletonSheet(scene: Phaser.Scene, sheet: SheetDef): void {
  const { frameWidth: fw, frameHeight: fh, columns } = sheet;
  const tex = scene.textures.createCanvas(sheet.key, fw * columns, fh * DIRECTIONS.length);
  if (!tex) throw new Error(`Не удалось создать текстуру ${sheet.key}`);
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  const anims = sheet.animations as Record<string, AnimationDef | undefined>;
  const within = (a: AnimationDef | undefined, col: number) => (a && col >= a.start && col < a.start + a.frames ? col - a.start : -1);
  const drawCell = (dir: Direction, col: number, row: number) => {
    const ox = col * fw;
    const oy = row * fh;
    let i: number;
    if ((i = within(anims.idle, col)) >= 0) drawSkeletonPose(ctx, ox, oy, dir, { step: 0, bob: i, weapon: 'low', shake: 0 });
    else if ((i = within(anims.walk, col)) >= 0)
      drawSkeletonPose(ctx, ox, oy, dir, { step: [1, 0, -1, 0][i % 4], bob: i % 2, weapon: 'low', shake: 0 });
    else if ((i = within(anims.windup, col)) >= 0) drawSkeletonPose(ctx, ox, oy, dir, { step: 0, bob: 0, weapon: 'raised', shake: i === 0 ? 0 : 1 });
    else if ((i = within(anims.strike, col)) >= 0) drawSkeletonPose(ctx, ox, oy, dir, { step: 1, bob: i, weapon: 'slam', shake: 0 });
    outline(ctx, ox, oy, fw, fh, PALETTE.outline);
  };
  finishSheet(tex, ctx, sheet, drawCell);
}

/** Дуга удара: серп, повёрнутый вправо (0°); в игре поворачивается в сторону удара. */
export function drawSlash(scene: Phaser.Scene, key: string, radius: number, arcDegrees: number, color: number): void {
  const size = radius * 2 + 4;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return;
  const ctx = tex.getContext();
  const c = size / 2;
  const half = ((arcDegrees / 2) * Math.PI) / 180;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - c;
      const dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      if (Math.abs(a) > half) continue;
      // серп толще в середине дуги
      const t = 1 - Math.abs(a) / half;
      const inner = radius - 2 - t * 6;
      if (d > radius || d < inner) continue;
      const edge = d > radius - 2;
      rect(ctx, x, y, 1, 1, edge ? 0xffffff : color, edge ? 0.95 : 0.55 + t * 0.3);
    }
  }
  tex.refresh();
}

/** Детерминированный «шум», чтобы комната выглядела одинаково при каждом запуске. */
function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function drawRoom(scene: Phaser.Scene, key: string): void {
  const { width, height } = DISPLAY;
  const tex = scene.textures.createCanvas(key, width, height);
  if (!tex) throw new Error('Не удалось создать текстуру комнаты');
  const ctx = tex.getContext();
  const P = PALETTE;
  const t = ROOM.tile;
  const wallBottom = ROOM.backWallRows * t;

  rect(ctx, 0, 0, width, height, P.void);
  // пол: плиты с лёгкими вариациями и трещинами
  for (let row = 0; row < ROOM.rows; row++) {
    for (let col = 0; col < ROOM.cols; col++) {
      const x = col * t;
      const y = row * t;
      if (y < wallBottom - t) continue;
      const n = hash(col, row);
      rect(ctx, x, y, t, t, (col + row) % 2 === 0 ? P.floorA : P.floorB);
      rect(ctx, x, y, t, 1, P.floorLine);
      rect(ctx, x, y, 1, t, P.floorLine);
      if (n > 0.82) {
        rect(ctx, x + 4, y + 6, 5, 1, P.floorCrack);
        rect(ctx, x + 8, y + 7, 3, 1, P.floorCrack);
      } else if (n < 0.08) {
        rect(ctx, x + 3, y + 10, 2, 1, P.tealDeep);
        rect(ctx, x + 5, y + 11, 3, 1, P.tealDeep);
      }
    }
  }
  // светящийся круг рун в центре
  const cx = width / 2;
  const cy = 160;
  for (let a = 0; a < 360; a += 3) {
    const rad = (a * Math.PI) / 180;
    const rx = 54;
    const ry = 30; // сжатие по вертикали — вид 3/4
    const x = Math.round(cx + Math.cos(rad) * rx);
    const y = Math.round(cy + Math.sin(rad) * ry);
    rect(ctx, x, y, 1, 1, a % 30 < 12 ? P.teal : P.tealDim);
  }
  for (let a = 0; a < 360; a += 45) {
    const rad = (a * Math.PI) / 180;
    rect(ctx, Math.round(cx + Math.cos(rad) * 44) - 1, Math.round(cy + Math.sin(rad) * 24), 3, 1, P.tealDim);
  }

  // задняя стена: верх (крышка) и лицевая сторона с кладкой
  rect(ctx, 0, 0, width, 8, P.wallCap);
  rect(ctx, 0, 6, width, 2, P.wallCapLight);
  rect(ctx, 0, 8, width, wallBottom - 8, P.wallFace);
  for (let y = 8; y < wallBottom; y += 8) {
    rect(ctx, 0, y, width, 1, P.wallLine);
    const shift = ((y / 8) % 2) * 8;
    for (let x = shift; x < width; x += 16) rect(ctx, x, y, 1, 8, P.wallLine);
  }
  rect(ctx, 0, wallBottom - 4, width, 4, P.wallFaceDark);
  rect(ctx, 0, wallBottom, width, 2, P.outline);
  // ниши с бирюзовыми огнями
  for (const lx of [72, 176, 304, 408]) {
    rect(ctx, lx - 5, 14, 10, 18, P.wallLine);
    rect(ctx, lx - 4, 15, 8, 16, P.wallFaceDark);
    rect(ctx, lx - 1, 20, 2, 5, P.teal);
    rect(ctx, lx - 2, 22, 4, 3, P.tealDim);
    rect(ctx, lx - 3, 28, 6, 2, P.tealDeep);
  }
  // боковые стены (видна только крышка)
  rect(ctx, 0, 0, 12, height, P.wallCap);
  rect(ctx, 10, 8, 2, height - 8, P.wallCapLight);
  rect(ctx, 12, wallBottom, 2, height - wallBottom, P.outline);
  rect(ctx, width - 12, 0, 12, height, P.wallCap);
  rect(ctx, width - 12, 8, 2, height - 8, P.wallCapLight);
  rect(ctx, width - 14, wallBottom, 2, height - wallBottom, P.outline);
  // нижняя стена
  rect(ctx, 0, height - 8, width, 8, P.wallCap);
  rect(ctx, 0, height - 8, width, 1, P.wallCapLight);
  rect(ctx, 0, height - 10, width, 2, P.outline);
  tex.refresh();
}

/** Колонна 20x44: основание внизу текстуры. */
export function drawPillar(scene: Phaser.Scene, key: string): void {
  const w = 20;
  const h = 44;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) throw new Error('Не удалось создать текстуру колонны');
  const ctx = tex.getContext();
  const P = PALETTE;
  rect(ctx, 2, 4, 16, 6, P.wallCapLight);
  rect(ctx, 3, 9, 14, 28, P.wallFace);
  rect(ctx, 3, 9, 3, 28, P.wallCap);
  rect(ctx, 14, 9, 3, 28, P.wallFaceDark);
  rect(ctx, 9, 16, 2, 10, P.tealDim);
  rect(ctx, 9, 19, 2, 3, P.teal);
  rect(ctx, 1, 36, 18, 6, P.wallCap);
  rect(ctx, 1, 36, 18, 1, P.wallCapLight);
  outline(ctx, 0, 0, w, h, PALETTE.outline);
  tex.refresh();
}

/** Мягкая тень — эллипс с плавным краем. */
export function drawShadow(scene: Phaser.Scene, key: string): void {
  const w = 18;
  const h = 7;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  const ctx = tex.getContext();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - w / 2) / (w / 2);
      const dy = (y + 0.5 - h / 2) / (h / 2);
      const d = dx * dx + dy * dy;
      if (d <= 1) rect(ctx, x, y, 1, 1, 0x000000, d < 0.5 ? 0.45 : 0.25);
    }
  }
  tex.refresh();
}

/** Свечение: круглое пятно с затуханием (для огней и бирюзовых акцентов). */
export function drawGlow(scene: Phaser.Scene, key: string, color: number, radius = 24): void {
  const size = radius * 2;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return;
  const ctx = tex.getContext();
  const g = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  g.addColorStop(0, css(color, 0.55));
  g.addColorStop(0.4, css(color, 0.18));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
}

export function drawDot(scene: Phaser.Scene, key: string, color: number, size = 1): void {
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return;
  rect(tex.getContext(), 0, 0, size, size, color);
  tex.refresh();
}
