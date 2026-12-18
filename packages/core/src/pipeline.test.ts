import { describe, expect, it } from 'vitest';

import { applyPackOptionsDefaults } from './packOptions';
import { effectivePackOptions, exportImageOf, sheetExportOptions, sheetFileName } from './pipeline';
import type { EncodedTexture } from './textures/encode';

const texture: EncodedTexture = {
    bytes: new Uint8Array([1, 2, 3]),
    format: 'ktx2',
    ext: 'ktx2',
    mime: 'image/ktx2',
    pixelFormat: 'UASTC',
    width: 68,
    height: 36,
};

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

describe('sheetFileName', () => {
    it('numbers sheets only when there are several', () => {
        expect(sheetFileName('atlas', 0, 1)).toBe('atlas');
        expect(sheetFileName('atlas', 1, 3)).toBe('atlas-1');
    });
});

describe('sheetExportOptions', () => {
    it('describes the encoded sheet and its fallback for the templates', () => {
        const packOptions = applyPackOptionsDefaults({ scale: 0.5, trimMode: 'crop', base64Export: true });
        const fallback = exportImageOf({ ...texture, format: 'png', ext: 'png', mime: 'image/png' }, 'atlas');
        const options = sheetExportOptions(packOptions, 'atlas', texture, { imageData: 'AQID', fallback });

        expect(options).toEqual({
            imageName: 'atlas',
            imageFile: 'atlas.ktx2',
            imageData: 'AQID',
            format: 'UASTC',
            textureFormat: 'ktx2',
            mime: 'image/ktx2',
            imageWidth: 68,
            imageHeight: 36,
            removeFileExtension: false,
            prependFolderName: true,
            base64Export: true,
            scale: 0.5,
            trimMode: 'crop',
            fallback: { imageFile: 'atlas.png', format: 'UASTC', textureFormat: 'png', mime: 'image/png' },
        });
    });

    it('leaves out image data and fallback when there are none', () => {
        const options = sheetExportOptions(applyPackOptionsDefaults({}), 'a', texture);
        expect(options).not.toHaveProperty('imageData');
        expect(options).not.toHaveProperty('fallback');
    });
});
