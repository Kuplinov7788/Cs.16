import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

/**
 * Lint for everything outside the Next.js app (BR-016): the shared packages, Node scripts and the e2e
 * smoke test. apps/web/src has its own config (eslint-config-next); run both with `npm run lint`.
 */
export default defineConfig([
  globalIgnores(['**/node_modules/**', 'apps/web/src/**', 'apps/web/.next/**', 'artifacts/**']),
  {
    files: ['packages/**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['scripts/**/*.mjs', 'apps/web/e2e/**/*.mjs'],
    extends: [js.configs.recommended],
    // e2e callbacks passed to page.evaluate run in the browser.
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
]);
