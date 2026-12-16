import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MOUSE_CONFIG } from '@tactical/shared';
import { InputManager } from './InputManager';

/**
 * Minimal DOM stand-in (Node has EventTarget but no window/document): enough for InputManager's
 * listeners, pointer lock state and mouse events.
 */
class FakeDocument extends EventTarget {
  pointerLockElement: object | null = null;
  hidden = false;
  exitPointerLock(): void {
    this.pointerLockElement = null;
    this.dispatchEvent(new Event('pointerlockchange'));
  }
}

let doc: FakeDocument;
let clock = 0;
const element = {
  requestPointerLock: async () => {
    doc.pointerLockElement = element;
    doc.dispatchEvent(new Event('pointerlockchange'));
  },
};

const mouse = (movementX: number, movementY = 0): Event =>
  Object.assign(new Event('mousemove'), { movementX, movementY });

const lockedManager = async (): Promise<InputManager> => {
  const input = new InputManager({ now: () => clock });
  input.attach(element as unknown as HTMLElement);
  await input.requestPointerLock();
  expect(input.isLocked).toBe(true);
  return input;
};

beforeEach(() => {
  doc = new FakeDocument();
  clock = 1000;
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', doc);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InputManager mouse look', () => {
  const big = DEFAULT_MOUSE_CONFIG.maxDeltaPerEvent + 200;

  it('drops a huge delta right after the pointer gets locked (browser spike)', async () => {
    const input = await lockedManager();
    clock += DEFAULT_MOUSE_CONFIG.lockSpikeWindowMs / 2;
    doc.dispatchEvent(mouse(big));
    expect(input.consumeLookDelta()).toEqual({ dx: 0, dy: 0 });
  });

  it('keeps fast flicks later in the game (BR-001)', async () => {
    const input = await lockedManager();
    clock += 500;
    doc.dispatchEvent(mouse(big, -big));
    doc.dispatchEvent(mouse(30, 5));
    expect(input.consumeLookDelta()).toEqual({ dx: big + 30, dy: -big + 5 });
  });

  it('keeps small movements even inside the spike window', async () => {
    const input = await lockedManager();
    doc.dispatchEvent(mouse(12, -4));
    expect(input.consumeLookDelta()).toEqual({ dx: 12, dy: -4 });
  });

  it('ignores the mouse while unlocked and after detach', async () => {
    const input = await lockedManager();
    doc.exitPointerLock();
    clock += 500;
    doc.dispatchEvent(mouse(50));
    expect(input.consumeLookDelta()).toEqual({ dx: 0, dy: 0 });
    input.detach();
    doc.dispatchEvent(mouse(50));
    expect(input.consumeLookDelta()).toEqual({ dx: 0, dy: 0 });
  });
});

describe('InputManager pointer lock errors', () => {
  it('reports a refused lock through pointerlockerror, even if the request promise resolved (BR-013)', () => {
    let errors = 0;
    const input = new InputManager({ now: () => clock, onPointerLockError: () => errors++ });
    input.attach(element as unknown as HTMLElement);
    doc.dispatchEvent(new Event('pointerlockerror'));
    expect(errors).toBe(1);
    expect(input.isLocked).toBe(false);
    input.detach();
    doc.dispatchEvent(new Event('pointerlockerror'));
    expect(errors).toBe(1); // listener removed
  });
});

describe('InputManager weapon input (TASK 006)', () => {
  const button = (type: 'mousedown' | 'mouseup', which = 0): Event => Object.assign(new Event(type), { button: which });
  const key = (type: 'keydown' | 'keyup', code: string, repeat = false): Event =>
    Object.assign(new Event(type, { cancelable: true }), { code, repeat, ctrlKey: false, metaKey: false, altKey: false });

  it('left mouse button is fire: a press is one edge, holding stays active until release', async () => {
    const input = await lockedManager();
    doc.dispatchEvent(button('mousedown'));
    expect(input.sampleWeapon()).toMatchObject({ attack: true, attackPressed: true });
    expect(input.sampleWeapon()).toMatchObject({ attack: true, attackPressed: false });
    doc.dispatchEvent(button('mouseup'));
    expect(input.sampleWeapon()).toMatchObject({ attack: false, attackPressed: false });
  });

  it('right mouse button is the secondary attack (scope / heavy strike); no context menu while locked (TASK 008)', async () => {
    const input = await lockedManager();
    doc.dispatchEvent(button('mousedown', 2));
    expect(input.sampleWeapon()).toMatchObject({ attack: false, attack2: true, attack2Pressed: true });
    expect(input.sampleWeapon()).toMatchObject({ attack2: true, attack2Pressed: false });
    doc.dispatchEvent(button('mouseup', 2));
    expect(input.sampleWeapon()).toMatchObject({ attack2: false });
    const menu = new Event('contextmenu', { cancelable: true });
    doc.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    input.detach();
    const unlocked = new Event('contextmenu', { cancelable: true });
    doc.dispatchEvent(unlocked);
    expect(unlocked.defaultPrevented).toBe(false); // listener removed; the pause screen keeps the browser menu
  });

  it('a click faster than one tick still reaches the simulation as a press', async () => {
    const input = await lockedManager();
    doc.dispatchEvent(button('mousedown'));
    doc.dispatchEvent(button('mouseup'));
    expect(input.sampleWeapon()).toMatchObject({ attack: false, attackPressed: true });
  });

  it('ignores mouse buttons while unlocked (the click that locks the pointer must not shoot)', () => {
    const input = new InputManager({ now: () => clock });
    input.attach(element as unknown as HTMLElement);
    doc.dispatchEvent(button('mousedown'));
    expect(input.sampleWeapon()).toMatchObject({ attack: false, attackPressed: false });
    input.detach();
  });

  it('R reloads, digit keys select slots (the last one wins), Q is the previous weapon; repeats are ignored', async () => {
    const input = await lockedManager();
    window.dispatchEvent(key('keydown', 'KeyR'));
    window.dispatchEvent(key('keydown', 'Digit2'));
    window.dispatchEvent(key('keydown', 'Digit3'));
    expect(input.sampleWeapon()).toMatchObject({ reloadPressed: true, selectSlot: 3, lastWeaponPressed: false });
    window.dispatchEvent(key('keydown', 'KeyR', true));
    expect(input.sampleWeapon()).toMatchObject({ reloadPressed: false, selectSlot: null });
    window.dispatchEvent(key('keydown', 'KeyQ'));
    expect(input.sampleWeapon()).toMatchObject({ lastWeaponPressed: true });
    expect(input.sampleWeapon()).toMatchObject({ lastWeaponPressed: false });
    window.dispatchEvent(key('keydown', 'Digit5'));
    window.dispatchEvent(key('keydown', 'KeyG'));
    expect(input.sampleWeapon()).toMatchObject({ selectSlot: 5, dropPressed: true });
    window.dispatchEvent(key('keydown', 'KeyG', true));
    expect(input.sampleWeapon()).toMatchObject({ dropPressed: false });
  });

  it('losing the pointer lock releases held buttons and drops queued presses', async () => {
    const input = await lockedManager();
    doc.dispatchEvent(button('mousedown'));
    window.dispatchEvent(key('keydown', 'KeyR'));
    doc.exitPointerLock();
    expect(input.sampleWeapon()).toMatchObject({ attack: false, attackPressed: false, reloadPressed: false });
  });
});
