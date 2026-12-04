import { describe, expect, it } from 'vitest';
import { prepareData } from '../exporters';
import { applyPackOptionsDefaults } from '../packOptions';
import { getSheetSize } from '../sheet';
import type { PixelBuffer, SpriteRect } from '../types';
import {
    applyTextureConstraints,
    applyTextureSettingsDefaults,
    bytesToBase64,
    DEFAULT_TEXTURE_SETTINGS,
    encodeTexture,
    fallbackSettings,
    fitSize,
    getTextureFormat,
    isTextureFormat,
    padPixels,
    pixelFormatFor,
    premultiplyAlpha,
    sizeRequirements,
    type TextureCodecs,
    textureFormats,
} from './index';

function pixels(width: number, height: number, fill = 255): PixelBuffer {
    return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(fill) };
}

/** Codecs that record their calls and return the format name as bytes. */
function fakeCodecs() {
    const calls: { codec: string; width: number; height: number; options?: unknown; data?: Uint8ClampedArray }[] = [];
    const result = (name: string) => new TextEncoder().encode(name);
    const codecs: TextureCodecs = {
        png: async (image) => {
            calls.push({ codec: 'png', width: image.width, height: image.height });
            return result('png');
        },
        optimizePng: async (file, level) => {
            calls.push({ codec: 'oxipng', width: 0, height: 0, options: { level, size: file.length } });
            return result('oxipng');
        },
        jpeg: async (image, options) => {
            calls.push({ codec: 'jpeg', width: image.width, height: image.height, options });
            return result('jpeg');
        },
        webp: async (image, options) => {
            calls.push({ codec: 'webp', width: image.width, height: image.height, options });
            return result('webp');
        },
        avif: async (image, options) => {
            calls.push({ codec: 'avif', width: image.width, height: image.height, options });
            return result('avif');
        },
        ktx2: async (image, options) => {
            calls.push({ codec: 'ktx2', width: image.width, height: image.height, options, data: image.data });
            return result('ktx2');
        },
    };
    return { codecs, calls };
}

describe('texture formats', () => {
    it('lists the five formats with extension and MIME type', () => {
        expect(textureFormats.map((f) => f.format)).toEqual(['png', 'jpg', 'webp', 'avif', 'ktx2']);
        expect(getTextureFormat('ktx2')).toMatchObject({ ext: 'ktx2', mime: 'image/ktx2' });
        expect(isTextureFormat('webp')).toBe(true);
        expect(isTextureFormat('gif')).toBe(false);
        expect(() => getTextureFormat('gif' as never)).toThrow('Unknown texture format');
    });

    it('names the pixel format for the templates', () => {
        expect(pixelFormatFor({ textureFormat: 'png', ktx2Mode: 'uastc' })).toBe('RGBA8888');
        expect(pixelFormatFor({ textureFormat: 'jpg', ktx2Mode: 'uastc' })).toBe('RGB888');
        expect(pixelFormatFor({ textureFormat: 'ktx2', ktx2Mode: 'etc1s' })).toBe('ETC1S');
        expect(pixelFormatFor({ textureFormat: 'ktx2', ktx2Mode: 'uastc' })).toBe('UASTC');
    });
});

describe('texture settings', () => {
    it('fills in defaults', () => {
        expect(applyTextureSettingsDefaults({})).toEqual(DEFAULT_TEXTURE_SETTINGS);
    });

    it('clamps numbers and rejects unknown values', () => {
        expect(
            applyTextureSettingsDefaults({
                textureFormat: 'gif',
                textureQuality: 150,
                pngOptimizeLevel: '3',
                ktx2Mode: 'astc',
                ktx2Mipmaps: 'yes',
            }),
        ).toMatchObject({
            textureFormat: 'png',
            textureQuality: 100,
            pngOptimizeLevel: 3,
            ktx2Mode: 'uastc',
            ktx2Mipmaps: false,
        });
        expect(applyTextureSettingsDefaults({ textureQuality: Number.NaN, pngOptimizeLevel: -2 })).toMatchObject({
            textureQuality: 80,
            pngOptimizeLevel: 0,
        });
    });

    it('is part of the pack options and keeps old projects loading', () => {
        const options = applyPackOptionsDefaults({ textureFormat: 'jpg' });
        expect(options).toMatchObject({ textureFormat: 'jpg', textureQuality: 80, ktx2Mode: 'uastc' });
        expect(applyPackOptionsDefaults({ textureFormat: 'ktx2', ktx2Mode: 'etc1s' })).toMatchObject({
            textureFormat: 'ktx2',
            ktx2Mode: 'etc1s',
        });
    });
});

describe('KTX2 constraints', () => {
    const base = { width: 2047, height: 1001, fixedSize: false, powerOfTwo: false, padding: 0 };

    it('leaves other formats alone', () => {
        const result = applyTextureConstraints(base, { textureFormat: 'webp', ktx2Mipmaps: true });
        expect(result.adjustments).toEqual([]);
        expect(result.options).toEqual({ ...base, sizeMultiple: 1 });
    });

    it('shrinks maximum sizes to a multiple of 4 and raises the padding', () => {
        const result = applyTextureConstraints(base, { textureFormat: 'ktx2', ktx2Mipmaps: false });
        expect(result.options).toMatchObject({
            width: 2044,
            height: 1000,
            padding: 2,
            powerOfTwo: false,
            sizeMultiple: 4,
        });
        expect(result.adjustments).toEqual([
            { option: 'width', from: 2047, to: 2044 },
            { option: 'height', from: 1001, to: 1000 },
            { option: 'padding', from: 0, to: 2 },
        ]);
    });

    it('grows a fixed size to the next multiple of 4', () => {
        const result = applyTextureConstraints(
            { ...base, fixedSize: true },
            { textureFormat: 'ktx2', ktx2Mipmaps: false },
        );
        expect(result.options).toMatchObject({ width: 2048, height: 1004 });
    });

    it('forces power-of-two sheets for mipmaps and keeps a larger padding', () => {
        const result = applyTextureConstraints(
            { width: 0, height: 0, fixedSize: false, powerOfTwo: false, padding: 3 },
            { textureFormat: 'ktx2', ktx2Mipmaps: true },
        );
        expect(result.options).toMatchObject({ width: 0, height: 0, powerOfTwo: true, padding: 3 });
        expect(result.adjustments).toEqual([{ option: 'powerOfTwo', from: false, to: true }]);
    });

    it('rounds sizes up to what the format needs', () => {
        const ktx2 = sizeRequirements({ textureFormat: 'ktx2', ktx2Mipmaps: false });
        const mips = sizeRequirements({ textureFormat: 'ktx2', ktx2Mipmaps: true });
        expect(fitSize(13, ktx2)).toBe(16);
        expect(fitSize(1, ktx2)).toBe(4);
        expect(fitSize(0, ktx2)).toBe(0);
        expect(fitSize(100, mips)).toBe(128);
        expect(fitSize(2, mips)).toBe(4);
        expect(fitSize(13, sizeRequirements({ textureFormat: 'png', ktx2Mipmaps: true }))).toBe(13);
    });

    it('rounds the sheet size up with sizeMultiple', () => {
        const sprite = {
            frame: { x: 0, y: 0, w: 10, h: 5 },
            rotated: false,
        } as SpriteRect;
        expect(getSheetSize([sprite], { sizeMultiple: 4 })).toEqual({ width: 12, height: 8 });
        expect(getSheetSize([sprite], { sizeMultiple: 4, powerOfTwo: true })).toEqual({ width: 16, height: 8 });
        expect(getSheetSize([sprite])).toEqual({ width: 10, height: 5 });
    });
});

describe('pixels', () => {
    it('pads with transparent pixels on the right and bottom', () => {
        const padded = padPixels(pixels(1, 1, 200), 2, 2);
        expect([...padded.data]).toEqual([200, 200, 200, 200, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    });

    it('copies when the size already fits and refuses to shrink', () => {
        const source = pixels(2, 2);
        const copy = padPixels(source, 2, 2);
        expect(copy.data).not.toBe(source.data);
        expect([...copy.data]).toEqual([...source.data]);
        expect(() => padPixels(source, 1, 2)).toThrow(RangeError);
    });

    it('premultiplies alpha', () => {
        const image = { width: 2, height: 1, data: new Uint8ClampedArray([200, 100, 50, 128, 10, 20, 30, 255]) };
        expect([...premultiplyAlpha(image).data]).toEqual([100, 50, 25, 128, 10, 20, 30, 255]);
    });
});

describe('encodeTexture', () => {
    it('encodes PNG and runs oxipng only when a level is set', async () => {
        const { codecs, calls } = fakeCodecs();
        const plain = await encodeTexture(pixels(3, 3), applyTextureSettingsDefaults({}), codecs);
        expect(plain).toMatchObject({ format: 'png', ext: 'png', mime: 'image/png', width: 3, height: 3 });
        expect(calls.map((c) => c.codec)).toEqual(['png']);

        const optimized = await encodeTexture(
            pixels(3, 3),
            applyTextureSettingsDefaults({ pngOptimizeLevel: 2 }),
            codecs,
        );
        expect(new TextDecoder().decode(optimized.bytes)).toBe('oxipng');
        expect(calls.at(-1)?.options).toEqual({ level: 2, size: 3 });
    });

    it('passes quality and lossless to the lossy codecs', async () => {
        const { codecs, calls } = fakeCodecs();
        await encodeTexture(
            pixels(3, 3),
            applyTextureSettingsDefaults({ textureFormat: 'jpg', textureQuality: 70 }),
            codecs,
        );
        await encodeTexture(
            pixels(3, 3),
            applyTextureSettingsDefaults({ textureFormat: 'webp', textureLossless: true }),
            codecs,
        );
        await encodeTexture(
            pixels(3, 3),
            applyTextureSettingsDefaults({ textureFormat: 'avif', textureQuality: 50 }),
            codecs,
        );
        expect(calls.map((c) => [c.codec, c.options])).toEqual([
            ['jpeg', { quality: 70 }],
            ['webp', { quality: 80, lossless: true }],
            ['avif', { quality: 50, lossless: false }],
        ]);
    });

    it('pads KTX2 to blocks, to a power of two for mipmaps, and premultiplies on request', async () => {
        const { codecs, calls } = fakeCodecs();
        const source = pixels(5, 9, 255);
        source.data[3] = 0;

        const result = await encodeTexture(
            source,
            applyTextureSettingsDefaults({
                textureFormat: 'ktx2',
                ktx2Mipmaps: true,
                premultiplyAlpha: true,
                ktx2Mode: 'etc1s',
            }),
            codecs,
        );
        expect(result).toMatchObject({ ext: 'ktx2', pixelFormat: 'ETC1S', width: 8, height: 16 });
        expect(calls[0]).toMatchObject({
            codec: 'ktx2',
            width: 8,
            height: 16,
            options: { mode: 'etc1s', quality: 80, mipmaps: true, zstd: true },
        });
        // The transparent first pixel lost its color; the input stayed as it was.
        expect([...(calls[0]?.data?.subarray(0, 4) ?? [])]).toEqual([0, 0, 0, 0]);
        expect(source.data[0]).toBe(255);
    });
});

describe('export data', () => {
    it('takes the data URL prefix from the MIME type', () => {
        const { config } = prepareData([], {
            textureFormat: 'webp',
            mime: 'image/webp',
            imageWidth: 1,
            imageHeight: 1,
        });
        expect(config.base64Prefix).toBe('data:image/webp;base64,');
        expect(config.imageFile).toBe('texture.webp');
    });
});

describe('bytesToBase64', () => {
    it('matches the standard encoding', () => {
        for (const text of ['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar']) {
            const bytes = new TextEncoder().encode(text);
            expect(bytesToBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
        }
        const big = new Uint8Array(20000).map((_, i) => (i * 7) & 255);
        expect(bytesToBase64(big)).toBe(Buffer.from(big).toString('base64'));
    });
});

describe('fallback format', () => {
    it('accepts the four raster formats only', () => {
        expect(applyTextureSettingsDefaults({ fallbackFormat: 'png' }).fallbackFormat).toBe('png');
        expect(applyTextureSettingsDefaults({ fallbackFormat: 'ktx2' }).fallbackFormat).toBe('none');
        expect(applyTextureSettingsDefaults({ fallbackFormat: 'gif' }).fallbackFormat).toBe('none');
    });

    it('derives the fallback settings without premultiplying', () => {
        const settings = applyTextureSettingsDefaults({
            textureFormat: 'ktx2',
            premultiplyAlpha: true,
            fallbackFormat: 'webp',
            textureQuality: 60,
        });
        expect(fallbackSettings(settings)).toMatchObject({
            textureFormat: 'webp',
            textureQuality: 60,
            premultiplyAlpha: false,
            fallbackFormat: 'none',
        });
        expect(fallbackSettings({ ...settings, fallbackFormat: 'none' })).toBeNull();
        expect(fallbackSettings({ ...settings, textureFormat: 'webp' })).toBeNull();
    });
});
