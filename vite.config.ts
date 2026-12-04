import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    base: './',
    publicDir: 'src/client/resources',
    plugins: [
        react(),
        VitePWA({
            // Ask before activating a new version, so a running pack is never reloaded away.
            registerType: 'prompt',
            injectRegister: false,
            manifest: {
                id: './',
                name: 'Free texture packer',
                short_name: 'Tex Packer',
                description: 'Creates sprite sheets for games and sites.',
                start_url: './',
                scope: './',
                display: 'standalone',
                theme_color: '#212121',
                background_color: '#212121',
                icons: [
                    { src: 'static/images/pwa/icon-192.png', sizes: '192x192', type: 'image/png' },
                    { src: 'static/images/pwa/icon-512.png', sizes: '512x512', type: 'image/png' },
                    {
                        src: 'static/images/pwa/maskable-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable',
                    },
                ],
            },
            workbox: {
                // Templates, translations and styles are fetched at runtime, so they are precached too.
                globPatterns: ['**/*.{html,js,css,json,csv,mst,png,gif,ico}'],
                // Runtime fetches append ?v=<timestamp> as a cache buster; the precache ignores it.
                ignoreURLParametersMatching: [/^v$/],
                navigateFallback: 'index.html',
                cleanupOutdatedCaches: true,
                // The encoders are several MB of WebAssembly each and only load when their
                // format is used; cache them on first use, so export keeps working offline.
                runtimeCaching: [
                    {
                        urlPattern: /\.wasm$/,
                        handler: 'CacheFirst',
                        options: {
                            cacheName: 'codec-wasm',
                            expiration: { maxEntries: 20 },
                        },
                    },
                ],
            },
        }),
    ],
    define: {
        PLATFORM: JSON.stringify('web'),
    },
    resolve: {
        alias: {
            platform: path.resolve(rootDir, 'src/client/platform/web'),
        },
    },
    worker: {
        // ES module workers, so the encoder worker can split each codec into its own chunk.
        format: 'es',
    },
    optimizeDeps: {
        // The codecs locate their .wasm next to their JS; pre-bundling would break those URLs.
        exclude: ['@jsquash/avif', '@jsquash/jpeg', '@jsquash/oxipng', '@jsquash/png', '@jsquash/webp', 'ktx2-encoder'],
    },
    build: {
        outDir: 'dist/web',
        emptyOutDir: true,
    },
});
