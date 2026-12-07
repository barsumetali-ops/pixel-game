import Phaser from 'phaser';
import { DISPLAY } from './config/game';
import { RoomScene, type DebugState } from './scenes/RoomScene';
import { loadSheetImages } from './systems/assets';
import { getAudio } from './systems/audio';
import './style.css';

/** Наибольший целый масштаб, при котором 480x270 помещается в окно. */
export function integerZoom(): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth / DISPLAY.width, window.innerHeight / DISPLAY.height)));
}

// Звук включается при первом нажатии клавиши или кнопки мыши (правило браузеров).
getAudio();

declare global {
  interface Window {
    __pixelGame?: {
      game: Phaser.Game;
      state: () => DebugState | undefined;
      spawnSkeleton: (x: number, y: number, ignoreLimit?: boolean) => boolean;
      setHp: (id: string, hp: number) => void;
      setSkeletonHp: (hp: number) => void;
    };
  }
}

const room = (game: Phaser.Game) => game.scene.getScene('room') as RoomScene | null;

function start(): void {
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

  window.__pixelGame = {
    game,
    state: () => room(game)?.debugState(),
    spawnSkeleton: (x, y, ignoreLimit) => room(game)?.testSpawnSkeleton(x, y, ignoreLimit) ?? false,
    setHp: (id, hp) => room(game)?.testSetHp(id, hp),
    setSkeletonHp: (hp) => room(game)?.testSetSkeletonHp(hp),
  };
}

// Сначала декодируем встроенные картинки из /assets (без сетевых запросов), потом запускаем игру.
// Без top-level await: сборка должна работать и как обычный <script> в PLAY.html.
void loadSheetImages().then(start);
