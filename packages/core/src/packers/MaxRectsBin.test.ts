import { describe, expect, it } from 'vitest';

import type { Packable } from '../types';
import MaxRectsBin from './MaxRectsBin';

interface Sprite extends Packable {
    name: string;
}

const makeSprite = (name: string, width: number, height: number): Sprite => ({
    name,
    frame: { x: 0, y: 0, w: width, h: height },
    rotated: false,
});

const overlaps = (a: Sprite, b: Sprite) =>
    !(
        a.frame.x + a.frame.w <= b.frame.x ||
        b.frame.x + b.frame.w <= a.frame.x ||
        a.frame.y + a.frame.h <= b.frame.y ||
        b.frame.y + b.frame.h <= a.frame.y
    );

describe('MaxRectsBin', () => {
    it('places fitting sprites within the bin without overlap', () => {
        const sprites = [makeSprite('wide', 6, 4), makeSprite('left', 4, 3), makeSprite('right', 4, 3)];
        const packer = new MaxRectsBin(10, 10);

        const result = packer.pack(sprites, MaxRectsBin.methods.BestShortSideFit);

        expect(result).toHaveLength(3);
        for (const sprite of result) {
            expect(sprite.frame.x).toBeGreaterThanOrEqual(0);
            expect(sprite.frame.y).toBeGreaterThanOrEqual(0);
            expect(sprite.frame.x + sprite.frame.w).toBeLessThanOrEqual(10);
            expect(sprite.frame.y + sprite.frame.h).toBeLessThanOrEqual(10);
        }
        result.forEach((first, i) => {
            for (const second of result.slice(i + 1)) {
                expect(overlaps(first, second)).toBe(false);
            }
        });
    });

    it('rotates a sprite when that is the only way it can fit', () => {
        const sprites = [makeSprite('portrait', 2, 3)];
        const packer = new MaxRectsBin(3, 2, true);

        const result = packer.pack(sprites, MaxRectsBin.methods.BestShortSideFit);

        expect(result).toHaveLength(1);
        expect(result[0]?.rotated).toBe(true);
        expect(packer.usedRectangles[0]).toMatchObject({ width: 3, height: 2 });
    });

    it('leaves sprites that cannot fit unconsumed', () => {
        const sprites = [makeSprite('oversized', 11, 5)];
        const packer = new MaxRectsBin(10, 10);

        expect(packer.pack(sprites, MaxRectsBin.methods.BestAreaFit)).toEqual([]);
        expect(sprites).toHaveLength(1);
    });

    it('prefers the free rectangle with the least leftover area for BestAreaFit', () => {
        // After the 6x10 block, the free space is a 4x10 column. A 4x4 sprite fits
        // exactly into its width; area fit puts the next 4x6 sprite into the rest.
        const packer = new MaxRectsBin(10, 10);
        const result = packer.pack(
            [makeSprite('big', 6, 10), makeSprite('a', 4, 4), makeSprite('b', 4, 6)],
            MaxRectsBin.methods.BestAreaFit,
        );
        expect(result).toHaveLength(3);
        expect(packer.occupancy()).toBe(1);
    });

    it('places sprites along edges with the contact point rule', () => {
        const packer = new MaxRectsBin(8, 8);
        const result = packer.pack(
            [makeSprite('a', 4, 4), makeSprite('b', 4, 4), makeSprite('c', 4, 4), makeSprite('d', 4, 4)],
            MaxRectsBin.methods.ContactPointRule,
        );
        expect(result).toHaveLength(4);
        expect(packer.occupancy()).toBe(1);
    });

    it('describes each method and rejects unknown ones', () => {
        for (const method of Object.values(MaxRectsBin.methods)) {
            expect(MaxRectsBin.getMethodProps(method).name).not.toBe('');
        }
        expect(() => MaxRectsBin.getMethodProps('nope')).toThrow('Unknown method nope');
    });

    it('inserts single rectangles and reports when they do not fit', () => {
        const packer = new MaxRectsBin(4, 4);
        expect(packer.insert(4, 2)).toMatchObject({ x: 0, y: 0, width: 4, height: 2 });
        expect(packer.insert(4, 2, MaxRectsBin.methods.BottomLeftRule)).toMatchObject({ x: 0, y: 2 });
        expect(packer.insert(1, 1).height).toBe(0);
    });
});
