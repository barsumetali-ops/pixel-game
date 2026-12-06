import Phaser from 'phaser';
import { DIRECTIONS, type Direction, type SheetDef } from '../config/animations';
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
function drawWarriorStanding(ctx: Ctx, ox: number, oy: number, dir: Direction, step: number, bob: number, c: WarriorColors) {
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
  if (dir === 'down') {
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
function drawWarriorRoll(ctx: Ctx, ox: number, oy: number, dir: Direction, frame: number, c: WarriorColors) {
  const P = PALETTE;
  const cx = ox + 16;
  const cy = oy + 22;
  const r = 7;
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d = x * x + y * y;
      if (d > r * r + 2) continue;
      // вращение «полосы» плаща
      const angle = (frame * Math.PI) / 2 + (dir === 'left' || dir === 'up' ? -1 : 1) * 0.0;
      const ax = Math.cos(angle) * x + Math.sin(angle) * y;
      let color: number = P.armorMid;
      if (ax > 2) color = c.accentDark;
      else if (ax < -3) color = P.armorLight;
      if (d < 6) color = P.armorDark;
      rect(ctx, cx + x, cy + y, 1, 1, color);
    }
  }
  // гребень шлема бежит по окружности
  const a = (frame * Math.PI) / 2 + (dir === 'right' || dir === 'down' ? 0 : Math.PI);
  rect(ctx, Math.round(cx + Math.cos(a) * 6) - 1, Math.round(cy + Math.sin(a) * 6) - 1, 2, 2, c.accent);
}

export function drawWarriorSheet(scene: Phaser.Scene, sheet: SheetDef): void {
  const { frameWidth: fw, frameHeight: fh, columns } = sheet;
  const tex = scene.textures.createCanvas(sheet.key, fw * columns, fh * DIRECTIONS.length);
  if (!tex) throw new Error(`Не удалось создать текстуру ${sheet.key}`);
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  const colors = sheet.placeholder;
  const anims = sheet.animations;
  const drawCell = (dir: Direction, col: number, row: number) => {
    const ox = col * fw;
    const oy = row * fh;
    const idle = anims.idle;
    const walk = anims.walk;
    const roll = anims.roll;
    if (idle && col >= idle.start && col < idle.start + idle.frames) {
      drawWarriorStanding(ctx, ox, oy, dir, 0, col - idle.start, colors);
    } else if (walk && col >= walk.start && col < walk.start + walk.frames) {
      const i = col - walk.start;
      drawWarriorStanding(ctx, ox, oy, dir, [1, 0, -1, 0][i % 4], i % 2 === 1 ? 1 : 0, colors);
    } else if (roll && col >= roll.start && col < roll.start + roll.frames) {
      drawWarriorRoll(ctx, ox, oy, dir, col - roll.start, colors);
    }
    outline(ctx, ox, oy, fw, fh, PALETTE.outline);
  };
  DIRECTIONS.forEach((dir, row) => {
    for (let col = 0; col < columns; col++) {
      if (dir === 'right') continue;
      drawCell(dir, col, row);
    }
  });
  // «вправо» — зеркальное «влево», чтобы силуэты совпадали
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
