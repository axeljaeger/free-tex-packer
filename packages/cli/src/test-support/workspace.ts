import { mkdtemp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCodecs } from '@free-tex-packer/codecs';
import { nodeWasmProvider } from '@free-tex-packer/codecs/node';

import { type CliEnvironment, run } from '../main';

export const codecs = createCodecs({ wasm: nodeWasmProvider });

/** A solid sprite with a transparent margin, so trimming has something to do. */
export async function spritePng(
    width: number,
    height: number,
    margin: number,
    color: readonly [number, number, number],
): Promise<Uint8Array> {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = margin; y < height - margin; y++) {
        for (let x = margin; x < width - margin; x++) data.set([...color, 255], (y * width + x) * 4);
    }
    return codecs.png({ width, height, data });
}

export interface Workspace {
    dir: string;
    file(relative: string): string;
    write(relative: string, content: Uint8Array | string): Promise<string>;
    /** Writes a project file; `images` and `folders` as given, so tests can use any form. */
    project(fields?: Record<string, unknown>, packOptions?: Record<string, unknown>, name?: string): Promise<string>;
    list(relative: string): Promise<string[]>;
    run(argv: readonly string[]): Promise<{ code: number; out: string; err: string }>;
    cleanup(): Promise<void>;
}

/**
 * A temporary folder with `art/red.png` (20x12, 2 px margin), `art/green.png`
 * (10x30) and the folder `art/ui` with `button.png` and an identical `copy.png`.
 */
export async function makeWorkspace(): Promise<Workspace> {
    const dir = await mkdtemp(path.join(tmpdir(), 'ftp-cli-'));
    const file = (relative: string) => path.join(dir, relative);
    const write = async (relative: string, content: Uint8Array | string) => {
        await mkdir(path.dirname(file(relative)), { recursive: true });
        await writeFile(file(relative), content);
        return file(relative);
    };

    await write('art/red.png', await spritePng(20, 12, 2, [255, 0, 0]));
    await write('art/green.png', await spritePng(10, 30, 0, [0, 255, 0]));
    const button = await spritePng(16, 10, 1, [250, 220, 0]);
    await write('art/ui/button.png', button);
    await write('art/ui/copy.png', button);

    return {
        dir,
        file,
        write,
        async project(fields = {}, packOptions = {}, name = 'project.ftpp') {
            const project = {
                meta: { version: '0.6.7' },
                savePath: '',
                images: ['art/red.png', 'art/green.png'],
                folders: [],
                ...fields,
                packOptions: { textureName: 'atlas', exporter: 'JSON (hash)', ...packOptions },
            };
            return write(name, JSON.stringify(project, null, 2));
        },
        async list(relative) {
            try {
                return (await readdir(file(relative))).sort();
            } catch {
                return [];
            }
        },
        async run(argv) {
            const out: string[] = [];
            const err: string[] = [];
            const env: CliEnvironment = {
                cwd: dir,
                out: (line) => out.push(line),
                err: (line) => err.push(line),
                codecs,
            };
            const code = await run(argv, env);
            return { code, out: out.join('\n'), err: err.join('\n') };
        },
        cleanup: () => rm(dir, { recursive: true, force: true }),
    };
}
