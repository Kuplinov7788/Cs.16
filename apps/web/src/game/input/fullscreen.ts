interface KeyboardLockApi {
  lock?: (keyCodes?: string[]) => Promise<void>;
  unlock?: () => void;
}

const keyboardApi = (): KeyboardLockApi | undefined =>
  (navigator as Navigator & { keyboard?: KeyboardLockApi }).keyboard;

export const isFullscreenSupported = (): boolean =>
  typeof document !== 'undefined' && document.fullscreenEnabled === true;

/**
 * Enters fullscreen and, where supported (Chromium), locks the keyboard so browser shortcuts such as
 * Ctrl+W reach the game instead of closing the tab (D-010). Must be called from a user gesture.
 */
export const enterFullscreenWithKeyboardLock = async (
  element: HTMLElement,
): Promise<{ fullscreen: boolean; keyboardLocked: boolean }> => {
  try {
    if (!document.fullscreenElement) await element.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    return { fullscreen: false, keyboardLocked: false };
  }
  const keyboard = keyboardApi();
  if (!keyboard?.lock) return { fullscreen: true, keyboardLocked: false };
  try {
    await keyboard.lock();
    return { fullscreen: true, keyboardLocked: true };
  } catch {
    return { fullscreen: true, keyboardLocked: false };
  }
};
