import { describe, expect, it } from 'vitest';

import { smartSortImages } from './smartSort';

describe('smartSortImages', () => {
    it('sorts numbered frames in one folder numerically', () => {
        expect(['run/10.png', 'run/2.png', 'run/1.png'].sort(smartSortImages)).toEqual([
            'run/1.png',
            'run/2.png',
            'run/10.png',
        ]);
    });

    it('sorts other names alphabetically', () => {
        expect(['b.png', 'a/2.png', 'a.png', 'b/1.png'].sort(smartSortImages)).toEqual([
            'a.png',
            'a/2.png',
            'b.png',
            'b/1.png',
        ]);
        expect(smartSortImages('x/3.png', 'x/3.png')).toBe(0);
        expect(smartSortImages('x/3.png', 'x/03.png')).toBe(0);
    });
});
