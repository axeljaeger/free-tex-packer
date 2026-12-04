/**
 * Encodes sheets off the main thread. The codecs load their WebAssembly on
 * first use, so the worker only fetches the encoder of the chosen format.
 */
import { createCodecs } from '@free-tex-packer/codecs';
import { encodeTexture } from '@free-tex-packer/core';
import type { EncodeRequest, EncodeResponse } from './protocol';

const codecs = createCodecs();

function reply(message: EncodeResponse): void {
    const transfer = message.ok ? [message.texture.bytes.buffer as ArrayBuffer] : [];
    globalThis.postMessage(message, { transfer });
}

globalThis.addEventListener('message', (event: MessageEvent<EncodeRequest>) => {
    const { id, width, height, data, settings } = event.data;
    encodeTexture({ width, height, data: new Uint8ClampedArray(data) }, settings, codecs).then(
        (texture) => reply({ id, ok: true, texture }),
        (error: unknown) => reply({ id, ok: false, error: error instanceof Error ? error.message : String(error) }),
    );
});
