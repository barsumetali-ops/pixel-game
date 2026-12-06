import Phaser from 'phaser';

export interface BoxDef {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

/** Прямоугольник в мировых координатах по смещению от левого верхнего угла кадра. */
export function boxInWorld(sprite: Phaser.GameObjects.Sprite, box: BoxDef): Phaser.Geom.Rectangle {
  const left = sprite.x - sprite.displayOriginX;
  const top = sprite.y - sprite.displayOriginY;
  return new Phaser.Geom.Rectangle(left + box.offsetX, top + box.offsetY, box.width, box.height);
}

export function overlaps(a: Phaser.Geom.Rectangle, b: Phaser.Geom.Rectangle): boolean {
  return Phaser.Geom.Intersects.RectangleToRectangle(a, b);
}

export { angleDiff, autoAim, inArc, type Point } from '../utils/geometry';
