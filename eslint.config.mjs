import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

// eslint-config-next 16 ships native flat configs. Wrapping them in FlatCompat
// (the old `compat.extends('next/...')` form) crashes with "Converting circular
// structure to JSON", so they are spread in directly.
const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-empty-object-type': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          args: 'after-used',
          ignoreRestSiblings: false,
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^(_|ignore)',
        },
      ],
    },
  },
  {
    // `declare global { var x }` is the only way to type a global; `let`/`const` do not work there.
    files: ['**/*.d.ts'],
    rules: { 'no-var': 'off' },
  },
  {
    // Payload's `migrate:create` template always emits `{ db, payload, req }` in up/down signatures.
    files: ['src/migrations/**/*.ts'],
    rules: { '@typescript-eslint/no-unused-vars': 'off' },
  },
  {
    ignores: ['.next/', 'src/payload-types.ts'],
  },
]

export default eslintConfig
