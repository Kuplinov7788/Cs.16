/**
 * Content Security Policy with a per-request nonce (BR-015, D-032), set by `src/proxy.ts`.
 * Next.js reads the nonce from the request's CSP header and puts it on its own scripts, so no inline
 * script runs without it: script-src has no 'unsafe-inline'.
 */

/** Fresh, unpredictable nonce for one request (base64 of a random UUID: Web Crypto, no Node import). */
export const createNonce = (): string => btoa(crypto.randomUUID());

export const contentSecurityPolicy = (nonce: string, isDev: boolean): string =>
  [
    "default-src 'self'",
    // 'strict-dynamic': chunks loaded by a nonce'd Next.js script are trusted; 'self' is the fallback for
    // browsers without CSP3. 'wasm-unsafe-eval': Rapier compiles its WebAssembly module. 'unsafe-eval' only
    // in development (React rebuilds server error stacks with eval).
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ''}`,
    // Style attributes in server HTML (React style props, framer-motion, the R3F canvas wrapper) cannot
    // carry a nonce, and a nonce here would make browsers ignore 'unsafe-inline': styles stay inline-allowed.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
