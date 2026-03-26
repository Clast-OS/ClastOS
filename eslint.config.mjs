import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ['src/renderer/**/*.{ts,tsx}'],
        rules: {
            // Ban bare useXxxStore() calls without selectors.
            // Every Zustand store hook must receive a selector to prevent
            // unnecessary re-renders that break interactive flows (drag-drop, resize).
            'no-restricted-syntax': [
                'error',
                {
                    selector: 'CallExpression[callee.name=/^use\\w*Store$/][arguments.length=0]',
                    message:
                        'Always pass a selector to Zustand store hooks. Use useXxxStore((s) => s.field) or useXxxStore(useShallow((s) => ({ ... }))). See AGENTS.md.',
                },
            ],
            // Relax rules that conflict with the existing codebase
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_|^err' }],
            'no-useless-assignment': 'off',
        },
    },
    {
        ignores: ['dist/**', 'node_modules/**', '*.config.*'],
    },
);
