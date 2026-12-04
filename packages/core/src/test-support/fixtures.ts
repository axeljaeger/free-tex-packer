import { readFileSync } from 'node:fs';

import type { AppInfo, ExportOptions } from '../exporters/types';
import type { SpriteRect } from '../types';

/** Fixed app info, so snapshots do not change with every release. */
export const TEST_APP_INFO: AppInfo = {
    displayName: 'Free texture packer',
    version: '0.0.0-test',
    url: 'https://example.test/free-tex-packer/',
};

/**
 * A small packed sheet that covers what templates branch on: a plain sprite,
 * a trimmed one, a rotated one, a name with characters that need escaping,
 * a sprite in a folder, and a clone of an identical image.
 */
export function sampleSheet(): SpriteRect<null>[] {
    return [
        {
            name: 'hero/idle',
            file: 'hero/idle.png',
            image: null,
            frame: { x: 1, y: 1, w: 32, h: 48 },
            spriteSourceSize: { x: 0, y: 0, w: 32, h: 48 },
            sourceSize: { w: 32, h: 48 },
            rotated: false,
            trimmed: false,
        },
        {
            name: 'hero/run_01',
            file: 'hero/run_01.png',
            image: null,
            frame: { x: 35, y: 1, w: 30, h: 36 },
            spriteSourceSize: { x: 4, y: 2, w: 30, h: 36 },
            sourceSize: { w: 40, h: 40 },
            rotated: false,
            trimmed: true,
        },
        {
            name: 'coin',
            file: 'coin.png',
            image: null,
            frame: { x: 1, y: 51, w: 16, h: 24 },
            spriteSourceSize: { x: 0, y: 0, w: 16, h: 24 },
            sourceSize: { w: 16, h: 24 },
            rotated: true,
            trimmed: false,
        },
        {
            name: 'ui/button#1;a:b',
            file: 'ui/button#1;a:b.png',
            image: null,
            frame: { x: 67, y: 1, w: 20, h: 10 },
            spriteSourceSize: { x: 0, y: 0, w: 20, h: 10 },
            sourceSize: { w: 20, h: 10 },
            rotated: false,
            trimmed: false,
        },
        {
            name: 'coin_copy',
            file: 'coin.png',
            originalFile: 'coin_copy.png',
            image: null,
            frame: { x: 1, y: 51, w: 16, h: 24 },
            spriteSourceSize: { x: 0, y: 0, w: 16, h: 24 },
            sourceSize: { w: 16, h: 24 },
            rotated: true,
            trimmed: false,
            skipRender: true,
            cloned: true,
        },
    ];
}

/** Export options as the app passes them for a single PNG sheet. */
export const SAMPLE_OPTIONS: ExportOptions = {
    imageName: 'atlas',
    imageFile: 'atlas.png',
    imageData: 'iVBORw0KGgo=',
    format: 'RGBA8888',
    textureFormat: 'png',
    imageWidth: 128,
    imageHeight: 128,
    removeFileExtension: false,
    prependFolderName: true,
    base64Export: false,
    scale: 1,
    trimMode: 'trim',
};

export function readTemplate(file: string): string {
    return readFileSync(new URL(`../../templates/${file}`, import.meta.url), 'utf8');
}
