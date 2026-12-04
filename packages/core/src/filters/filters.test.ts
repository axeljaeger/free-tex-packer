import { describe, expect, it } from 'vitest';

import filters, { getFilterByType, Grayscale, Mask, NoFilter } from '.';

const pixels = () => ({ width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 10, 20, 30, 0]) });

describe('filters', () => {
    it('leaves pixels alone without a filter', () => {
        expect(NoFilter.apply(pixels()).data).toEqual(pixels().data);
    });

    it('converts to grayscale and keeps alpha', () => {
        expect([...Grayscale.apply(pixels()).data]).toEqual([54, 54, 54, 255, 19, 19, 19, 0]);
    });

    it('masks visible pixels white and transparent pixels black', () => {
        expect([...Mask.apply(pixels()).data]).toEqual([255, 255, 255, 255, 0, 0, 0, 0]);
    });

    it('finds filters by type', () => {
        for (const filter of filters) expect(getFilterByType(filter.type)).toBe(filter);
        expect(getFilterByType('sepia')).toBeNull();
    });
});
