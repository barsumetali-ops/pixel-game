import Phaser from 'phaser';
import { animationKey, type Direction, type SheetDef } from '../config/animations';
import { boxInWorld, type BoxDef } from '../systems/hitboxes';

export interface FighterStats {
  maxHp: number;
  body: BoxDef;
  hurtbox: BoxDef;
}

/** Высота «ног» в кадре 32x32: точка (x, y) бойца — там, где он стоит. */
const FEET_Y = 29;

/**
 * Общая основа бойца: спрайт с физическим телом у ног, тень, направление взгляда,
 * здоровье, неуязвимость и хитбоксы. На ней построен Воин, позже — Скелет и другие классы.
 */
export abstract class Fighter extends Phaser.Physics.Arcade.Sprite {
  facing: Direction = 'down';
  hp: number;
  readonly shadow: Phaser.GameObjects.Image;
  declare body: Phaser.Physics.Arcade.Body;
  private currentAnim = '';

  protected constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly sheet: SheetDef,
    readonly stats: FighterStats,
  ) {
    super(scene, x, y, sheet.key, 0);
    this.hp = stats.maxHp;
    this.setOrigin(0.5, FEET_Y / sheet.frameHeight);
    this.shadow = scene.add.image(x, y, 'shadow').setOrigin(0.5, 0.5);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.body.setSize(stats.body.width, stats.body.height, false);
    this.body.setOffset(stats.body.offsetX, stats.body.offsetY);
    this.body.setCollideWorldBounds(true);
  }

  get isAlive(): boolean {
    return this.hp > 0;
  }

  /** Неуязвим ли боец сейчас (кувырок, контратака…). */
  abstract isInvulnerable(now: number): boolean;

  abstract updateFighter(now: number, deltaMs: number): void;

  /** Нанести урон. Возвращает true, если урон прошёл. */
  takeDamage(amount: number, now: number): boolean {
    if (!this.isAlive || this.isInvulnerable(now)) return false;
    this.hp = Math.max(0, this.hp - amount);
    return true;
  }

  hurtbox(): Phaser.Geom.Rectangle {
    return boxInWorld(this, this.stats.hurtbox);
  }

  playAnimation(name: string, restart = false): void {
    const key = animationKey(this.sheet.key, name, this.facing);
    if (key === this.currentAnim && !restart) return;
    this.currentAnim = key;
    this.anims.play(key, true);
  }

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.shadow.setPosition(Math.round(this.x), Math.round(this.y));
    this.setDepth(this.y);
    this.shadow.setDepth(this.y - 1000);
  }

  destroy(fromScene?: boolean): void {
    this.shadow.destroy();
    super.destroy(fromScene);
  }
}
