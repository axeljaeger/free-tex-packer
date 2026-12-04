import { applyPackOptionsDefaults, type PixelBuffer } from '@free-tex-packer/core';
import { describe, expect, it } from 'vitest';

import { effectivePackOptions, needsRepack, packSheets } from './packSheets';

interface FakeImage {
    readonly width: number;
    readonly height: number;
    readonly key: string;
}

function opaque(image: FakeImage): PixelBuffer {
    return {
        width: image.width,
        height: image.height,
        data: new Uint8ClampedArray(image.width * image.height * 4).fill(255),
    };
}

const env = {
    readPixels: opaque,
    imageKey: (image: FakeImage) => image.key,
    createSheet: (width: number, height: number, draw: (ctx: never) => void) => {
        const calls: string[] = [];
        const record = (name: string) => () => {
            calls.push(name);
        };
        draw({
            save: record('save'),
            restore: record('restore'),
            translate: record('translate'),
            rotate: record('rotate'),
            clearRect: record('clearRect'),
            drawImage: record('drawImage'),
        } as never);
        return { width, height, calls };
    },
};

describe('packSheets', () => {
    it('packs, drops the images from the result and draws each sprite once', () => {
        const images = {
            'a.png': { width: 10, height: 10, key: 'a' },
            'b.png': { width: 20, height: 10, key: 'b' },
            'copy.png': { width: 10, height: 10, key: 'a' },
        };
        const sheets = packSheets(images, applyPackOptionsDefaults({ allowRotation: false }), env);

        expect(sheets).toHaveLength(1);
        const [sheet] = sheets;
        expect(sheet?.rects.map((rect) => rect.originalFile ?? rect.file).sort()).toEqual([
            'a.png',
            'b.png',
            'copy.png',
        ]);
        expect(sheet?.rects.every((rect) => rect.image === null && rect.identical === undefined)).toBe(true);
        // The identical copy is not drawn again.
        expect(sheet?.canvas.calls.filter((call) => call === 'drawImage')).toHaveLength(2);
        expect({ width: sheet?.width, height: sheet?.height }).toEqual({
            width: sheet?.canvas.width,
            height: sheet?.canvas.height,
        });
    });

    it('returns no sheets for no images', () => {
        expect(packSheets({}, applyPackOptionsDefaults({}), env)).toEqual([]);
    });
});

describe('effectivePackOptions', () => {
    it('applies the exporter limits and KTX2 constraints', () => {
        const options = applyPackOptionsDefaults({
            exporter: 'Egret2D',
            textureFormat: 'ktx2',
            padding: 0,
            width: 1001,
        });
        const effective = effectivePackOptions(options);
        expect(effective.allowTrim).toBe(false);
        expect(effective.allowRotation).toBe(false);
        expect(effective.padding).toBeGreaterThanOrEqual(2);
        expect(effective.sizeMultiple).toBe(4);
        expect((effective.width ?? 0) % 4).toBe(0);
    });
});

describe('needsRepack', () => {
    const base = applyPackOptionsDefaults({});

    it('repacks for layout options', () => {
        expect(needsRepack(base, { ...base, padding: 2 })).toBe(true);
        expect(needsRepack(base, { ...base, textureFormat: 'ktx2' })).toBe(true);
    });

    it('does not repack for export-only options', () => {
        expect(needsRepack(base, { ...base, textureQuality: 10, textureName: 'x', filter: 'grayscale' })).toBe(false);
    });
});
