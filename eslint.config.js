import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    rules: {
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-unused-vars': ['error', {args: 'none', caughtErrors: 'none', ignoreRestSiblings: true}]
    }
  },
  {files: ['js/*.js'], languageOptions: {sourceType: 'script', globals: {...globals.browser, PL: 'readonly'}}},
  {files: ['sw.js'], languageOptions: {sourceType: 'script', globals: globals.serviceworker}},
  {files: ['tests/*.mjs', 'tools/*.mjs'], languageOptions: {globals: {...globals.node, ...globals.browser, PL: 'readonly'}}}
];
