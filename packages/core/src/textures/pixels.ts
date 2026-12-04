import type { PixelBuffer } from '../types';
import { fitSize, type SizeRequirements } from './constraints';

/** A writable RGBA buffer, as the encoders get it. */
export interface RgbaImage extends PixelBuffer {
    readonly data: Uint8ClampedArray;
}

/** A copy of `pixels`, `width` x `height`, with the new area on the right and bottom transparent. */
export function padPixels(pixels: PixelBuffer, width: number, height: number): RgbaImage {
    if (width < pixels.width || height < pixels.height) {
        throw new RangeError(`Cannot pad ${pixels.width}x${pixels.height} to the smaller ${width}x${height}`);
    }
    if (width === pixels.width && height === pixels.height) {
        return { width, height, data: new Uint8ClampedArray(pixels.data) };
    }

    const data = new Uint8ClampedArray(width * height * 4);
    const rowBytes = pixels.width * 4;
    for (let y = 0; y < pixels.height; y++) {
        data.set(pixels.data.subarray(y * rowBytes, (y + 1) * rowBytes), y * width * 4);
    }
    return { width, height, data };
}

/** A copy of `pixels` grown, with transparent pixels, to the size the format needs. */
export function fitPixels(pixels: PixelBuffer, requirements: SizeRequirements): RgbaImage {
    return padPixels(pixels, fitSize(pixels.width, requirements), fitSize(pixels.height, requirements));
}

/** Multiplies the color of each pixel by its alpha, in place. */
export function premultiplyAlpha(pixels: RgbaImage): RgbaImage {
    const { data } = pixels;
    for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] ?? 255;
        if (alpha === 255) continue;
        data[i] = Math.round(((data[i] ?? 0) * alpha) / 255);
        data[i + 1] = Math.round(((data[i + 1] ?? 0) * alpha) / 255);
        data[i + 2] = Math.round(((data[i + 2] ?? 0) * alpha) / 255);
    }
    return pixels;
}
