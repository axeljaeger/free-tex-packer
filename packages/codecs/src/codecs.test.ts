import {
    applyTextureSettingsDefaults,
    encodeTexture,
    type PixelBuffer,
    type TextureSettings,
} from '@free-tex-packer/core';
import { read as readKtx2, KHR_SUPERCOMPRESSION_BASISLZ, KHR_SUPERCOMPRESSION_ZSTD } from 'ktx-parse';
import { describe, expect, it } from 'vitest';
import { createCodecs, etc1sQualityLevel, sniffImageFormat, uastcPackLevel } from './index';
import { nodeWasmProvider } from './node';
import { transcodeKtx2 } from './test-support/basisTranscoder';

const codecs = createCodecs({ wasm: nodeWasmProvider });

/** A 16x12 sheet: a color gradient with an opaque left half and a half-transparent right half. */
function gradient(width = 16, height = 12): PixelBuffer {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            data[i] = Math.round((x / (width - 1)) * 255);
            data[i + 1] = Math.round((y / (height - 1)) * 255);
            data[i + 2] = 128;
            data[i + 3] = x < width / 2 ? 255 : 128;
        }
    }
    return { width, height, data };
}

function settings(overrides: Partial<TextureSettings>): TextureSettings {
    return applyTextureSettingsDefaults(overrides);
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
    return String.fromCharCode(...bytes.subarray(start, start + length));
}

/** Largest difference of any channel between two RGBA buffers. */
function maxError(a: Uint8Array | Uint8ClampedArray, b: Uint8Array | Uint8ClampedArray): number {
    let max = 0;
    for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
    return max;
}

describe('quality mapping', () => {
    it('maps 0–100 onto the encoder ranges', () => {
        expect(etc1sQualityLevel(0)).toBe(1);
        expect(etc1sQualityLevel(100)).toBe(255);
        expect(uastcPackLevel(0)).toBe(0);
        expect(uastcPackLevel(80)).toBe(2);
        expect(uastcPackLevel(100)).toBe(3);
    });
});

describe('raster formats', () => {
    it('writes PNG', async () => {
        const result = await encodeTexture(gradient(), settings({ textureFormat: 'png' }), codecs);
        expect(ascii(result.bytes, 1, 3)).toBe('PNG');
        expect(result).toMatchObject({ ext: 'png', mime: 'image/png', pixelFormat: 'RGBA8888', width: 16, height: 12 });
    });

    it('optimizes PNG losslessly with oxipng', async () => {
        const plain = await encodeTexture(gradient(), settings({ textureFormat: 'png' }), codecs);
        const optimized = await encodeTexture(
            gradient(),
            settings({ textureFormat: 'png', pngOptimizeLevel: 3 }),
            codecs,
        );
        expect(ascii(optimized.bytes, 1, 3)).toBe('PNG');
        expect(optimized.bytes.length).toBeLessThanOrEqual(plain.bytes.length);
    });

    it('writes JPEG without alpha', async () => {
        const result = await encodeTexture(gradient(), settings({ textureFormat: 'jpg', textureQuality: 90 }), codecs);
        expect([...result.bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
        expect(result).toMatchObject({ ext: 'jpg', mime: 'image/jpeg', pixelFormat: 'RGB888' });
    });

    it.each([false, true])('writes WebP (lossless: %s)', async (lossless) => {
        const result = await encodeTexture(
            gradient(),
            settings({ textureFormat: 'webp', textureLossless: lossless }),
            codecs,
        );
        expect(ascii(result.bytes, 0, 4)).toBe('RIFF');
        expect(ascii(result.bytes, 8, 4)).toBe('WEBP');
        // VP8L is the lossless bitstream, VP8X wraps lossy data with alpha.
        expect(ascii(result.bytes, 12, 4)).toBe(lossless ? 'VP8L' : 'VP8X');
        expect(result).toMatchObject({ ext: 'webp', mime: 'image/webp' });
    });

    it.each([false, true])('writes AVIF (lossless: %s)', async (lossless) => {
        const result = await encodeTexture(
            gradient(),
            settings({ textureFormat: 'avif', textureLossless: lossless, textureQuality: 60 }),
            codecs,
        );
        expect(ascii(result.bytes, 4, 8)).toBe('ftypavif');
        expect(result).toMatchObject({ ext: 'avif', mime: 'image/avif' });
    });
});

describe('KTX2', () => {
    it('writes UASTC with Zstandard that the Basis transcoder reads back', async () => {
        const source = gradient();
        const result = await encodeTexture(
            source,
            settings({ textureFormat: 'ktx2', ktx2Mode: 'uastc', ktx2Zstd: true, textureQuality: 100 }),
            codecs,
        );
        expect(result).toMatchObject({ ext: 'ktx2', mime: 'image/ktx2', pixelFormat: 'UASTC', width: 16, height: 12 });

        const container = readKtx2(result.bytes);
        expect(container.vkFormat).toBe(0);
        expect(container.supercompressionScheme).toBe(KHR_SUPERCOMPRESSION_ZSTD);
        expect(container.levels).toHaveLength(1);

        const decoded = await transcodeKtx2(result.bytes);
        expect(decoded).toMatchObject({ width: 16, height: 12, levels: 1, mode: 'uastc', hasAlpha: true });
        expect(maxError(decoded.pixels[0] ?? new Uint8Array(), source.data)).toBeLessThanOrEqual(24);
    });

    it('writes ETC1S with BasisLZ and a full mip chain on a power-of-two sheet', async () => {
        const result = await encodeTexture(
            gradient(16, 12),
            settings({ textureFormat: 'ktx2', ktx2Mode: 'etc1s', ktx2Mipmaps: true }),
            codecs,
        );
        // 12 rows are padded to 16 for mipmaps.
        expect(result).toMatchObject({ pixelFormat: 'ETC1S', width: 16, height: 16 });

        const container = readKtx2(result.bytes);
        expect(container.supercompressionScheme).toBe(KHR_SUPERCOMPRESSION_BASISLZ);

        const decoded = await transcodeKtx2(result.bytes);
        expect(decoded).toMatchObject({ width: 16, height: 16, levels: 5, mode: 'etc1s' });
        // The padded rows stay transparent.
        const top = decoded.pixels[0] ?? new Uint8Array();
        const lastRow = top.subarray(15 * 16 * 4);
        expect(Math.max(...lastRow.filter((_, i) => i % 4 === 3))).toBeLessThanOrEqual(16);
    });

    it('pads a sheet to a multiple of 4 pixels', async () => {
        const result = await encodeTexture(gradient(10, 6), settings({ textureFormat: 'ktx2' }), codecs);
        const decoded = await transcodeKtx2(result.bytes);
        expect([decoded.width, decoded.height]).toEqual([12, 8]);
    });

    it('premultiplies alpha when asked', async () => {
        const source = gradient();
        const result = await encodeTexture(
            source,
            settings({ textureFormat: 'ktx2', ktx2Mode: 'uastc', premultiplyAlpha: true, textureQuality: 100 }),
            codecs,
        );
        const decoded = await transcodeKtx2(result.bytes);
        const pixels = decoded.pixels[0] ?? new Uint8Array();
        // Right half: alpha 128, so red at x = 15 drops from 255 to about 128.
        const i = (0 * 16 + 15) * 4;
        expect(pixels[i]).toBeGreaterThan(100);
        expect(pixels[i]).toBeLessThan(156);
    });
});

describe('decode', () => {
    it.each(['etc1s', 'uastc'] as const)(
        'reads KTX2 (%s) back with the transcoder in the encoder module, like three.js does',
        async (mode) => {
            const texture = await encodeTexture(
                gradient(),
                settings({ textureFormat: 'ktx2', ktx2Mode: mode }),
                codecs,
            );
            const decoded = await codecs.decode(texture);
            const reference = await transcodeKtx2(texture.bytes);
            expect([decoded.width, decoded.height]).toEqual([16, 12]);
            expect([...decoded.data]).toEqual([...(reference.pixels[0] ?? [])]);
        },
    );

    it('falls back to the WebAssembly decoders without a platform decoder', async () => {
        const texture = await encodeTexture(
            gradient(),
            settings({ textureFormat: 'webp', textureLossless: true }),
            codecs,
        );
        const decoded = await codecs.decode(texture);
        expect([...decoded.data]).toEqual([...gradient().data]);
    });
});

describe('decodeImage', () => {
    it.each([
        ['png', {}, 0],
        ['webp', { textureLossless: true }, 0],
        ['avif', { textureLossless: true }, 0],
        ['jpg', { textureQuality: 95 }, 12],
    ] as const)('reads %s files', async (format, extra, tolerance) => {
        const source = gradient();
        const texture = await encodeTexture(source, settings({ textureFormat: format, ...extra }), codecs);
        expect(sniffImageFormat(texture.bytes)).toBe(format);

        const decoded = await codecs.decodeImage(texture.bytes);
        expect([decoded.width, decoded.height]).toEqual([16, 12]);
        if (format === 'jpg') {
            // JPEG has no alpha: compare the opaque left half only.
            const opaque = (data: Uint8ClampedArray) => data.filter((_, i) => (i / 4) % 16 < 8);
            expect(maxError(opaque(decoded.data), opaque(source.data))).toBeLessThanOrEqual(tolerance);
        } else {
            expect(maxError(decoded.data, source.data)).toBe(tolerance);
        }
    });

    it('reads a PNG from a view into a larger buffer', async () => {
        const png = (await encodeTexture(gradient(), settings({}), codecs)).bytes;
        const padded = new Uint8Array(png.length + 8);
        padded.set(png, 4);
        const decoded = await codecs.decodeImage(padded.subarray(4, 4 + png.length));
        expect(decoded.width).toBe(16);
    });

    it('rejects other data', async () => {
        expect(sniffImageFormat(new TextEncoder().encode('GIF89a......'))).toBeNull();
        await expect(codecs.decodeImage(new Uint8Array([1, 2, 3]))).rejects.toThrow('Not a PNG');
    });
});
