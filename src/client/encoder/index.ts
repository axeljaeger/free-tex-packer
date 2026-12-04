import type { EncodedTexture, PixelBuffer, TextureSettings } from '@free-tex-packer/core';
import type { EncodeRequest, EncodeResponse } from './protocol';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (texture: EncodedTexture) => void; reject: (error: Error) => void }>();

function getWorker(): Worker {
    if (worker) return worker;

    worker = new Worker(new URL('./texture.worker.ts', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (event: MessageEvent<EncodeResponse>) => {
        const message = event.data;
        const request = pending.get(message.id);
        if (!request) return;
        pending.delete(message.id);
        if (message.ok) request.resolve(message.texture);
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
    };
}

/** Encodes one sheet in the encoder worker. The pixel buffer is copied, so `pixels` stays usable. */
export function encodeInWorker(pixels: PixelBuffer, settings: TextureSettings): Promise<EncodedTexture> {
    const id = nextId++;
    const data = pixels.data.slice().buffer;
    const request: EncodeRequest = {
        id,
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
