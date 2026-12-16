import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, createNonce } from './csp';

const directive = (csp: string, name: string): string => csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? '';

describe('content security policy (BR-015)', () => {
  it('scripts need the nonce: no inline scripts without it, WebAssembly allowed for Rapier', () => {
    const scripts = directive(contentSecurityPolicy('abc123', false), 'script-src');
    expect(scripts).toContain("'nonce-abc123'");
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).toContain("'wasm-unsafe-eval'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
  });

  it("'unsafe-eval' only in development", () => {
    expect(directive(contentSecurityPolicy('n', true), 'script-src')).toContain("'unsafe-eval'");
  });

  it('keeps the other restrictions', () => {
    const csp = contentSecurityPolicy('n', false);
    for (const d of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self'"]) {
      expect(csp).toContain(d);
    }
  });

  it('nonces are fresh and use only base64 characters', () => {
    const nonces = new Set(Array.from({ length: 50 }, createNonce));
    expect(nonces.size).toBe(50);
    for (const nonce of nonces) expect(nonce).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });
});
