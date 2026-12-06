import Phaser from 'phaser';
import { SHEETS, DIRECTIONS, animationFrames, animationKey, type SheetDef } from '../config/animations';
import { drawSkeletonSheet, drawWarriorSheet } from '../graphics/placeholders';

/**
 * Картинки из /assets встраиваются в сборку как data:-строки (?inline), поэтому игра
 * ничего не скачивает во время работы и открывается даже с диска (file://).
 * Если файла нет — лист рисуется кодом. Имена файлов и раскладка кадров — в src/config/animations.ts.
 */
const IMAGE_FILES = import.meta.glob('/assets/*.png', {
  eager: true,
  query: '?inline',
  import: 'default',
}) as Record<string, string>;

export function assetUrl(file: string): string | undefined {
  return IMAGE_FILES[`/assets/${file}`];
}

const loaded = new Map<string, HTMLImageElement>();

/** До запуска игры: декодирует встроенные картинки листов (без сетевых запросов). */
export function loadSheetImages(): Promise<void> {
  const jobs = (Object.values(SHEETS) as SheetDef[]).map((sheet) => {
    const url = assetUrl(sheet.file);
    if (!url) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        loaded.set(sheet.key, img);
        resolve();
      };
      img.onerror = () => {
        console.warn(`Не удалось прочитать ${sheet.file}, рисую временную графику`);
        resolve();
      };
      img.src = url;
    });
  });
  return Promise.all(jobs).then(() => undefined);
}

/** В create(): добавляет листы (картинка из /assets или рисунок кодом) и регистрирует все анимации. */
export function buildSheetsAndAnimations(scene: Phaser.Scene): void {
  for (const sheet of Object.values(SHEETS) as SheetDef[]) {
    if (!scene.textures.exists(sheet.key)) {
      const img = loaded.get(sheet.key);
      if (img) {
        scene.textures.addSpriteSheet(sheet.key, img, { frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight });
      } else if (sheet.placeholder.kind === 'warrior') {
        drawWarriorSheet(scene, sheet);
      } else {
        drawSkeletonSheet(scene, sheet);
      }
    }
    for (const [name, anim] of Object.entries(sheet.animations)) {
      for (const dir of DIRECTIONS) {
        const key = animationKey(sheet.key, name, dir);
        if (scene.anims.exists(key)) continue;
        scene.anims.create({
          key,
          frames: scene.anims.generateFrameNumbers(sheet.key, { frames: animationFrames(sheet, anim, dir) }),
          frameRate: anim.frameRate,
          repeat: anim.repeat,
        });
      }
    }
  }
}

/** Сколько листов взято из /assets (для отладки). */
export function sheetsFromAssets(): string[] {
  return [...loaded.keys()];
}
