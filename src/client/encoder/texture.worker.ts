/**
 * Encodes sheets off the main thread. The codecs load their WebAssembly on
 * first use, so the worker only fetches the encoder of the chosen format.
 */
import { createCodecs } from '@free-tex-packer/codecs';
import { encodeTexture } from '@free-tex-packer/core';
import type { WorkerRequest, WorkerResponse, WorkerResult } from './protocol';

const codecs = createCodecs();

function transferOf(result: WorkerResult): ArrayBuffer[] {
    const buffer = 'bytes' in result ? result.bytes.buffer : result.image.data.buffer;
    return [buffer as ArrayBuffer];
}

function reply(message: WorkerResponse): void {
    globalThis.postMessage(message, { transfer: message.ok ? transferOf(message.result) : [] });
}

async function handle({ kind, width, height, data, settings }: WorkerRequest): Promise<WorkerResult> {
    const texture = await encodeTexture({ width, height, data: new Uint8ClampedArray(data) }, settings, codecs);
    if (kind === 'encode') return texture;
    return { image: await codecs.decode(texture), byteLength: texture.bytes.byteLength };
}

globalThis.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
    const { id } = event.data;
    handle(event.data).then(
        (result) => reply({ id, ok: true, result }),
        (error: unknown) => reply({ id, ok: false, error: error instanceof Error ? error.message : String(error) }),
    );
});
