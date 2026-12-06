import Phaser from 'phaser';
import { DISPLAY } from './config/game';
import { RoomScene, type DebugState } from './scenes/RoomScene';
import './style.css';

/** Наибольший целый масштаб, при котором 480x270 помещается в окно. */
export function integerZoom(): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth / DISPLAY.width, window.innerHeight / DISPLAY.height)));
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: DISPLAY.width,
  height: DISPLAY.height,
  backgroundColor: DISPLAY.background,
  pixelArt: true,
  roundPixels: true,
  disableContextMenu: true,
  scale: {
    mode: Phaser.Scale.NONE,
    zoom: integerZoom(),
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: { debug: false },
  },
  scene: [RoomScene],
});

window.addEventListener('resize', () => game.scale.setZoom(integerZoom()));

declare global {
  interface Window {
    __pixelGame?: { game: Phaser.Game; state: () => DebugState | undefined };
  }
}

window.__pixelGame = {
  game,
  state: () => (game.scene.getScene('room') as RoomScene | null)?.debugState(),
};
