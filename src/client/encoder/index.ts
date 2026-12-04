import type { EncodedTexture, PixelBuffer, TextureSettings } from '@free-tex-packer/core';
import type { TexturePreview, WorkerRequest, WorkerResponse, WorkerResult } from './protocol';

export type { TexturePreview } from './protocol';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (result: WorkerResult) => void; reject: (error: Error) => void }>();

function getWorker(): Worker {
    if (worker) return worker;

    worker = new Worker(new URL('./texture.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
        const message = event.data;
        const request = pending.get(message.id);
        if (!request) return;
        pending.delete(message.id);
        if (message.ok) request.resolve(message.result);
        else request.reject(new Error(message.error));
    });
    worker.addEventListener('error', (event) => {
        // A worker that fails to load cannot answer; fail everything that waits and start over next time.
        const error = new Error(event.message || 'Texture encoder failed to start');
        for (const request of pending.values()) request.reject(error);
        pending.clear();
        worker?.terminate();
        worker = null;
    });
    return worker;
}

/** Picks the texture settings out of the pack options, so only plain data goes to the worker. */
function textureSettings(options: TextureSettings): TextureSettings {
    return {
        textureFormat: options.textureFormat,
        textureQuality: options.textureQuality,
        textureLossless: options.textureLossless,
        pngOptimizeLevel: options.pngOptimizeLevel,
        ktx2Mode: options.ktx2Mode,
        ktx2Mipmaps: options.ktx2Mipmaps,
        ktx2Zstd: options.ktx2Zstd,
        premultiplyAlpha: options.premultiplyAlpha,
        fallbackFormat: options.fallbackFormat,
    };
}

function run(kind: WorkerRequest['kind'], pixels: PixelBuffer, settings: TextureSettings): Promise<WorkerResult> {
    const id = nextId++;
    // A copy, so `pixels` stays usable after the transfer.
    const data = pixels.data.slice().buffer;
    const request: WorkerRequest = {
        id,
        kind,
        width: pixels.width,
        height: pixels.height,
        data,
        settings: textureSettings(settings),
    };

    return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        getWorker().postMessage(request, [data]);
    });
}

/** Encodes one sheet in the encoder worker. */
export async function encodeInWorker(pixels: PixelBuffer, settings: TextureSettings): Promise<EncodedTexture> {
    return (await run('encode', pixels, settings)) as EncodedTexture;
}

/** Encodes one sheet and decodes it again, to show the compression artifacts. */
export async function previewInWorker(pixels: PixelBuffer, settings: TextureSettings): Promise<TexturePreview> {
    return (await run('preview', pixels, settings)) as TexturePreview;
}
