import { FlatCompat } from '@eslint/eslintrc';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: ['.next/**', 'test-results/**', 'playwright-report/**', 'node_modules/**', 'next-env.d.ts'] },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  // Provider payloads are untyped JSON, and token images come from hosts we do not control.
  { rules: { '@typescript-eslint/no-explicit-any': 'off', '@next/next/no-img-element': 'off' } },
  { files: ['**/*.cjs', 'lib/rwa-platform.js'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
];

export default config;
