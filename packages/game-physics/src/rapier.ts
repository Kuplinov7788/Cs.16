import RAPIER from '@dimforge/rapier3d-compat';

export type RapierModule = typeof RAPIER;

let initPromise: Promise<RapierModule> | null = null;

/**
 * Initialises the Rapier WASM module once (idempotent, safe to call concurrently).
 * Works in the browser and in Node.js (the `-compat` build inlines the WASM binary).
 * A failed initialisation can be retried.
 */
export const initPhysics = (): Promise<RapierModule> => {
  if (!initPromise) {
    initPromise = RAPIER.init().then(
      () => RAPIER,
      (error: unknown) => {
        initPromise = null;
        throw error;
      },
    );
  }
  return initPromise;
};
