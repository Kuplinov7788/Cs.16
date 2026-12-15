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
