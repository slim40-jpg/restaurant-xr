import globals from 'globals';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', 'assets/**', 'test-results/**', 'playwright-report/**'],
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.serviceworker },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-undef': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      eqeqeq: 'error',
      semi: 'error',
      'no-alert': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
    },
  },
  {
    files: ['server.mjs', 'scripts/**', 'tests/**', 'playwright.config.mjs', 'eslint.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
];
