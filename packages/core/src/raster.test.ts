import { describe, expect, it } from 'vitest';

import { PixelCanvas, scalePixels } from './raster';
import { renderSheet } from './sheet';
import type { PixelBuffer, SpriteRect } from './types';

/** An image whose pixel (x, y) has red = x, green = y, opaque. */
function coordinates(width: number, height: number): PixelBuffer {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) data.set([x, y, 0, 255], (y * width + x) * 4);
    }
    return { width, height, data };
}

function pixel(image: PixelBuffer, x: number, y: number): number[] {
    const i = (y * image.width + x) * 4;
    return Array.from(image.data.subarray(i, i + 4));
}

function sprite(image: PixelBuffer, x: number, y: number, rotated = false): SpriteRect<PixelBuffer> {
    const { width: w, height: h } = image;
    return {
        name: 'a',
        file: 'a.png',
        image,
        frame: { x, y, w, h },
        spriteSourceSize: { x: 0, y: 0, w, h },
        sourceSize: { w, h },
        rotated,
        trimmed: false,
    };
}

describe('PixelCanvas', () => {
    it('copies a sprite 1:1', () => {
        const canvas = new PixelCanvas(6, 5);
        const image = coordinates(3, 2);
        renderSheet(canvas, [sprite(image, 2, 1)], canvas);

        expect(pixel(canvas.pixels, 2, 1)).toEqual([0, 0, 0, 255]);
        expect(pixel(canvas.pixels, 4, 2)).toEqual([2, 1, 0, 255]);
        expect(pixel(canvas.pixels, 1, 1)).toEqual([0, 0, 0, 0]);
        expect(pixel(canvas.pixels, 5, 1)).toEqual([0, 0, 0, 0]);
    });

    it('draws a rotated sprite a quarter turn clockwise, as a canvas does', () => {
        // The renderer rotates by +90°: source (x, y) lands at (frame.x + h - 1 - y, frame.y + x).
        const canvas = new PixelCanvas(4, 5);
        const image = coordinates(3, 2);
        renderSheet(canvas, [sprite(image, 1, 1, true)], canvas);

        for (let y = 0; y < 2; y++) {
            for (let x = 0; x < 3; x++) {
                expect(pixel(canvas.pixels, 1 + 2 - 1 - y, 1 + x)).toEqual([x, y, 0, 255]);
            }
        }
        expect(pixel(canvas.pixels, 3, 1)).toEqual([0, 0, 0, 0]);
    });

    it('stretches the outer pixels for extrude', () => {
        const canvas = new PixelCanvas(7, 6);
        const image = coordinates(3, 2);
        renderSheet(canvas, [sprite(image, 2, 2)], canvas, 2);

        expect(pixel(canvas.pixels, 0, 0)).toEqual([0, 0, 0, 255]);
        expect(pixel(canvas.pixels, 6, 5)).toEqual([2, 1, 0, 255]);
        expect(pixel(canvas.pixels, 3, 0)).toEqual([1, 0, 0, 255]);
        expect(pixel(canvas.pixels, 0, 3)).toEqual([0, 1, 0, 255]);
    });

    it('blends half-transparent pixels source-over and restores the transform', () => {
        const canvas = new PixelCanvas(2, 1);
        const red: PixelBuffer = { width: 1, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255]) };
        const blue: PixelBuffer = { width: 1, height: 1, data: new Uint8ClampedArray([0, 0, 255, 128]) };
        canvas.save();
        canvas.translate(1, 0);
        canvas.drawImage(red, 0, 0, 1, 1, 0, 0, 1, 1);
        canvas.drawImage(blue, 0, 0, 1, 1, 0, 0, 1, 1);
        canvas.restore();
        canvas.restore();
        canvas.drawImage(blue, 0, 0, 1, 1, 0, 0, 1, 1);

        expect(pixel(canvas.pixels, 1, 0)).toEqual([127, 0, 128, 255]);
        expect(pixel(canvas.pixels, 0, 0)).toEqual([0, 0, 255, 128]);

        canvas.clearRect(0, 0, 1, 1);
        canvas.drawImage(blue, 0, 0, 0, 1, 0, 0, 1, 1);
        expect(pixel(canvas.pixels, 0, 0)).toEqual([0, 0, 0, 0]);
    });
});

describe('scalePixels', () => {
    it('averages when shrinking, without darkening transparent edges', () => {
        // 4x2: two opaque white columns, two transparent black ones.
        const data = new Uint8ClampedArray(4 * 2 * 4);
        for (let y = 0; y < 2; y++) {
            for (let x = 0; x < 2; x++) data.set([255, 255, 255, 255], (y * 4 + x) * 4);
        }
        const scaled = scalePixels({ width: 4, height: 2, data }, 0.5);

        expect(scaled.width).toBe(2);
        expect(scaled.height).toBe(1);
        expect(pixel(scaled, 0, 0)).toEqual([255, 255, 255, 255]);
        expect(pixel(scaled, 1, 0)).toEqual([0, 0, 0, 0]);
    });

    it('interpolates when enlarging and keeps at least one pixel', () => {
        const scaled = scalePixels(coordinates(2, 1), 2);
        expect(scaled.width).toBe(4);
        expect(pixel(scaled, 0, 0)[0]).toBe(0);
        expect(pixel(scaled, 3, 0)[0]).toBe(1);
        expect(scalePixels(coordinates(2, 1), 0.01).width).toBe(1);
    });

    it('copies at scale 1', () => {
        const image = coordinates(3, 3);
        const copy = scalePixels(image, 1);
        expect(copy.data).toEqual(image.data);
        expect(copy.data).not.toBe(image.data);
    });
});
