import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'pgdata/**',
      'apps/api/.wrangler/**',
      'apps/api/drizzle/**',
      'apps/api/tee.js',
      '.wrangler/**',
    ],
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  }
);
