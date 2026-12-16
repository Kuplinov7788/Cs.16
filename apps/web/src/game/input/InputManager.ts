import {
  CONTROL_ACTIONS,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_MOUSE_CONFIG,
  PAUSE_KEY_CODE,
  mouseButtonCode,
  type ControlAction,
  type KeyBindings,
  type MouseConfig,
  type MovementInput,
  type WeaponInput,
  type WeaponSlot,
} from '@tactical/shared';
import type { InputSource, UiInput } from '@/game/runtime/types';

export interface InputManagerOptions {
  readonly bindings?: KeyBindings;
  readonly mouse?: MouseConfig;
  readonly onPointerLockChange?: (locked: boolean) => void;
  /** The browser refused pointer lock (some browsers report it only through this event, BR-013). */
  readonly onPointerLockError?: () => void;
  /** Clock in ms (injectable for tests). Default: `performance.now()`. */
  readonly now?: () => number;
}

/**
 * Keyboard + mouse input with Pointer Lock. React independent: attach it to a DOM element,
 * the runtime pulls input from it every frame/tick. All listeners are removed by `detach()`.
 * Input is only accepted while the pointer is locked (menus never move the player).
 */
const SLOT_BY_ACTION: Partial<Record<ControlAction, WeaponSlot>> = {
  slot1: 1,
  slot2: 2,
  slot3: 3,
  slot4: 4,
  slot5: 5,
};
const SLOT_ACTIONS = Object.keys(SLOT_BY_ACTION) as ControlAction[];
/** Actions whose press (not only hold) matters; only these are recorded as edges. */
const EDGE_ACTIONS: ReadonlySet<ControlAction> = new Set<ControlAction>(['jump', 'attack', 'attack2', 'reload', 'lastWeapon', 'drop', 'buyMenu', ...SLOT_ACTIONS]);

export class InputManager implements InputSource {
  private readonly bindings: KeyBindings;
  private readonly mouse: MouseConfig;
  private readonly codeToActions = new Map<string, ControlAction[]>();
  private readonly pressed = new Set<string>();
  private element: HTMLElement | null = null;
  private readonly now: () => number;
  private locked = false;
  private lockedAt = 0;
  /** Actions pressed since they were last sampled (edge triggers: jump, fire, reload, slots). */
  private readonly edges = new Set<ControlAction>();
  /** Latest slot key pressed since the last weapon sample. */
  private slotQueued: WeaponSlot | null = null;
  private lookDx = 0;
  private lookDy = 0;

  constructor(private readonly options: InputManagerOptions = {}) {
    this.bindings = options.bindings ?? DEFAULT_KEY_BINDINGS;
    this.mouse = options.mouse ?? DEFAULT_MOUSE_CONFIG;
    this.now = options.now ?? (() => performance.now());
    for (const action of CONTROL_ACTIONS) {
      for (const code of this.bindings[action]) {
        const list = this.codeToActions.get(code) ?? [];
        list.push(action);
        this.codeToActions.set(code, list);
      }
    }
  }

  get isLocked(): boolean {
    return this.locked;
  }

  attach(element: HTMLElement): void {
    if (this.element) this.detach();
    this.element = element;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('mouseup', this.onMouseUp);
    document.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('mouseup', this.onMouseUp);
    document.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.element && document.pointerLockElement === this.element) document.exitPointerLock();
    this.element = null;
    this.locked = false;
    this.clearState();
  }

  /**
   * Requests pointer lock (must be called from a user gesture). Tries raw (unadjusted) mouse movement
   * first and falls back to the default if the browser does not support it.
   * Resolves false if the browser refused (e.g. re-locking too soon after Escape).
   */
  async requestPointerLock(): Promise<boolean> {
    const element = this.element;
    if (!element) return false;
    try {
      await element.requestPointerLock({ unadjustedMovement: true });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotSupportedError') {
        try {
          await element.requestPointerLock();
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  }

  exitPointerLock(): void {
    if (this.element && document.pointerLockElement === this.element) document.exitPointerLock();
  }

  consumeLookDelta(): { dx: number; dy: number } {
    const delta = { dx: this.lookDx, dy: this.lookDy };
    this.lookDx = 0;
    this.lookDy = 0;
    return delta;
  }

  sampleMovement(yaw: number): MovementInput {
    const jumpPressed = this.consumeEdge('jump');
    return {
      forward: (this.isActive('forward') ? 1 : 0) - (this.isActive('backward') ? 1 : 0),
      right: (this.isActive('right') ? 1 : 0) - (this.isActive('left') ? 1 : 0),
      jump: this.isActive('jump'),
      jumpPressed,
      sprint: this.isActive('sprint'),
      crouch: this.isActive('crouch'),
      yaw,
    };
  }

  sampleWeapon(): WeaponInput {
    const selectSlot = this.slotQueued;
    this.slotQueued = null;
    for (const slotAction of SLOT_ACTIONS) this.edges.delete(slotAction);
    return {
      attack: this.isActive('attack'),
      attackPressed: this.consumeEdge('attack'),
      attack2: this.isActive('attack2'),
      attack2Pressed: this.consumeEdge('attack2'),
      reloadPressed: this.consumeEdge('reload'),
      selectSlot,
      lastWeaponPressed: this.consumeEdge('lastWeapon'),
      dropPressed: this.consumeEdge('drop'),
    };
  }

  /** The buy menu key (pressed since the last sample) and the scoreboard key (held), D-037. */
  sampleUi(): UiInput {
    return { buyMenuPressed: this.consumeEdge('buyMenu'), scoreboard: this.isActive('scoreboard') };
  }

  private consumeEdge(action: ControlAction): boolean {
    return this.edges.delete(action);
  }

  /** Registers a press of `code` (keyboard or mouse button) for the actions bound to it. */
  private press(code: string, actions: readonly ControlAction[]): void {
    if (!this.pressed.has(code)) {
      for (const action of actions) {
        if (!EDGE_ACTIONS.has(action)) continue;
        this.edges.add(action);
        const slot = SLOT_BY_ACTION[action];
        if (slot !== undefined) this.slotQueued = slot;
      }
    }
    this.pressed.add(code);
  }

  private isActive(action: ControlAction): boolean {
    return this.bindings[action].some((code) => this.pressed.has(code));
  }

  private clearState(): void {
    this.pressed.clear();
    this.edges.clear();
    this.slotQueued = null;
    this.lookDx = 0;
    this.lookDy = 0;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.locked) return;
    if (event.code === PAUSE_KEY_CODE) {
      // With fullscreen keyboard lock the browser forwards Escape instead of releasing the pointer.
      this.exitPointerLock();
      return;
    }
    const actions = this.codeToActions.get(event.code);
    if (!actions) return;
    event.preventDefault(); // Space must not scroll, arrows must not move the page
    if (event.repeat) {
      this.pressed.add(event.code);
      return;
    }
    this.press(event.code, actions);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    // Always release, even when unlocked, so keys never get stuck.
    this.pressed.delete(event.code);
    if (this.locked && this.codeToActions.has(event.code)) event.preventDefault();
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    if (!this.locked) return;
    const { maxDeltaPerEvent: max, lockSpikeWindowMs } = this.mouse;
    const isSpike = Math.abs(event.movementX) > max || Math.abs(event.movementY) > max;
    // Only right after locking: a huge delta later is a real flick (BR-001).
    if (isSpike && this.now() - this.lockedAt < lockSpikeWindowMs) return;
    this.lookDx += event.movementX;
    this.lookDy += event.movementY;
  };

  private readonly onMouseDown = (event: MouseEvent): void => {
    if (!this.locked) return; // the click that requests pointer lock never fires
    const code = mouseButtonCode(event.button);
    const actions = this.codeToActions.get(code);
    if (!actions) return;
    event.preventDefault();
    this.press(code, actions);
  };

  /** The right button is the scope: no context menu while playing (the menu still works on the pause screen). */
  private readonly onContextMenu = (event: MouseEvent): void => {
    if (this.locked) event.preventDefault();
  };

  private readonly onMouseUp = (event: MouseEvent): void => {
    this.pressed.delete(mouseButtonCode(event.button)); // always release, like keys
  };

  private readonly onPointerLockChange = (): void => {
    const locked = this.element !== null && document.pointerLockElement === this.element;
    if (locked === this.locked) return;
    this.locked = locked;
    if (locked) this.lockedAt = this.now();
    this.clearState();
    this.options.onPointerLockChange?.(locked);
  };

  private readonly onPointerLockError = (): void => {
    this.options.onPointerLockError?.();
  };

  private readonly onBlur = (): void => {
    this.clearState();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.clearState();
  };
}
