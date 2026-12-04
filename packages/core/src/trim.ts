import type { PixelBuffer, SpriteRect } from './types';

export interface TrimSpaces {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

function alphaAt(pixels: PixelBuffer, x: number, y: number): number {
    return pixels.data[(y * pixels.width + x) * 4 + 3] ?? 0;
}

function columnHasPixel(pixels: PixelBuffer, x: number, threshold: number): boolean {
    for (let y = 0; y < pixels.height; y++) {
        if (alphaAt(pixels, x, y) > threshold) return true;
    }
    return false;
}

function rowHasPixel(pixels: PixelBuffer, y: number, threshold: number): boolean {
    for (let x = 0; x < pixels.width; x++) {
        if (alphaAt(pixels, x, y) > threshold) return true;
    }
    return false;
}

/**
 * The transparent margins of an image: pixels with alpha at or below `threshold`
 * count as empty. Returns `null` when the whole image is empty.
 */
export function getTrimSpaces(pixels: PixelBuffer, threshold = 0): TrimSpaces | null {
    const { width, height } = pixels;

    let left = 0;
    while (left < width && !columnHasPixel(pixels, left, threshold)) left++;
    if (left === width) return null;

    let right = 0;
    while (!columnHasPixel(pixels, width - 1 - right, threshold)) right++;

    let top = 0;
    while (!rowHasPixel(pixels, top, threshold)) top++;

    let bottom = 0;
    while (!rowHasPixel(pixels, height - 1 - bottom, threshold)) bottom++;

    return { left, right, top, bottom };
}

/**
 * Trims the transparent margins of every sprite: sets `trimmed`, `spriteSourceSize`
 * and the frame size. A fully transparent sprite shrinks to one pixel.
 */
export function trimRects<TImage>(
    rects: readonly SpriteRect<TImage>[],
    readPixels: (image: TImage) => PixelBuffer,
    threshold = 0,
): void {
    for (const item of rects) {
        const pixels = readPixels(item.image);
        const spaces = getTrimSpaces(pixels, threshold);

        if (spaces === null) {
            item.trimmed = true;
            item.spriteSourceSize = { x: 0, y: 0, w: 1, h: 1 };
        } else if (spaces.left > 0 || spaces.right > 0 || spaces.top > 0 || spaces.bottom > 0) {
            item.trimmed = true;
            item.spriteSourceSize = {
                x: spaces.left,
                y: spaces.top,
                w: pixels.width - spaces.left - spaces.right,
                h: pixels.height - spaces.top - spaces.bottom,
            };
        }

        if (item.trimmed) {
            item.frame.w = item.spriteSourceSize.w;
            item.frame.h = item.spriteSourceSize.h;
        }
    }
}
