import type { PlayerBindings } from '../config/game';
import { normalize, type Vec2 } from '../utils/vector';

/**
 * Ввод по KeyboardEvent.code и кнопкам мыши ('Mouse0', 'Mouse2').
 * Не зависит от раскладки: KeyW остаётся KeyW и при русской раскладке («Ц»).
 */
export class InputSystem {
  private readonly down = new Set<string>();
  private readonly pressedThisFrame = new Set<string>();
  private readonly queued = new Set<string>();
  /** Курсор в координатах страницы (для прицела игрока 2 на этапе 2). */
  pointer = { clientX: 0, clientY: 0 };
  private readonly cleanup: Array<() => void> = [];

  constructor(target: Window = window, private readonly blockedCodes: ReadonlySet<string> = new Set()) {
    const on = <K extends keyof WindowEventMap>(
      type: K,
      handler: (e: WindowEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ) => {
      target.addEventListener(type, handler, options);
      this.cleanup.push(() => target.removeEventListener(type, handler, options));
    };

    on('keydown', (e) => {
      if (this.blockedCodes.has(e.code)) e.preventDefault();
      if (!e.repeat) this.press(e.code);
    });
    on('keyup', (e) => {
      if (this.blockedCodes.has(e.code)) e.preventDefault();
      this.release(e.code);
    });
    on('mousedown', (e) => {
      e.preventDefault();
      this.press(`Mouse${e.button}`);
    });
    on('mouseup', (e) => this.release(`Mouse${e.button}`));
    on('mousemove', (e) => {
      this.pointer = { clientX: e.clientX, clientY: e.clientY };
    });
    on('contextmenu', (e) => e.preventDefault());
    on('wheel', (e) => e.preventDefault(), { passive: false });
    on('blur', () => this.releaseAll());
  }

  press(code: string): void {
    if (!this.down.has(code)) this.queued.add(code);
    this.down.add(code);
  }

  release(code: string): void {
    this.down.delete(code);
  }

  releaseAll(): void {
    this.down.clear();
  }

  /** Вызывается раз в кадр до чтения ввода: «только что нажатые» за этот кадр. */
  beginFrame(): void {
    this.pressedThisFrame.clear();
    for (const code of this.queued) this.pressedThisFrame.add(code);
    this.queued.clear();
  }

  isDown(codes: readonly string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  justPressed(codes: readonly string[]): boolean {
    return codes.some((c) => this.pressedThisFrame.has(c));
  }

  heldCodes(): string[] {
    return [...this.down];
  }

  moveVector(b: PlayerBindings): Vec2 {
    return moveVectorFrom((codes) => this.isDown(codes), b);
  }

  destroy(): void {
    this.cleanup.forEach((fn) => fn());
    this.cleanup.length = 0;
  }
}

/** Вектор движения по зажатым клавишам: противоположные гасят друг друга, диагональ нормализуется. */
export function moveVectorFrom(isDown: (codes: readonly string[]) => boolean, b: PlayerBindings): Vec2 {
  const x = (isDown(b.right) ? 1 : 0) - (isDown(b.left) ? 1 : 0);
  const y = (isDown(b.down) ? 1 : 0) - (isDown(b.up) ? 1 : 0);
  return normalize({ x, y });
}

/** Все клавиши из конфига, для которых браузер не должен делать своё (прокрутка, быстрый поиск). */
export function collectBlockedCodes(groups: unknown): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === 'string') {
      if (!v.startsWith('Mouse')) out.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(groups);
  return out;
}
