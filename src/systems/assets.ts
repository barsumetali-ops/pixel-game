import Phaser from 'phaser';
import { SHEETS, DIRECTIONS, animationFrames, animationKey, type SheetDef } from '../config/animations';
import { drawWarriorSheet } from '../graphics/placeholders';

/**
 * Картинки из /assets подхватываются при сборке (Vite). Если файла нет —
 * лист рисуется кодом. Имена файлов и раскладка кадров — в src/config/animations.ts.
 */
const ASSET_URLS = import.meta.glob('/assets/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export function assetUrl(file: string): string | undefined {
  return ASSET_URLS[`/assets/${file}`];
}

/** В preload(): ставит в очередь загрузки найденные в /assets листы. */
export function queueSheetAssets(scene: Phaser.Scene): void {
  for (const sheet of Object.values(SHEETS) as SheetDef[]) {
    const url = assetUrl(sheet.file);
    if (url) {
      scene.load.spritesheet(sheet.key, url, { frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight });
    }
  }
}

/** В create(): рисует недостающие листы и регистрирует все анимации. */
export function buildSheetsAndAnimations(scene: Phaser.Scene): void {
  for (const sheet of Object.values(SHEETS) as SheetDef[]) {
    if (!scene.textures.exists(sheet.key)) {
      if (sheet.placeholder.kind === 'warrior') drawWarriorSheet(scene, sheet);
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
