import { describe, expect, it } from 'vitest';

import { listFolder, outputData, splitOutputPath, writeFiles } from './fsAccess';

/** An in-memory stand-in for the directory handles the browser returns. */
class FakeDir {
    readonly kind = 'directory';
    readonly entries = new Map<string, FakeDir | FakeFile>();
    constructor(readonly name: string) {}

    async *values(): AsyncGenerator<FakeDir | FakeFile> {
        yield* this.entries.values();
    }

    async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FakeDir> {
        let entry = this.entries.get(name);
        if (!entry && options?.create) {
            entry = new FakeDir(name);
            this.entries.set(name, entry);
        }
        if (!(entry instanceof FakeDir)) throw new DOMException(name, 'NotFoundError');
        return entry;
    }

    async getFileHandle(name: string, options?: { create?: boolean }): Promise<FakeFile> {
        let entry = this.entries.get(name);
        if (!entry && options?.create) {
            entry = new FakeFile(name, new Uint8Array());
            this.entries.set(name, entry);
        }
        if (!(entry instanceof FakeFile)) throw new DOMException(name, 'NotFoundError');
        return entry;
    }

    add(entry: FakeDir | FakeFile): this {
        this.entries.set(entry.name, entry);
        return this;
    }
}

class FakeFile {
    readonly kind = 'file';
    constructor(
        readonly name: string,
        public data: Uint8Array | string,
    ) {}

    async getFile(): Promise<File> {
        return new File([this.data as BlobPart], this.name);
    }

    async createWritable() {
        return {
            write: async (data: Uint8Array | string) => {
                this.data = data;
            },
            close: async () => undefined,
            abort: async () => undefined,
        };
    }
}

const asHandle = (dir: FakeDir) => dir as unknown as FileSystemDirectoryHandle;

describe('splitOutputPath', () => {
    it('splits folders from the file name', () => {
        expect(splitOutputPath('texture.png')).toEqual({ folders: [], fileName: 'texture.png' });
        expect(splitOutputPath('hero/walk/1.png')).toEqual({ folders: ['hero', 'walk'], fileName: '1.png' });
        expect(splitOutputPath('a\\b.png')).toEqual({ folders: ['a'], fileName: 'b.png' });
    });

    it('rejects names that leave the folder', () => {
        expect(() => splitOutputPath('../evil.png')).toThrow();
        expect(() => splitOutputPath('')).toThrow();
    });
});

describe('outputData', () => {
    it('decodes base64 content to bytes and keeps text', () => {
        expect([...(outputData({ name: 'a', content: 'AQID', base64: true }) as Uint8Array)]).toEqual([1, 2, 3]);
        expect(outputData({ name: 'a.json', content: '{}' })).toBe('{}');
    });
});

describe('listFolder', () => {
    it('lists images in name order with the picked folder as prefix, skipping hidden and __MACOSX folders', async () => {
        const root = new FakeDir('sprites')
            .add(new FakeFile('walk_2.png', 'x'))
            .add(new FakeFile('notes.txt', 'x'))
            .add(new FakeDir('hero').add(new FakeFile('idle.gif', 'x')))
            .add(new FakeDir('.git').add(new FakeFile('a.png', 'x')))
            .add(new FakeDir('__MACOSX').add(new FakeFile('b.png', 'x')))
            .add(new FakeFile('walk_1.png', 'x'));

        const files = await listFolder(asHandle(root), (name) => /\.(png|gif)$/.test(name));
        expect(files.map((file) => file.path)).toEqual([
            'sprites/hero/idle.gif',
            'sprites/walk_1.png',
            'sprites/walk_2.png',
        ]);
        expect(files[0]?.file.name).toBe('idle.gif');
    });
});

describe('writeFiles', () => {
    it('writes files and creates subfolders, replacing existing files', async () => {
        const root = new FakeDir('out').add(new FakeFile('texture.json', 'old'));
        await writeFiles(asHandle(root), [
            { name: 'texture.json', content: '{"new":true}' },
            { name: 'frames/a.png', content: 'AQID', base64: true },
        ]);

        expect((root.entries.get('texture.json') as FakeFile).data).toBe('{"new":true}');
        const frames = root.entries.get('frames') as FakeDir;
        expect([...((frames.entries.get('a.png') as FakeFile).data as Uint8Array)]).toEqual([1, 2, 3]);
    });
});
