/** Logical player actions. Keys are mapped to actions, never read directly by game code. */
export const CONTROL_ACTIONS = ['forward', 'backward', 'left', 'right', 'jump', 'sprint', 'crouch'] as const;

export type ControlAction = (typeof CONTROL_ACTIONS)[number];

/** Action → list of `KeyboardEvent.code` values (layout independent: WASD stays in place on AZERTY etc.). */
export type KeyBindings = Readonly<Record<ControlAction, readonly string[]>>;

export const DEFAULT_KEY_BINDINGS: KeyBindings = Object.freeze({
  forward: Object.freeze(['KeyW', 'ArrowUp']),
  backward: Object.freeze(['KeyS', 'ArrowDown']),
  left: Object.freeze(['KeyA', 'ArrowLeft']),
  right: Object.freeze(['KeyD', 'ArrowRight']),
  jump: Object.freeze(['Space']),
  sprint: Object.freeze(['ShiftLeft', 'ShiftRight']),
  // KeyC is an alternative: Ctrl+W cannot be blocked by web pages outside fullscreen keyboard lock (D-010).
  crouch: Object.freeze(['ControlLeft', 'ControlRight', 'KeyC']),
});

/** Key that releases pointer lock (pause). Handled explicitly because keyboard lock captures Escape. */
export const PAUSE_KEY_CODE = 'Escape';
