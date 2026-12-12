import js from '@eslint/js';
import globals from 'globals';

export default [
    {
        ignores: ['pages/**', 'release/**', '.vite/**', 'node_modules/**', 'sources/data/**'],
    },
    js.configs.recommended,
    {
        files: ['sources/**/*.js'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: { ...globals.browser },
        },
    },
    {
        files: ['scripts/**/*.mjs', 'tests/**/*.js', '*.js', '*.mjs'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: { ...globals.node },
        },
    },
];
