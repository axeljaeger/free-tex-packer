import { describe, expect, it } from 'vitest';

import { applyPackOptionsDefaults, removeLegacyOptions } from './packOptions';

describe('removeLegacyOptions', () => {
    it('drops TinyPNG settings from old projects', () => {
        const old = { textureName: 'atlas', tinify: true, tinifyKey: 'secret', padding: 2 };
        expect(removeLegacyOptions(old)).toEqual({ textureName: 'atlas', padding: 2 });
    });

    it('does not mutate the input', () => {
        const old = { tinify: true };
        removeLegacyOptions(old);
        expect(old).toEqual({ tinify: true });
    });

    it('leaves current options untouched', () => {
        expect(removeLegacyOptions({ scale: 1 })).toEqual({ scale: 1 });
    });
});

describe('applyPackOptionsDefaults', () => {
    it('fills every option when nothing was stored', () => {
        expect(applyPackOptionsDefaults(null)).toEqual({
            textureName: 'texture',
            textureFormat: 'png',
            textureQuality: 80,
            textureLossless: false,
            pngOptimizeLevel: 0,
            ktx2Mode: 'uastc',
            ktx2Mipmaps: false,
            ktx2Zstd: true,
            premultiplyAlpha: false,
            fallbackFormat: 'none',
            removeFileExtension: false,
            prependFolderName: true,
            base64Export: false,
            scale: 1,
            filter: 'none',
            exporter: 'JSON (hash)',
            fileName: 'pack-result',
            savePath: '',
            width: 2048,
            height: 2048,
            fixedSize: false,
            powerOfTwo: false,
            padding: 0,
            extrude: 0,
            allowRotation: true,
            allowTrim: true,
            trimMode: 'trim',
            alphaThreshold: 0,
            detectIdentical: true,
            packer: 'MaxRectsBin',
            packerMethod: 'BestShortSideFit',
        });
    });

    it('keeps valid stored values and drops legacy and unknown ones', () => {
        const options = applyPackOptionsDefaults({
            textureName: 'atlas',
            width: 0,
            allowTrim: false,
            trimMode: 'crop',
            exporter: 'Spine',
            filter: 'mask',
            packer: 'MaxRectsPacker',
            packerMethod: 'Square',
            tinify: true,
            somethingElse: 1,
        });
        expect(options).toMatchObject({
            textureName: 'atlas',
            width: 0,
            allowTrim: false,
            trimMode: 'crop',
            exporter: 'Spine',
            filter: 'mask',
            packer: 'MaxRectsPacker',
            packerMethod: 'Square',
        });
        expect(options).not.toHaveProperty('tinify');
        expect(options).not.toHaveProperty('somethingElse');
    });

    it('replaces unknown exporters, filters, packers, methods and wrong types', () => {
        expect(
            applyPackOptionsDefaults({
                exporter: 'gone',
                filter: 'sepia',
                packer: 'MaxRectsBin',
                packerMethod: 'Smart',
                padding: '4',
                scale: 0,
            }),
        ).toMatchObject({
            exporter: 'JSON (hash)',
            filter: 'none',
            packerMethod: 'BestShortSideFit',
            padding: 0,
            scale: 1,
        });
    });
});
