// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'uploads/**',
      'data/**',
      'prisma/migrations/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Shared rules for all TypeScript
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'warn',
        // allow `typeof import('...')` — used by tests that must set env before loading modules
        { fixStyle: 'inline-type-imports', disallowTypeAnnotations: false },
      ],
      // allow `declare global { namespace Express { ... } }` augmentation
      '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
    },
  },

  // Node: API, shared package, Prisma seed, scripts, config files
  {
    files: [
      'apps/api/**/*.ts',
      'packages/shared/**/*.ts',
      'prisma/**/*.ts',
      'scripts/**/*.ts',
      '**/*.config.{js,cjs,ts}',
    ],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { globals: globals.node, sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },

  // Browser: React web app
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Existing code resets state in effects; surface it without failing lint.
      'react-hooks/set-state-in-effect': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  // Browser: classic scripts served as-is from apps/web/public
  {
    files: ['apps/web/public/**/*.js'],
    languageOptions: { globals: globals.browser, sourceType: 'script' },
  },

  // Must be last: turns off rules that conflict with Prettier
  prettier,
);
