/** Logical player actions. Keys are mapped to actions, never read directly by game code. */
export const CONTROL_ACTIONS = [
  'forward',
  'backward',
  'left',
  'right',
  'jump',
  'sprint',
  'crouch',
  'attack',
  'attack2',
  'reload',
  'slot1',
  'slot2',
  'slot3',
  'slot4',
  'slot5',
  'lastWeapon',
  'drop',
  'buyMenu',
  'scoreboard',
] as const;

export type ControlAction = (typeof CONTROL_ACTIONS)[number];

/**
 * Action → list of input codes: `KeyboardEvent.code` values (layout independent: WASD stays in place on
 * AZERTY etc.) or `Mouse<button>` for mouse buttons (`Mouse0` = left, `Mouse2` = right).
 */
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
  attack: Object.freeze(['Mouse0']),
  attack2: Object.freeze(['Mouse2']),
  reload: Object.freeze(['KeyR']),
  slot1: Object.freeze(['Digit1']),
  slot2: Object.freeze(['Digit2']),
  slot3: Object.freeze(['Digit3']),
  slot4: Object.freeze(['Digit4']),
  slot5: Object.freeze(['Digit5']),
  lastWeapon: Object.freeze(['KeyQ']),
  drop: Object.freeze(['KeyG']),
  buyMenu: Object.freeze(['KeyB']),
  scoreboard: Object.freeze(['Tab']),
});

/** Code for a mouse button in key bindings. */
export const mouseButtonCode = (button: number): string => `Mouse${button}`;

/** Key that releases pointer lock (pause). Handled explicitly because keyboard lock captures Escape. */
export const PAUSE_KEY_CODE = 'Escape';
