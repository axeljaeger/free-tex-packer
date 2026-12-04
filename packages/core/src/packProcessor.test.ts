import { describe, expect, it } from 'vitest';

import { MaxRectsBin, MaxRectsPacker, OptimalPacker } from './packers';
import { applyIdentical, detectIdentical, PackError, packImages } from './packProcessor';
import { type FakeImage, fakeImage, solidImage } from './test-support/pixels';
import type { SpriteRect } from './types';

const hooks = { readPixels: (image: FakeImage) => image.pixels, imageKey: (image: FakeImage) => image.key };

function allSprites(sheets: SpriteRect<FakeImage>[][]): SpriteRect<FakeImage>[] {
    return sheets.flat();
}

function expectNoOverlap(sheet: SpriteRect<FakeImage>[], padding = 0): void {
    const boxes = sheet
        .filter((item) => !item.cloned)
        .map((item) => {
            const w = item.rotated ? item.frame.h : item.frame.w;
            const h = item.rotated ? item.frame.w : item.frame.h;
            return { x: item.frame.x - padding, y: item.frame.y - padding, w: w + padding * 2, h: h + padding * 2 };
        });
    boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1)) {
            const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
            expect(overlap).toBe(false);
        }
    });
}

describe('packImages', () => {
    it('places every image once, named after its file', () => {
        const images = { 'b.png': solidImage(10, 10), 'a.png': solidImage(20, 5), 'dir/c.png': solidImage(7, 7) };
        const sheets = packImages(images, { width: 64, height: 64 }, hooks);

        expect(sheets).toHaveLength(1);
        expect(
            allSprites(sheets)
                .map((item) => item.file)
                .sort(),
        ).toEqual(['a.png', 'b.png', 'dir/c.png']);
        expect(
            allSprites(sheets)
                .map((item) => item.name)
                .sort(),
        ).toEqual(['a', 'b', 'dir/c']);
        expectNoOverlap(sheets[0] ?? []);
    });

    it('keeps padding and extrude between sprites', () => {
        const images = { 'a.png': solidImage(10, 10, 'a'), 'b.png': solidImage(10, 10, 'b') };
        const sheets = packImages(images, { width: 64, height: 64, padding: 2, extrude: 1 }, hooks);
        const sheet = sheets[0] ?? [];

        for (const item of sheet) {
            expect(item.frame.w).toBe(10);
            expect(item.frame.x).toBeGreaterThanOrEqual(3);
            expect(item.frame.y).toBeGreaterThanOrEqual(3);
        }
        expectNoOverlap(sheet, 3);
    });

    it('starts another sheet when one is full', () => {
        const images = Object.fromEntries(
            Array.from({ length: 5 }, (_, i) => [`${i}.png`, solidImage(10, 10, `${i}`)]),
        );
        const sheets = packImages(images, { width: 20, height: 20 }, hooks);

        expect(sheets.map((sheet) => sheet.length)).toEqual([4, 1]);
    });

    it('trims transparent margins when asked', () => {
        const images = { 'dot.png': fakeImage(['....', '.#..', '....']) };
        const [sheet] = packImages(images, { width: 16, height: 16, allowTrim: true }, hooks);

        expect(sheet?.[0]).toMatchObject({
            trimmed: true,
            frame: { w: 1, h: 1 },
            spriteSourceSize: { x: 1, y: 1, w: 1, h: 1 },
            sourceSize: { w: 4, h: 3 },
        });
    });

    it('needs readPixels to trim', () => {
        expect(() => packImages({ 'a.png': solidImage(1, 1) }, { allowTrim: true })).toThrow(/readPixels/);
    });

    it('packs identical images once and adds a clone for the duplicate', () => {
        const images = {
            'a.png': solidImage(8, 8, 'same'),
            'b.png': solidImage(8, 8, 'same'),
            'c.png': solidImage(4, 4),
        };
        const [sheet = []] = packImages(images, { width: 32, height: 32, detectIdentical: true }, hooks);

        const a = sheet.find((item) => item.file === 'a.png');
        const clone = sheet.find((item) => item.cloned);
        expect(sheet).toHaveLength(3);
        expect(clone).toMatchObject({ name: 'b', originalFile: 'b.png', skipRender: true });
        expect(clone?.frame).toEqual(a?.frame);
    });

    it('throws PackError when an image is larger than the sheet', () => {
        const images = { 'big.png': solidImage(40, 10) };
        const error = (() => {
            try {
                packImages(images, { width: 32, height: 32, padding: 1 }, hooks);
            } catch (e) {
                return e;
            }
            return null;
        })();
        expect(error).toBeInstanceOf(PackError);
        expect(error).toMatchObject({ code: 'INVALID_SIZE', minWidth: 42, minHeight: 12 });
    });

    it('takes the largest image into account for the minimum size, not only the last', () => {
        // Regression: the old check compared unpadded widths with padded ones.
        const images = { 'a.png': solidImage(10, 10, 'a'), 'b.png': solidImage(11, 10, 'b') };
        expect(() => packImages(images, { width: 14, height: 64, padding: 2 }, hooks)).toThrow(PackError);
    });

    it('rounds an open size to powers of two', () => {
        const sheets = packImages({ 'a.png': solidImage(5, 3) }, { powerOfTwo: true }, hooks);
        expect(allSprites(sheets)).toHaveLength(1);
    });

    it('returns no sheets for no images', () => {
        expect(packImages({}, {}, hooks)).toEqual([]);
    });

    it.each([MaxRectsBin, MaxRectsPacker])('packs with %o', (packer) => {
        const images = Object.fromEntries(
            Array.from({ length: 12 }, (_, i) => [`${i}.png`, solidImage(5 + i, 15 - i, `${i}`)]),
        );
        const sheets = packImages(
            images,
            { width: 64, height: 64, padding: 1, packer, packerMethod: Object.values(packer.methods)[0] ?? '' },
            hooks,
        );
        expect(allSprites(sheets)).toHaveLength(12);
        for (const sheet of sheets) expectNoOverlap(sheet, 1);
    });

    it('with OptimalPacker tries every packer and keeps a valid result', () => {
        const images = Object.fromEntries(
            Array.from({ length: 10 }, (_, i) => [`${i}.png`, solidImage(4 + i, 12 - i, i < 2 ? 'dup' : `${i}`)]),
        );
        const sheets = packImages(
            images,
            { width: 40, height: 40, packer: OptimalPacker, allowRotation: true, detectIdentical: true },
            hooks,
        );

        expect(
            allSprites(sheets)
                .map((item) => item.originalFile ?? item.file)
                .sort(),
        ).toEqual(Object.keys(images).sort());
        for (const sheet of sheets) expectNoOverlap(sheet);
    });
});

describe('identical sprites', () => {
    const make = (file: string, key: string): SpriteRect<FakeImage> => ({
        name: file,
        file,
        image: solidImage(2, 2, key),
        frame: { x: 0, y: 0, w: 2, h: 2 },
        spriteSourceSize: { x: 0, y: 0, w: 2, h: 2 },
        sourceSize: { w: 2, h: 2 },
        rotated: false,
        trimmed: false,
    });

    it('detects each duplicate once and links it to the first copy', () => {
        const rects = [make('a', 'x'), make('b', 'x'), make('c', 'y'), make('d', 'x')];
        const { rects: unique, identical } = detectIdentical(rects, (image) => image.key);

        expect(unique.map((rect) => rect.file)).toEqual(['a', 'c']);
        expect(identical.map((rect) => [rect.file, rect.identical?.file])).toEqual([
            ['b', 'a'],
            ['d', 'a'],
        ]);
    });

    it('only clones duplicates whose original is on the sheet', () => {
        const a = make('a', 'x');
        const b = { ...make('b', 'x'), identical: a };
        const c = { ...make('c', 'y'), identical: make('elsewhere', 'y') };
        const identical = [b, c];

        const sheet = applyIdentical([a], identical);

        expect(sheet.map((rect) => rect.name)).toEqual(['a', 'b']);
        expect(identical).toEqual([c]);
    });
});
