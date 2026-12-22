import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['node_modules', 'dist', 'dist-electron', 'out', 'coverage', 'scripts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      eqeqeq: 'error',
      'no-case-declarations': 'error',
      'no-empty': 'error',
      'require-atomic-updates': 'error',
      'no-throw-literal': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'max-lines': ['error', { max: 290, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Layer boundary: domain is pure (no IO, no other layers, no Electron/SQLite).
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '**/application/**',
            '**/infrastructure/**',
            '**/renderer/**',
            '**/main/**',
            '**/preload/**',
            'electron',
            'better-sqlite3',
            'node:*',
          ],
        },
      ],
      'no-restricted-globals': ['error', 'process', 'require'],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Domain must be deterministic.' },
        { object: 'Date', property: 'now', message: 'Inject the clock instead.' },
      ],
    },
  },
  {
    // Application layer talks to ports, never directly to SQLite/Electron/Renderer.
    files: ['src/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '**/infrastructure/**',
            '**/renderer/**',
            '**/main/**',
            '**/preload/**',
            'electron',
            'better-sqlite3',
          ],
        },
      ],
    },
  },
  {
    // Renderer (React) never imports infrastructure or main process directly; only domain and shared application types/preload API.
    files: ['src/renderer/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '**/infrastructure/**',
            '**/main/**',
            'electron',
            'better-sqlite3',
            'node:*',
          ],
        },
      ],
    },
  },
);
