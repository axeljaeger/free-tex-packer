import { defineConfig } from 'vite';

/**
 * Bundles the CLI with the core and the codecs into one ES module for Node.
 * The npm packages they use stay external: the codecs load their WebAssembly
 * from `node_modules`.
 */
export default defineConfig({
    build: {
        ssr: 'src/cli.ts',
        outDir: 'dist',
        emptyOutDir: true,
        target: 'node20',
        rolldownOptions: {
            output: {
                entryFileNames: 'cli.js',
                banner: '#!/usr/bin/env node',
            },
        },
    },
    ssr: {
        noExternal: ['@free-tex-packer/core', '@free-tex-packer/codecs'],
    },
});
