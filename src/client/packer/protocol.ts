import type { PackOptions } from '@free-tex-packer/core';
import type { PackedSheet } from './packSheets';

/** An image the worker does not have yet. Its bitmap is transferred. */
export interface WorkerImage {
    imageId: number;
    bitmap: ImageBitmap;
    /** Equal for equal images (the data URL); used by "detect identical". */
    key: string;
}

export interface PackRequest {
    id: number;
    /** The images to pack, by path, as ids of images the worker has. */
    images: Record<string, number>;
    added: WorkerImage[];
    /** Ids of images the worker can forget. */
    removed: number[];
    options: PackOptions;
}

export type PackFailure = { kind: 'size'; minWidth: number; minHeight: number } | { kind: 'error'; message: string };

export type PackResponse =
    | { id: number; ok: true; sheets: PackedSheet<ImageBitmap>[] }
    | { id: number; ok: false; failure: PackFailure };
