import { describe, expect, it } from 'vitest';

import { buildImageTree } from './imageTree';

describe('buildImageTree', () => {
    it('nests images in folders and marks folders with a selected image', () => {
        const tree = buildImageTree(['a.png', 'hero/run/1.png', 'hero/idle.png'], new Set(['hero/idle.png']));
        expect(tree).toEqual({
            isFolder: true,
            name: '',
            path: '',
            selected: false,
            items: [
                { isFolder: false, name: 'a.png', path: 'a.png' },
                {
                    isFolder: true,
                    name: 'hero',
                    path: 'hero',
                    selected: true,
                    items: [
                        {
                            isFolder: true,
                            name: 'run',
                            path: 'hero/run',
                            selected: false,
                            items: [{ isFolder: false, name: '1.png', path: 'hero/run/1.png' }],
                        },
                        { isFolder: false, name: 'idle.png', path: 'hero/idle.png' },
                    ],
                },
            ],
        });
    });
});
