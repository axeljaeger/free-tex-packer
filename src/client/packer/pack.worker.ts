/**
 * Packs, trims and renders sheets off the main thread with OffscreenCanvas.
 * The page sends each image once as an ImageBitmap; later requests refer to it by id.
 */
import { PackError, type PixelBuffer } from '@free-tex-packer/core';
import { bitmapRenderContext, type PackEnvironment, type PackedSheet, packSheets } from './packSheets';
import type { PackRequest, PackResponse } from './protocol';

interface StoredImage {
    bitmap: ImageBitmap;
    key: string;
}

/** An image as `packSheets` sees it: the bitmap, with the key for identical detection. */
interface WorkerSprite {
    readonly width: number;
    readonly height: number;
    readonly stored: StoredImage;
}

const images = new Map<number, StoredImage>();

function context2d(canvas: OffscreenCanvas): OffscreenCanvasRenderingContext2D {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('OffscreenCanvas 2D is not available');
    return ctx;
}

const env: PackEnvironment<WorkerSprite, ImageBitmap> = {
    readPixels(sprite): PixelBuffer {
        const canvas = new OffscreenCanvas(sprite.width, sprite.height);
        const ctx = context2d(canvas);
        ctx.drawImage(sprite.stored.bitmap, 0, 0);
        return ctx.getImageData(0, 0, sprite.width, sprite.height);
    },
    imageKey: (sprite) => sprite.stored.key,
    createSheet(width, height, draw) {
        const canvas = new OffscreenCanvas(Math.max(width, 1), Math.max(height, 1));
        draw(bitmapRenderContext(context2d(canvas), (sprite) => sprite.stored.bitmap));
        return canvas.transferToImageBitmap();
    },
};

function handle(request: PackRequest): PackedSheet<ImageBitmap>[] {
    for (const imageId of request.removed) {
        images.get(imageId)?.bitmap.close();
        images.delete(imageId);
    }
    for (const { imageId, bitmap, key } of request.added) {
        images.set(imageId, { bitmap, key });
    }

    const sprites: Record<string, WorkerSprite> = {};
    for (const [path, imageId] of Object.entries(request.images)) {
        const stored = images.get(imageId);
        if (!stored) throw new Error(`Image ${path} is missing in the pack worker`);
        sprites[path] = { width: stored.bitmap.width, height: stored.bitmap.height, stored };
    }

    return packSheets(sprites, request.options, env);
}

function reply(message: PackResponse): void {
    const transfer = message.ok ? message.sheets.map((sheet) => sheet.canvas) : [];
    globalThis.postMessage(message, { transfer });
}

globalThis.addEventListener('message', (event: MessageEvent<PackRequest>) => {
    const { id } = event.data;
    try {
        reply({ id, ok: true, sheets: handle(event.data) });
    } catch (error) {
        if (error instanceof PackError) {
            reply({ id, ok: false, failure: { kind: 'size', minWidth: error.minWidth, minHeight: error.minHeight } });
        } else {
            reply({
                id,
                ok: false,
                failure: { kind: 'error', message: error instanceof Error ? error.message : String(error) },
            });
        }
    }
});
