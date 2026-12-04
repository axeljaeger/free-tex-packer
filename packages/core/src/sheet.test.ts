import { describe, expect, it } from 'vitest';

import { getSheetSize, nextPowerOfTwo, type RenderContext, renderSheet } from './sheet';
import type { SpriteRect } from './types';

function sprite(x: number, y: number, w: number, h: number, rotated = false): SpriteRect<string> {
    return {
        name: `${x},${y}`,
        file: `${x},${y}.png`,
        image: `${x},${y}`,
        frame: { x, y, w, h },
        spriteSourceSize: { x: 0, y: 0, w, h },
        sourceSize: { w, h },
        rotated,
        trimmed: false,
    };
}

describe('nextPowerOfTwo', () => {
    it('rounds up to a power of two', () => {
        expect([1, 2, 3, 5, 64, 65, 1000].map(nextPowerOfTwo)).toEqual([1, 2, 4, 8, 64, 128, 1024]);
    });
});

describe('getSheetSize', () => {
    it('fits the bounding box plus padding and extrude', () => {
        const data = [sprite(1, 1, 10, 20), sprite(12, 1, 5, 5, true)];
        expect(getSheetSize(data, { padding: 1, extrude: 1 })).toEqual({ width: 19, height: 23 });
    });

    it('uses the fixed size and rounds to powers of two', () => {
        expect(getSheetSize([sprite(0, 0, 10, 10)], { fixedSize: true, width: 100, height: 50 })).toEqual({
            width: 100,
            height: 50,
        });
        expect(getSheetSize([sprite(0, 0, 10, 20)], { powerOfTwo: true })).toEqual({ width: 16, height: 32 });
    });
});

describe('renderSheet', () => {
    it('draws every sprite except clones, rotated ones turned and extruded', () => {
        const calls: string[] = [];
        const ctx: RenderContext<string> = {
            save: () => calls.push('save'),
            restore: () => calls.push('restore'),
            translate: (x, y) => calls.push(`translate ${x},${y}`),
            rotate: () => calls.push('rotate'),
            clearRect: (...args) => calls.push(`clear ${args.join(',')}`),
            drawImage: (image, ...args) => calls.push(`draw ${image} ${args.join(',')}`),
        };
        const clone = { ...sprite(0, 0, 4, 4), skipRender: true };

        renderSheet(ctx, [sprite(2, 2, 4, 4), sprite(8, 2, 4, 6, true), clone], { width: 20, height: 10 }, 1);

        expect(calls[0]).toBe('clear 0,0,20,10');
        expect(calls).toContain('draw 2,2 0,0,4,4,2,2,4,4');
        expect(calls).toContain('translate 14,2');
        expect(calls).toContain('draw 8,2 0,0,4,6,0,0,4,6');
        // Extrude draws 4 corners and 4 borders around each sprite.
        expect(calls.filter((call) => call.startsWith('draw 2,2'))).toHaveLength(9);
        expect(calls.some((call) => call.startsWith('draw 0,0'))).toBe(false);
    });
});
