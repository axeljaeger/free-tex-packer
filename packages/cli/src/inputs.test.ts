import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { collectImages, folderImages } from './inputs';
import { makeWorkspace, type Workspace } from './test-support/workspace';

let ws: Workspace;
beforeAll(async () => {
    ws = await makeWorkspace();
    await ws.write('art/ui/__MACOSX/button.png', 'resource fork');
    await ws.write('art/ui/readme.txt', 'not an image');
    await ws.write('art/ui/deep/Icon.JPG', 'jpeg');
});
afterAll(() => ws.cleanup());

describe('folderImages', () => {
    it('names images by the folder and their path inside, as the app does', async () => {
        const images = await folderImages(ws.file('art/ui/'));
        expect(images.map((image) => image.name)).toEqual(['ui/button.png', 'ui/copy.png', 'ui/deep/Icon.JPG']);
        expect(images[0]?.path).toBe(ws.file('art/ui/button.png'));
    });
});

describe('collectImages', () => {
    it('accepts Windows separators from old projects', async () => {
        const { images, problems } = await collectImages([
            { images: ['art\\red.png'], folders: ['art\\ui'], baseDir: ws.dir },
        ]);
        expect(problems).toEqual([]);
        expect(images.map((image) => image.name)).toEqual([
            'red.png',
            'ui/button.png',
            'ui/copy.png',
            'ui/deep/Icon.JPG',
        ]);
    });

    it('takes the same file twice only once', async () => {
        const { images, problems } = await collectImages([
            { images: ['art/red.png'], folders: [], baseDir: ws.dir },
            { images: [ws.file('art/red.png')], folders: [], baseDir: '/' },
        ]);
        expect(problems).toEqual([]);
        expect(images).toHaveLength(1);
    });

    it('reports a file given as a folder', async () => {
        const { problems } = await collectImages([{ images: [], folders: ['art/red.png'], baseDir: ws.dir }]);
        expect(problems).toEqual(['Folder not found: art/red.png']);
    });
});
