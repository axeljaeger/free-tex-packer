import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getExporterByType } from '@free-tex-packer/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { appInfo } from './main';
import { codecs, makeWorkspace, type Workspace } from './test-support/workspace';

let ws: Workspace;
beforeAll(async () => {
    ws = await makeWorkspace();
});
afterAll(() => ws.cleanup());

let outCounter = 0;
/** A fresh output folder name inside the workspace. */
function out(): string {
    outCounter++;
    return `out-${outCounter}`;
}

async function readJson(relative: string): Promise<Record<string, unknown>> {
    return JSON.parse(await readFile(ws.file(relative), 'utf8')) as Record<string, unknown>;
}

async function frameNames(relative: string): Promise<string[]> {
    const data = await readJson(relative);
    return Object.keys(data['frames'] as Record<string, unknown>).sort();
}

/** A run that fails must say why in one readable message, without a stack trace. */
function expectCleanFailure(result: { code: number; err: string }, message: string | RegExp): void {
    expect(result.code).toBe(1);
    expect(result.err).toMatch(message);
    expect(result.err).not.toMatch(/\n\s+at .*:\d+:\d+/);
}

describe('packing a project', () => {
    it('writes the sheet image and the data file', async () => {
        const dir = out();
        const result = await ws.run(['--project', await ws.project(), '--output', dir]);

        expect(result.code, result.err).toBe(0);
        expect(await ws.list(dir)).toEqual(['atlas.json', 'atlas.png']);
        expect(await frameNames(`${dir}/atlas.json`)).toEqual(['green.png', 'red.png']);

        const image = await codecs.decodeImage(new Uint8Array(await readFile(ws.file(`${dir}/atlas.png`))));
        const meta = (await readJson(`${dir}/atlas.json`))['meta'] as Record<string, unknown>;
        expect(meta['size']).toEqual({ w: image.width, h: image.height });
        expect(meta['version']).toBe(appInfo.version);
        expect(result.out).toContain('Done');
    });

    it('reads projects of the Electron app: image objects, folders and old options', async () => {
        const dir = out();
        const project = await ws.project(
            {
                images: [{ name: 'red.png', path: ws.file('art/red.png'), folder: '' }],
                folders: [ws.file('art/ui')],
            },
            { tinify: true, tinifyKey: 'x', exporter: 'Phaser 3' },
            'electron.ftpp',
        );
        const result = await ws.run([`--project=${project}`, `--output=${dir}`]);

        expect(result.code, result.err).toBe(0);
        const data = await readJson(`${dir}/atlas.json`);
        const textures = data['textures'] as { frames: { filename: string }[] }[];
        const names = textures.flatMap((texture) => texture.frames.map((frame) => frame.filename)).sort();
        expect(names).toEqual(['red.png', 'ui/button.png', 'ui/copy.png']);
    });

    it('resolves paths in the project from the project folder, and writes next to it by default', async () => {
        await ws.write('nested/sprites/a.png', await readFile(ws.file('art/red.png')));
        await ws.project({ images: ['sprites/a.png'], folders: ['../art/ui'] }, {}, 'nested/p.ftpp');

        const result = await ws.run(['--project', 'nested/p.ftpp']);
        expect(result.code, result.err).toBe(0);
        expect(await ws.list('nested')).toEqual(['atlas.json', 'atlas.png', 'p.ftpp', 'sprites']);
        expect(await frameNames('nested/atlas.json')).toEqual(['a.png', 'ui/button.png', 'ui/copy.png']);
    });

    it('writes to the savePath of the project', async () => {
        const project = await ws.project({ savePath: 'saved' }, {}, 'saved.ftpp');
        const result = await ws.run(['--project', project]);
        expect(result.code, result.err).toBe(0);
        expect(await ws.list('saved')).toEqual(['atlas.json', 'atlas.png']);
    });

    it('stores identical images once', async () => {
        const dir = out();
        const project = await ws.project({ images: [], folders: ['art/ui'] }, { exporter: 'JSON (array)' }, 'ui.ftpp');
        const result = await ws.run(['--project', project, '--output', dir]);

        expect(result.code, result.err).toBe(0);
        const frames = (await readJson(`${dir}/atlas.json`))['frames'] as { filename: string; frame: unknown }[];
        expect(frames.map((frame) => frame.filename)).toEqual(['ui/button.png', 'ui/copy.png']);
        expect(frames[0]?.frame).toEqual(frames[1]?.frame);
    });
});

describe('images and folders on the command line', () => {
    it('packs them without a project, into the current folder by default', async () => {
        const result = await ws.run(['art/red.png', 'art/ui', '--texture-name', 'cmd']);
        expect(result.code, result.err).toBe(0);
        expect(await ws.list('.')).toEqual(expect.arrayContaining(['cmd.json', 'cmd.png']));
        expect(await frameNames('cmd.json')).toEqual(['red.png', 'ui/button.png', 'ui/copy.png']);
    });

    it('adds them to the images of a project', async () => {
        const dir = out();
        const result = await ws.run(['--project', await ws.project(), 'art/ui/button.png', '--output', dir]);
        expect(result.code, result.err).toBe(0);
        expect(await frameNames(`${dir}/atlas.json`)).toEqual(['button.png', 'green.png', 'red.png']);
    });
});

describe('pack options on the command line', () => {
    it('override the project', async () => {
        const dir = out();
        const result = await ws.run([
            '--project',
            await ws.project(),
            '--output',
            dir,
            '--exporter',
            'xml',
            '--texture-name=sheet',
            '--texture-format',
            'webp',
            '--texture-lossless',
            '--no-allow-trim',
        ]);

        expect(result.code, result.err).toBe(0);
        expect(await ws.list(dir)).toEqual(['sheet.webp', 'sheet.xml']);
        const xml = await readFile(ws.file(`${dir}/sheet.xml`), 'utf8');
        expect(xml).toContain('imagePath="sheet.webp"');
        expect(xml).not.toContain('frameX');
    });

    it('write numbered sheets when the images do not fit into one', async () => {
        const dir = out();
        // Next to green.png (10x30) there is no room for the wider sprites, so they go to a second sheet.
        const args = ['art', '--output', dir, '--width', '20', '--height', '30', '--no-allow-rotation'];
        const result = await ws.run(args);
        expect(result.code, result.err).toBe(0);
        const files = await ws.list(dir);
        expect(files).toEqual(['texture-0.json', 'texture-0.png', 'texture-1.json', 'texture-1.png']);
    });

    it('write KTX2 with a PNG fallback of the same size', async () => {
        const dir = out();
        const result = await ws.run([
            'art/red.png',
            'art/green.png',
            '--output',
            dir,
            '--texture-format',
            'ktx2',
            '--ktx2-mode',
            'etc1s',
            '--fallback-format',
            'png',
        ]);

        expect(result.code, result.err).toBe(0);
        expect(await ws.list(dir)).toEqual(['texture.json', 'texture.ktx2', 'texture.png']);
        const meta = (await readJson(`${dir}/texture.json`))['meta'] as Record<string, unknown>;
        const size = meta['size'] as { w: number; h: number };
        expect(size.w % 4).toBe(0);
        expect(size.h % 4).toBe(0);

        const fallback = await codecs.decodeImage(new Uint8Array(await readFile(ws.file(`${dir}/texture.png`))));
        expect([fallback.width, fallback.height]).toEqual([size.w, size.h]);
        const ktx2 = new Uint8Array(await readFile(ws.file(`${dir}/texture.ktx2`)));
        expect(String.fromCharCode(...ktx2.subarray(1, 7))).toBe('KTX 20');
    });

    it('warn about KTX2 for an exporter whose engine cannot load it', async () => {
        const run = (exporter: string) =>
            ws.run(['art/red.png', '--output', out(), '--texture-format', 'ktx2', '--exporter', exporter]);
        const phaser = await run('Phaser 3');
        expect(phaser.code).toBe(0);
        expect(phaser.err).toContain("Phaser 3 can't load KTX2");
        expect((await run('pixi.js')).err).not.toContain('KTX2');
    });

    it('scale the sheet and the data', async () => {
        const dir = out();
        const result = await ws.run(['art/green.png', '--output', dir, '--scale', '0.5']);
        expect(result.code, result.err).toBe(0);
        const image = await codecs.decodeImage(new Uint8Array(await readFile(ws.file(`${dir}/texture.png`))));
        expect([image.width, image.height]).toEqual([5, 15]);
        const frames = (await readJson(`${dir}/texture.json`))['frames'] as Record<string, { frame: unknown }>;
        expect(frames['green.png']?.frame).toEqual({ x: 0, y: 0, w: 5, h: 15 });
    });

    it('embed the image as base64', async () => {
        const dir = out();
        const result = await ws.run(['art/green.png', '--output', dir, '--base64-export']);
        expect(result.code, result.err).toBe(0);
        const meta = (await readJson(`${dir}/texture.json`))['meta'] as Record<string, unknown>;
        expect(meta['image']).toMatch(/^data:image\/png;base64,iVBOR/);
    });

    it('are checked, with the allowed values in the message', async () => {
        const project = await ws.project();
        expectCleanFailure(await ws.run(['--project', project, '--exporter', 'nope']), /Choose one of: JSON \(hash\)/);
        expectCleanFailure(await ws.run(['--project', project, '--texture-quality', '200']), /between 0 and 100/);
        expectCleanFailure(await ws.run(['--project', project, '--padding', 'wide']), /needs a number/);
    });
});

describe('custom templates', () => {
    it('render the data file with the template', async () => {
        const dir = out();
        await ws.write('names.csv.mst', '{{#rects}}{{name}},{{frame.w}}\n{{/rects}}');
        const result = await ws.run(['art/green.png', '--output', dir, '--custom-template', 'names.csv.mst']);

        expect(result.code, result.err).toBe(0);
        expect(await ws.list(dir)).toEqual(['texture.csv', 'texture.png']);
        expect(await readFile(ws.file(`${dir}/texture.csv`), 'utf8')).toBe('green.png,10\n');
        expect(getExporterByType('custom')?.fileExt).toBe('csv');
    });

    it('are required for a project with the custom exporter', async () => {
        const project = await ws.project({}, { exporter: 'custom' }, 'custom.ftpp');
        expectCleanFailure(await ws.run(['--project', project]), /--custom-template/);
    });
});

describe('failures', () => {
    it('need a project or images', async () => {
        expectCleanFailure(await ws.run([]), /Choose a project with --project/);
        expectCleanFailure(await ws.run(['--project']), /--project needs a value/);
    });

    it('report a missing or invalid project', async () => {
        expectCleanFailure(await ws.run(['--project', 'missing.ftpp']), /Cannot read project/);
        await ws.write('broken.ftpp', '{ not json');
        expectCleanFailure(await ws.run(['--project', 'broken.ftpp']), /Invalid project .*not valid JSON/);
        await ws.write('future.ftpp', JSON.stringify({ formatVersion: 99 }));
        expectCleanFailure(await ws.run(['--project', 'future.ftpp']), /newer version/);
    });

    it('list every missing image and folder, and write nothing', async () => {
        const dir = out();
        const project = await ws.project({ images: ['art/red.png', 'gone.png'], folders: ['nowhere'] }, {}, 'm.ftpp');
        const result = await ws.run(['--project', project, '--output', dir]);

        expectCleanFailure(result, /2 problems found/);
        expect(result.err).toContain('Image not found: gone.png');
        expect(result.err).toContain('Folder not found: nowhere');
        expect(await ws.list(dir)).toEqual([]);
    });

    it('report files that are not images', async () => {
        await ws.write('bad/notes.png', 'hello');
        const dir = out();
        const result = await ws.run(['art/red.png', 'bad/notes.png', '--output', dir]);
        expectCleanFailure(result, /Cannot read image .*notes\.png \(Not a PNG, JPEG, WebP or AVIF image\)/);
        expect(await ws.list(dir)).toEqual([]);
    });

    it('report two different images with the same name', async () => {
        await ws.write('other/red.png', await readFile(ws.file('art/green.png')));
        expectCleanFailure(await ws.run(['art/red.png', 'other/red.png']), /Two images are named red\.png/);
    });

    it('report a sprite that does not fit', async () => {
        const dir = out();
        const result = await ws.run(['art/green.png', '--output', dir, '--width', '8', '--height', '8']);
        expectCleanFailure(result, /sheet size must be at least 10x30/);
        expect(await ws.list(dir)).toEqual([]);
    });

    it('report an empty folder', async () => {
        await ws.write('empty/readme.txt', 'no images here');
        expectCleanFailure(await ws.run(['empty']), /No images found/);
    });

    it('report an output folder that cannot be written', async () => {
        const result = await ws.run(['art/red.png', '--output', 'art/red.png/inside']);
        expectCleanFailure(result, /Cannot write the result/);
    });
});

describe('other options', () => {
    it('--help, --version and --list print and exit', async () => {
        const help = await ws.run(['--help']);
        expect(help.code).toBe(0);
        expect(help.out).toContain('--texture-format <format>');
        expect(help.out).toContain('--allow-trim, --no-allow-trim');

        const version = await ws.run(['-v']);
        expect(version).toEqual({ code: 0, out: appInfo.version, err: '' });

        const list = await ws.run(['--list']);
        expect(list.out).toContain('MaxRectsBin: BestShortSideFit');
        expect(list.out).toContain('  Phaser 3');
    });

    it('ignores unknown options with a warning, like the original CLI', async () => {
        const dir = out();
        const result = await ws.run(['--project', await ws.project(), '--output', dir, '--verbose', '--something=1']);
        expect(result.code, result.err).toBe(0);
        expect(result.err).toContain('Ignoring unknown option --verbose');
        expect(result.err).toContain('Ignoring unknown option --something');
    });

    it('--quiet prints nothing on success', async () => {
        const dir = out();
        const result = await ws.run(['-q', 'art/red.png', '--output', path.join(ws.dir, dir)]);
        expect(result).toEqual({ code: 0, out: '', err: '' });
        expect(await ws.list(dir)).toEqual(['texture.json', 'texture.png']);
    });
});
