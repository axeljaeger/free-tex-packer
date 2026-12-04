import { describe, expect, it } from 'vitest';

import { applySelect, EMPTY_SELECTION, pruneSelection, type SelectEvent, selectAll } from './selection';

const paths = ['a.png', 'hero/1.png', 'hero/2.png', 'hero/3.png', 'z.png'];

function click(path: string, mods: Partial<SelectEvent> = {}): SelectEvent {
    return { path, isFolder: false, ctrlKey: false, shiftKey: false, ...mods };
}

describe('applySelect', () => {
    it('selects one image on a plain click and makes it current', () => {
        const first = applySelect(paths, EMPTY_SELECTION, click('a.png'));
        const second = applySelect(paths, first, click('z.png'));
        expect(second).toEqual({ selected: ['z.png'], current: 'z.png' });
    });

    it('toggles with Ctrl', () => {
        let selection = applySelect(paths, EMPTY_SELECTION, click('a.png'));
        selection = applySelect(paths, selection, click('z.png', { ctrlKey: true }));
        expect(selection.selected).toEqual(['a.png', 'z.png']);
        selection = applySelect(paths, selection, click('a.png', { ctrlKey: true }));
        expect(selection).toEqual({ selected: ['z.png'], current: 'a.png' });
    });

    it('adds the range from the current image with Shift, in both directions', () => {
        const start = applySelect(paths, EMPTY_SELECTION, click('hero/3.png'));
        const range = applySelect(paths, start, click('hero/1.png', { shiftKey: true }));
        expect(range).toEqual({ selected: ['hero/1.png', 'hero/2.png', 'hero/3.png'], current: 'hero/1.png' });
    });

    it('selects just the image on Shift without a current image', () => {
        expect(applySelect(paths, EMPTY_SELECTION, click('z.png', { shiftKey: true })).selected).toEqual(['z.png']);
    });

    it('selects the images of a folder, and adds them with Ctrl', () => {
        const folder: SelectEvent = { path: 'hero', isFolder: true, ctrlKey: false, shiftKey: false };
        const start = applySelect(paths, EMPTY_SELECTION, click('a.png'));
        expect(applySelect(paths, start, folder)).toEqual({
            selected: ['hero/1.png', 'hero/2.png', 'hero/3.png'],
            current: 'hero/1.png',
        });
        expect(applySelect(paths, start, { ...folder, ctrlKey: true }).selected).toEqual([
            'a.png',
            'hero/1.png',
            'hero/2.png',
            'hero/3.png',
        ]);
    });

    it('extends to a folder with Shift', () => {
        const start = applySelect(paths, EMPTY_SELECTION, click('z.png'));
        const range = applySelect(paths, start, { path: 'hero', isFolder: true, ctrlKey: false, shiftKey: true });
        expect(range).toEqual({ selected: ['hero/1.png', 'hero/2.png', 'hero/3.png', 'z.png'], current: 'hero/1.png' });
    });

    it('ignores unknown paths', () => {
        expect(applySelect(paths, EMPTY_SELECTION, click('missing.png'))).toBe(EMPTY_SELECTION);
    });
});

describe('selectAll and pruneSelection', () => {
    it('selects everything and keeps the current image', () => {
        expect(selectAll(paths, { selected: [], current: 'z.png' })).toEqual({ selected: paths, current: 'z.png' });
    });

    it('drops removed paths', () => {
        expect(pruneSelection(['a.png'], { selected: ['a.png', 'z.png'], current: 'z.png' })).toEqual({
            selected: ['a.png'],
            current: null,
        });
    });
});
