import Phaser from 'phaser';
import { DISPLAY, FX, ROOM, WARRIOR } from '../config/game';
import { drawSlash } from '../graphics/placeholders';
import { PALETTE } from '../graphics/palette';

/** Визуальные эффекты: шлейф кувырка, дуга удара, осколки костей, летающая пыль. */
export class Effects {
  private readonly dust: Array<{ img: Phaser.GameObjects.Image; vx: number; vy: number; phase: number }> = [];

  constructor(private readonly scene: Phaser.Scene) {}

  /** Полупрозрачный силуэт, который тает на месте (шлейф кувырка). */
  afterimage(source: Phaser.GameObjects.Sprite, tint: number): void {
    const ghost = this.scene.add
      .image(source.x, source.y, source.texture.key, source.frame.name)
      .setOrigin(source.originX, source.originY)
      .setDepth(source.depth - 1)
      .setTint(tint)
      .setAlpha(0.55)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: WARRIOR.roll.trailFadeMs,
      onComplete: () => ghost.destroy(),
    });
  }

  /** Дуга удара цветом `color`, повёрнутая на угол `angle` (радианы), вокруг центра бойца. */
  slash(source: Phaser.GameObjects.Sprite, angle: number, color: number, reach: number = WARRIOR.attack.reach): void {
    const key = `slash-${color.toString(16)}-${reach}`;
    if (!this.scene.textures.exists(key)) drawSlash(this.scene, key, reach, WARRIOR.attack.arcDegrees, color);
    const cx = source.x;
    const cy = source.y - 10;
    const img = this.scene.add
      .image(cx, cy, key)
      .setRotation(angle)
      .setDepth(source.depth + 2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.95);
    this.scene.tweens.add({
      targets: img,
      alpha: 0,
      rotation: angle + 0.35,
      duration: WARRIOR.attack.slashFadeMs,
      onComplete: () => img.destroy(),
    });
  }

  /** Осколки костей, разлетающиеся при смерти скелета. */
  bones(source: Phaser.GameObjects.Sprite): void {
    for (let i = 0; i < 8; i++) {
      const bit = this.scene.add
        .rectangle(source.x, source.y - 12, i % 3 === 0 ? 2 : 1, 1, i % 2 ? PALETTE.bone : PALETTE.boneShade)
        .setDepth(source.depth + 1);
      const a = Math.random() * Math.PI * 2;
      const d = 6 + Math.random() * 12;
      this.scene.tweens.add({
        targets: bit,
        x: source.x + Math.cos(a) * d,
        y: source.y - 4 + Math.sin(a) * d * 0.5,
        alpha: 0,
        duration: 450 + Math.random() * 200,
        ease: 'Quad.easeOut',
        onComplete: () => bit.destroy(),
      });
    }
  }

  /** Медленно плывущие светлые пылинки над полом. */
  createDust(): void {
    const w = ROOM.walkable;
    for (let i = 0; i < FX.dustParticles; i++) {
      const img = this.scene.add
        .image(Phaser.Math.Between(w.left, w.right), Phaser.Math.Between(20, w.bottom), i % 4 === 0 ? 'dust-teal' : 'dust')
        .setAlpha(Phaser.Math.FloatBetween(0.25, 0.7))
        .setDepth(10000)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.dust.push({ img, vx: Phaser.Math.FloatBetween(-4, 4), vy: Phaser.Math.FloatBetween(-6, -2), phase: Math.random() * 6 });
    }
  }

  update(deltaMs: number, now: number): void {
    const dt = deltaMs / 1000;
    for (const p of this.dust) {
      p.img.x += (p.vx + Math.sin(now / 900 + p.phase) * 3) * dt;
      p.img.y += p.vy * dt;
      if (p.img.y < 10) {
        p.img.y = DISPLAY.height - 12;
        p.img.x = Phaser.Math.Between(ROOM.walkable.left, ROOM.walkable.right);
      }
      if (p.img.x < 0) p.img.x = DISPLAY.width;
      if (p.img.x > DISPLAY.width) p.img.x = 0;
    }
  }
}
