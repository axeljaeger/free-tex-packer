import type { EncodedTexture, RgbaImage, TextureSettings } from '@free-tex-packer/core';

export interface WorkerRequest {
    id: number;
    /** `encode` returns the file; `preview` encodes, decodes again and returns the pixels. */
    kind: 'encode' | 'preview';
    width: number;
    height: number;
    /** RGBA pixels; transferred to the worker. */
    data: ArrayBuffer;
    settings: TextureSettings;
}

/** What a compressed sheet looks like after decoding, and how big its file is. */
export interface TexturePreview {
    image: RgbaImage;
    byteLength: number;
}

export type WorkerResult = EncodedTexture | TexturePreview;

export type WorkerResponse = { id: number; ok: true; result: WorkerResult } | { id: number; ok: false; error: string };
