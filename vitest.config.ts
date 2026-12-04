import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['packages/*/src/**/*.test.ts', 'src/**/*.test.{js,ts}'],
        coverage: {
            provider: 'v8',
            include: ['packages/core/src/**/*.ts'],
            exclude: ['**/*.test.ts', '**/test-support/**', '**/typings/**'],
            reporter: ['text', 'html'],
            // Phase 2 goal: more than 70 % of the core covered.
            thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
        },
    },
});
