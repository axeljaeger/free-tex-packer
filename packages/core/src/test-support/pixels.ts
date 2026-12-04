import type { PixelBuffer } from '../types';

/**
 * Builds RGBA pixels from rows of characters: `#` is opaque white, `.` is
 * transparent, and a digit is a half-transparent pixel with alpha = digit * 10.
 */
export function pixelsFromRows(rows: readonly string[]): PixelBuffer {
    const height = rows.length;
    const width = rows[0]?.length ?? 0;
    const data = new Uint8ClampedArray(width * height * 4);
    rows.forEach((row, y) => {
        for (let x = 0; x < width; x++) {
            const char = row[x] ?? '.';
            const alpha = char === '#' ? 255 : char === '.' ? 0 : Number(char) * 10;
            data.set([255, 255, 255, alpha], (y * width + x) * 4);
        }
    });
    return { width, height, data };
}

/** A stand-in for an image: a size, pixels to trim, and a key for identical detection. */
export interface FakeImage {
    width: number;
    height: number;
    pixels: PixelBuffer;
    key: string;
}

export function fakeImage(rows: readonly string[], key = rows.join('|')): FakeImage {
    const pixels = pixelsFromRows(rows);
    return { width: pixels.width, height: pixels.height, pixels, key };
}

export function solidImage(width: number, height: number, key = `${width}x${height}`): FakeImage {
    return fakeImage(
        Array.from({ length: height }, () => '#'.repeat(width)),
        key,
    );
}
