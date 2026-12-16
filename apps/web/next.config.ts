import type { NextConfig } from 'next';

// The Content Security Policy is set per request with a nonce in src/proxy.ts (BR-015, D-032).
const securityHeaders = [
  // Ignored by browsers over plain HTTP; takes effect once the site is served over HTTPS.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Workspace packages are published as TypeScript source (exports → src/index.ts).
  transpilePackages: ['@tactical/shared', '@tactical/game-logic', '@tactical/game-physics'],
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }];
  },
};

export default nextConfig;
