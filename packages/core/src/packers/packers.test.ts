import { describe, expect, it } from 'vitest';

import type { Packable } from '../types';
import packers, { getPackerByType, MaxRectsPacker, OptimalPacker } from '.';

interface Sprite extends Packable {
    id: number;
}

/** A deterministic pseudo-random generator, so failures can be reproduced. */
function random(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state * 1664525 + 1013904223) % 2 ** 32;
        return state / 2 ** 32;
    };
}

function makeSprites(count: number, seed: number, maxSize = 40): Sprite[] {
    const next = random(seed);
    return Array.from({ length: count }, (_, id) => ({
        id,
        frame: { x: 0, y: 0, w: 1 + Math.floor(next() * maxSize), h: 1 + Math.floor(next() * maxSize) },
        rotated: false,
    }));
}

function size(sprite: Sprite): { w: number; h: number } {
    return sprite.rotated ? { w: sprite.frame.h, h: sprite.frame.w } : { w: sprite.frame.w, h: sprite.frame.h };
}

function overlaps(a: Sprite, b: Sprite): boolean {
    const sa = size(a);
    const sb = size(b);
    return !(
        a.frame.x + sa.w <= b.frame.x ||
        b.frame.x + sb.w <= a.frame.x ||
        a.frame.y + sa.h <= b.frame.y ||
        b.frame.y + sb.h <= a.frame.y
    );
}

const realPackers = packers.filter((packer) => packer !== OptimalPacker);
const cases = realPackers.flatMap((packer) =>
    Object.values(packer.methods).flatMap((method) =>
        [false, true].map((allowRotation) => ({ packer, method, allowRotation })),
    ),
);

describe.each(cases)('$packer.type / $method (rotation: $allowRotation)', ({ packer, method, allowRotation }) => {
    it.each([1, 2, 3])('places sprites inside the bin without overlap (seed %i)', (seed) => {
        const sprites = makeSprites(30, seed);
        const bin = new packer(256, 256, allowRotation);

        const placed = bin.pack([...sprites], method);

        expect(placed.length).toBeGreaterThan(0);
        for (const sprite of placed) {
            const { w, h } = size(sprite);
            expect(sprite.frame.x).toBeGreaterThanOrEqual(0);
            expect(sprite.frame.y).toBeGreaterThanOrEqual(0);
            expect(sprite.frame.x + w).toBeLessThanOrEqual(256);
            expect(sprite.frame.y + h).toBeLessThanOrEqual(256);
            if (!allowRotation) expect(sprite.rotated).toBe(false);
        }
        placed.forEach((a, i) => {
            for (const b of placed.slice(i + 1)) {
                expect(overlaps(a, b), `sprites ${a.id} and ${b.id} overlap`).toBe(false);
            }
        });
    });

    it('places every sprite when there is room for all of them', () => {
        const sprites = makeSprites(20, 7, 20);
        const placed = new packer(1024, 1024, allowRotation).pack([...sprites], method);
        expect(new Set(placed.map((sprite) => sprite.id))).toEqual(new Set(sprites.map((sprite) => sprite.id)));
    });
});

describe('packer registry', () => {
    it('finds packers by type', () => {
        for (const packer of packers) {
            expect(getPackerByType(packer.type)).toBe(packer);
        }
        expect(getPackerByType('nope')).toBeNull();
        expect(getPackerByType(undefined)).toBeNull();
    });

    it('describes every method', () => {
        for (const packer of packers) {
            for (const method of Object.values(packer.methods)) {
                expect(packer.getMethodProps(method).name).not.toBe('');
            }
            expect(() => packer.getMethodProps('nope')).toThrow();
        }
    });

    it('refuses to pack with the OptimalPacker marker', () => {
        expect(() => new OptimalPacker().pack([], OptimalPacker.methods.Automatic)).toThrow();
    });

    it('returns nothing from MaxRectsPacker for an empty list', () => {
        expect(new MaxRectsPacker(10, 10).pack([], MaxRectsPacker.methods.Smart)).toEqual([]);
    });
});
