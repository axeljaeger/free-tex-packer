import type { EncodedTexture, PixelBuffer, TextureSettings } from '@free-tex-packer/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PackFailedError, packImagesToSheets, type Sheet } from '../packer';
import { addImages, setPackOptions, useAppStore } from '../store/appStore';
import { memoryStorage } from '../test-support/memoryStorage';
import type { LoadedImage, OutputFile } from '../types';
import I18 from '../utils/I18';
import { exportSheets, startController, startExport } from './controller';

const downloader = vi.hoisted(() => ({
    prepare: vi.fn<(savePath: string) => Promise<boolean>>(),
    run: vi.fn<(files: readonly OutputFile[], fileName: string, savePath?: string) => Promise<void>>(),
}));

vi.mock('platform/Downloader', () => ({ default: downloader }));
vi.mock('platform/Controller', () => ({ default: { init() {}, updateLocale() {} } }));

vi.mock('../packer', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../packer')>()),
    packImagesToSheets: vi.fn(),
}));

// The encoder worker: a texture of 1 byte per pixel, with the format's extension.
vi.mock('../encoder', () => ({
    encodeInWorker: vi.fn(
        async (pixels: PixelBuffer, settings: TextureSettings): Promise<EncodedTexture> => ({
            bytes: new Uint8Array(pixels.width * pixels.height),
            format: settings.textureFormat,
            ext: settings.textureFormat,
            mime: `image/${settings.textureFormat}`,
            pixelFormat: 'RGBA8888',
            width: pixels.width,
            height: pixels.height,
        }),
    ),
    previewInWorker: vi.fn(),
}));

// No DOM: a "canvas" is its size, and its pixels are empty.
vi.mock('../utils/canvas', () => ({
    readPixels: (canvas: { width: number; height: number }) => ({
        width: canvas.width,
        height: canvas.height,
        data: new Uint8ClampedArray(canvas.width * canvas.height * 4),
    }),
    scaleCanvas: (canvas: unknown) => canvas,
    applyFilter: (_filter: unknown, canvas: unknown) => canvas,
    pixelsToCanvas: (pixels: unknown) => pixels,
}));

const pack = vi.mocked(packImagesToSheets);
const initial = useAppStore.getState();

function sheet(width: number, height: number, names: string[] = ['hero']): Sheet {
    return {
        width,
        height,
        canvas: { width, height } as HTMLCanvasElement,
        rects: names.map((name, ix) => ({
            name,
            file: `${name}.png`,
            image: null,
            frame: { x: ix * 8, y: 0, w: 8, h: 8 },
            spriteSourceSize: { x: 0, y: 0, w: 8, h: 8 },
            sourceSize: { w: 8, h: 8 },
            rotated: false,
            trimmed: false,
        })),
    };
}

/** Lets scheduled packs and their promises run. */
async function settle(): Promise<void> {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

let stop: () => void = () => {};

beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    useAppStore.setState(initial, true);
    I18.setStrings({
        INVALID_SIZE_ERROR: 'Invalid size: at least %dx%d',
        NO_IMAGES_ERROR: 'No images',
        SAVE_PATH_DENIED: 'No access to %s',
        EXPORTER_ERROR: 'Export failed: %s',
    });
    pack.mockReset();
    downloader.prepare.mockReset().mockResolvedValue(true);
    downloader.run.mockReset().mockResolvedValue();
});

afterEach(() => {
    stop();
    vi.unstubAllGlobals();
});

describe('packing', () => {
    it('packs once per batch of changes and drops a result that a newer change outdated', async () => {
        const first = deferred<Sheet[]>();
        pack.mockResolvedValueOnce([])
            .mockReturnValueOnce(first.promise)
            .mockResolvedValueOnce([sheet(16, 16)]);
        stop = startController();
        await settle();
        pack.mockClear();

        addImages({ 'hero.png': {} as LoadedImage });
        await settle();
        expect(pack).toHaveBeenCalledTimes(1);

        // Two layout changes while the first pack runs: one more pack follows, with both.
        setPackOptions({ padding: 2 });
        setPackOptions({ padding: 4 });
        first.resolve([sheet(8, 8)]);
        await settle();

        expect(pack).toHaveBeenCalledTimes(2);
        expect(pack.mock.calls[1]?.[1].padding).toBe(4);
        expect(useAppStore.getState().sheets.map((item) => item.width)).toEqual([16]);
        expect(useAppStore.getState().shader.visible).toBe(false);
    });

    it('does not repack for options that only change the export', async () => {
        pack.mockResolvedValue([]);
        stop = startController();
        await settle();
        pack.mockClear();

        setPackOptions({ textureName: 'atlas', fileName: 'atlas' });
        await settle();
        expect(pack).not.toHaveBeenCalled();
    });

    it('explains a sheet size that is too small', async () => {
        pack.mockRejectedValue(new PackFailedError({ kind: 'size', minWidth: 64, minHeight: 32 }));
        stop = startController();
        await settle();
        expect(useAppStore.getState().message?.content).toBe('Invalid size: at least 64x32');
        expect(useAppStore.getState().shader.visible).toBe(false);
    });
});

describe('export', () => {
    it('writes an image and a data file per sheet, numbered when there are several', async () => {
        setPackOptions({ textureName: 'atlas', textureFormat: 'webp', exporter: 'JSON (hash)' });
        useAppStore.setState({ sheets: [sheet(16, 8, ['a', 'b']), sheet(8, 8, ['c'])] });

        const files = await exportSheets();

        expect(files.map((file) => file.name)).toEqual([
            'atlas-0.webp',
            'atlas-0.json',
            'atlas-1.webp',
            'atlas-1.json',
        ]);
        expect(files[0]).toMatchObject({ base64: true });
        const data = JSON.parse(files[1]?.content ?? '{}');
        expect(Object.keys(data.frames)).toEqual(['a.png', 'b.png']);
        expect(data.meta).toMatchObject({ image: 'atlas-0.webp', size: { w: 16, h: 8 } });
    });

    it('adds the fallback image and names it in the data file', async () => {
        setPackOptions({ textureName: 'atlas', textureFormat: 'webp', fallbackFormat: 'png', exporter: 'JSON (hash)' });
        useAppStore.setState({ sheets: [sheet(8, 8)] });

        const files = await exportSheets();

        expect(files.map((file) => file.name)).toEqual(['atlas.webp', 'atlas.png', 'atlas.json']);
        const data = JSON.parse(files[2]?.content ?? '{}');
        expect(data.meta.fallback).toMatchObject({ image: 'atlas.png' });
    });

    it('asks for the save folder before encoding and hands the files to the downloader', async () => {
        setPackOptions({ fileName: 'result', savePath: 'sprites' });
        useAppStore.setState({ sheets: [sheet(8, 8)] });

        await startExport();

        expect(downloader.prepare).toHaveBeenCalledWith('sprites');
        expect(downloader.run).toHaveBeenCalledTimes(1);
        const [files, fileName, savePath] = downloader.run.mock.calls[0] ?? [];
        expect(files?.map((file) => file.name)).toEqual(['texture.png', 'texture.json']);
        expect([fileName, savePath]).toEqual(['result', 'sprites']);
        expect(useAppStore.getState().shader.visible).toBe(false);
    });

    it('stops when the folder access is refused, or when there is nothing to export', async () => {
        await startExport();
        expect(useAppStore.getState().message?.content).toBe('No images');
        useAppStore.setState({ message: null, sheets: [sheet(8, 8)] });

        setPackOptions({ savePath: 'sprites' });
        downloader.prepare.mockResolvedValue(false);
        await startExport();
        expect(useAppStore.getState().message?.content).toBe('No access to sprites');
        expect(downloader.run).not.toHaveBeenCalled();
    });

    it('reports a failing download', async () => {
        useAppStore.setState({ sheets: [sheet(8, 8)] });
        downloader.run.mockRejectedValue(new Error('disk full'));
        await startExport();
        expect(useAppStore.getState().message?.content).toBe('Export failed: disk full');
        expect(useAppStore.getState().shader.visible).toBe(false);
    });
});
