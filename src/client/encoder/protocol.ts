import type { EncodedTexture, TextureSettings } from '@free-tex-packer/core';

export interface EncodeRequest {
    id: number;
    width: number;
    height: number;
    /** RGBA pixels; transferred to the worker. */
    data: ArrayBuffer;
    settings: TextureSettings;
}

export type EncodeResponse =
    | { id: number; ok: true; texture: EncodedTexture }
    | { id: number; ok: false; error: string };
