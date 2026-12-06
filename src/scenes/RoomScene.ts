import Phaser from 'phaser';
import { CONTROLS, ROOM, DISPLAY } from '../config/game';
import { buildSheetsAndAnimations, queueSheetAssets } from '../systems/assets';
import { DebugOverlay } from '../systems/debug';
import { Effects } from '../systems/effects';
import { InputSystem, collectBlockedCodes } from '../systems/input';
import { Spawner } from '../systems/spawn';
import type { Warrior } from '../entities/Warrior';
import { drawDot, drawGlow, drawPillar, drawRoom, drawShadow } from '../graphics/placeholders';
import { PALETTE } from '../graphics/palette';

export interface DebugState {
  debugOverlay: boolean;
  players: Array<{ id: string; x: number; y: number; facing: string; rolling: boolean; invulnerable: boolean; anim: string }>;
  toast: string;
}

/** Единственная комната прототипа. */
export class RoomScene extends Phaser.Scene {
  private input2!: InputSystem;
  private spawner!: Spawner;
  private effects!: Effects;
  private debug!: DebugOverlay;
  private pillars!: Phaser.Physics.Arcade.StaticGroup;
  private toast!: Phaser.GameObjects.Text;
  private markers = new Map<Warrior, Phaser.GameObjects.Image>();

  constructor() {
    super('room');
  }

  preload(): void {
    queueSheetAssets(this);
  }

  create(): void {
    this.markers.clear();
    this.ensureTextures();
    buildSheetsAndAnimations(this);

    const w = ROOM.walkable;
    this.physics.world.setBounds(w.left, w.top, w.right - w.left, w.bottom - w.top);
    this.add.image(0, 0, 'room').setOrigin(0, 0).setDepth(-10000);
    for (const lx of [72, 176, 304, 408]) {
      this.add.image(lx, 23, 'glow-teal').setBlendMode(Phaser.BlendModes.ADD).setDepth(-9000);
    }
    this.add.image(DISPLAY.width / 2, 160, 'glow-teal-big').setBlendMode(Phaser.BlendModes.ADD).setDepth(-9000).setAlpha(0.5).setScale(1, 0.55);

    this.pillars = this.physics.add.staticGroup();
    for (const p of ROOM.pillars) {
      const img = this.add.image(p.x, p.y, 'pillar').setOrigin(0.5, 1).setDepth(p.y);
      this.add.image(p.x, p.y - 26, 'glow-teal').setBlendMode(Phaser.BlendModes.ADD).setDepth(p.y + 1).setScale(0.5);
      void img;
      const zone = this.add.zone(p.x, p.y - 5, 18, 8);
      this.physics.add.existing(zone, true);
      this.pillars.add(zone);
    }

    this.input2 = new InputSystem(window, collectBlockedCodes(CONTROLS));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input2.destroy());
    this.effects = new Effects(this);
    this.effects.createDust();
    this.spawner = new Spawner(this, this.input2, this.effects, (warrior) => {
      this.physics.add.collider(warrior, this.pillars);
      for (const other of this.spawner.players) {
        if (other !== warrior) this.physics.add.collider(warrior, other);
      }
      const marker = this.add
        .image(warrior.x, warrior.y - 30, 'marker-' + warrior.id)
        .setDepth(15000);
      this.markers.set(warrior, marker);
      warrior.once(Phaser.GameObjects.Events.DESTROY, () => {
        marker.destroy();
        this.markers.delete(warrior);
      });
    });
    this.spawner.spawnPlayer1();
    this.debug = new DebugOverlay(this, this.input2);

    const hud = { fontFamily: 'monospace', fontSize: '8px', color: '#9fa8d8' };
    this.add.text(16, DISPLAY.height - 11, 'Enter: 2-й игрок   1: скелет   2: отладка   3: заново', hud).setDepth(15000);
    this.toast = this.add
      .text(DISPLAY.width / 2, 60, '', { ...hud, color: '#ffffff', backgroundColor: '#0b0a16cc' })
      .setOrigin(0.5, 0)
      .setPadding(3, 1, 3, 1)
      .setDepth(20002)
      .setVisible(false);
  }

  private ensureTextures(): void {
    const t = this.textures;
    if (!t.exists('room')) drawRoom(this, 'room');
    if (!t.exists('pillar')) drawPillar(this, 'pillar');
    if (!t.exists('shadow')) drawShadow(this, 'shadow');
    if (!t.exists('glow-teal')) drawGlow(this, 'glow-teal', PALETTE.teal, 20);
    if (!t.exists('glow-teal-big')) drawGlow(this, 'glow-teal-big', PALETTE.teal, 70);
    if (!t.exists('dust')) drawDot(this, 'dust', 0xbfc8ff);
    if (!t.exists('dust-teal')) drawDot(this, 'dust-teal', PALETTE.teal);
    if (!t.exists('marker-p1')) this.drawMarker('marker-p1', 0x5fd8ff);
    if (!t.exists('marker-p2')) this.drawMarker('marker-p2', 0xff6fb5);
  }

  /** Маленькая стрелка над головой игрока его цветом. */
  private drawMarker(key: string, color: number): void {
    const g = this.make.graphics({}, false);
    g.fillStyle(PALETTE.outline).fillRect(0, 0, 7, 2).fillRect(1, 2, 5, 1).fillRect(2, 3, 3, 1).fillRect(3, 4, 1, 1);
    g.fillStyle(color).fillRect(1, 0, 5, 1).fillRect(2, 1, 3, 1).fillRect(3, 2, 1, 1);
    g.generateTexture(key, 7, 5);
    g.destroy();
  }

  private showToast(message: string): void {
    this.toast.setText(message).setVisible(true);
    this.time.removeAllEvents();
    this.time.delayedCall(1500, () => this.toast.setVisible(false));
  }

  update(time: number, delta: number): void {
    const input = this.input2;
    input.beginFrame();

    if (input.justPressed(CONTROLS.debug.restart)) {
      this.scene.restart();
      return;
    }
    if (input.justPressed(CONTROLS.debug.toggleOverlay)) this.debug.toggle();
    if (input.justPressed(CONTROLS.debug.spawnSkeleton)) this.showToast('Скелет появится на этапе 2');
    if (input.justPressed(CONTROLS.togglePlayer2)) this.spawner.togglePlayer2();

    for (const p of this.spawner.players) p.updateFighter(time, delta);
    for (const [w, m] of this.markers) m.setPosition(Math.round(w.x), Math.round(w.y - 30));
    this.effects.update(delta, time);
    this.debug.update(time, this.spawner.players, this.pillars.getChildren().map((c) => (c as Phaser.GameObjects.Zone).body as Phaser.Physics.Arcade.StaticBody));
  }

  /** Состояние для автотестов (e2e) и отладки из консоли. */
  debugState(): DebugState {
    const now = this.time.now;
    return {
      debugOverlay: this.debug.visible,
      toast: this.toast.visible ? this.toast.text : '',
      players: this.spawner.players.map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        facing: p.facing,
        rolling: p.roll.isRolling(),
        invulnerable: p.isInvulnerable(now),
        anim: p.anims.currentAnim?.key ?? '',
      })),
    };
  }
}
