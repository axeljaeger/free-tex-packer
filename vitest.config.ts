import path from 'node:path';

import { defineConfig } from 'vitest/config';

export default defineConfig({
    resolve: {
        alias: { platform: path.resolve(import.meta.dirname, 'src/client/platform/web') },
    },
    test: {
        include: ['packages/*/src/**/*.test.ts', 'src/**/*.test.{js,ts}'],
        coverage: {
            provider: 'v8',
            // The core, the CLI, and the app's logic outside React and the workers; the UI is covered by the e2e tests.
            include: [
                'packages/core/src/**/*.ts',
                // The CLI without its entry point, which only wires up the process.
                'packages/cli/src/**/*.ts',
                'src/client/store/**/*.ts',
                'src/client/app/**/*.ts',
                'src/client/packer/packSheets.ts',
                'src/client/utils/{I18,Storage}.ts',
            ],
            exclude: ['**/*.test.ts', '**/test-support/**', '**/typings/**', 'packages/cli/src/cli.ts'],
            reporter: ['text', 'html'],
            // At least 70 % overall, and for the app's logic on its own.
            thresholds: {
                lines: 70,
                functions: 70,
                branches: 70,
                statements: 70,
                'src/client/**': { lines: 70, functions: 70, branches: 60, statements: 70 },
            },
        },
    },
});
