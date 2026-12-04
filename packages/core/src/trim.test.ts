import { describe, expect, it } from 'vitest';

import { pixelsFromRows } from './test-support/pixels';
import { getTrimSpaces, trimRects } from './trim';
import type { PixelBuffer, SpriteRect } from './types';

function rect(pixels: PixelBuffer): SpriteRect<PixelBuffer> {
    return {
        name: 'sprite',
        file: 'sprite.png',
        image: pixels,
        frame: { x: 0, y: 0, w: pixels.width, h: pixels.height },
        spriteSourceSize: { x: 0, y: 0, w: pixels.width, h: pixels.height },
        sourceSize: { w: pixels.width, h: pixels.height },
        rotated: false,
        trimmed: false,
    };
}

describe('getTrimSpaces', () => {
    it('measures the transparent margins', () => {
        const pixels = pixelsFromRows(['......', '..##..', '..#...', '......']);
        expect(getTrimSpaces(pixels)).toEqual({ left: 2, right: 2, top: 1, bottom: 1 });
    });

    it('returns zero margins for an opaque image', () => {
        expect(getTrimSpaces(pixelsFromRows(['##', '##']))).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
    });

    it('returns null for a fully transparent image', () => {
        expect(getTrimSpaces(pixelsFromRows(['...', '...']))).toBeNull();
    });

    it('treats alpha at or below the threshold as transparent', () => {
        const pixels = pixelsFromRows(['5....', '.#...', '.....']);
        expect(getTrimSpaces(pixels, 0)).toEqual({ left: 0, right: 3, top: 0, bottom: 1 });
        expect(getTrimSpaces(pixels, 50)).toEqual({ left: 1, right: 3, top: 1, bottom: 1 });
    });
});

describe('trimRects', () => {
    it('shrinks the frame to the visible area and records the offset', () => {
        const sprite = rect(pixelsFromRows(['....', '.##.', '.##.', '....', '....']));
        trimRects([sprite], (image) => image);

        expect(sprite).toMatchObject({
            trimmed: true,
            spriteSourceSize: { x: 1, y: 1, w: 2, h: 2 },
            frame: { w: 2, h: 2 },
            sourceSize: { w: 4, h: 5 },
        });
    });

    it('leaves an opaque sprite untouched', () => {
        const sprite = rect(pixelsFromRows(['##', '##']));
        trimRects([sprite], (image) => image);
        expect(sprite.trimmed).toBe(false);
        expect(sprite.frame).toEqual({ x: 0, y: 0, w: 2, h: 2 });
    });

    it('shrinks a fully transparent sprite to one pixel', () => {
        const sprite = rect(pixelsFromRows(['...', '...']));
        trimRects([sprite], (image) => image);
        expect(sprite).toMatchObject({
            trimmed: true,
            spriteSourceSize: { x: 0, y: 0, w: 1, h: 1 },
            frame: { w: 1, h: 1 },
        });
    });
});
