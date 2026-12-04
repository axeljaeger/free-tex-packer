import { type PackOptions, PackError } from '@free-tex-packer/core';
import type { ImageMap, LoadedImage } from '../types';
import { context2d, createCanvas, readPixels } from '../utils/canvas';
import { bitmapRenderContext, type PackedSheet, packSheets } from './packSheets';
import type { PackFailure, PackRequest, PackResponse, WorkerImage } from './protocol';

export type { PackedRect, PackedSheet } from './packSheets';
export { needsRepack } from './packSheets';

/** A sheet as the page shows and exports it. */
export type Sheet = PackedSheet<HTMLCanvasElement>;

/** Packing failed; `failure.kind === 'size'` means a sprite does not fit into the sheet size. */
export class PackFailedError extends Error {
    constructor(readonly failure: PackFailure) {
        super(
            failure.kind === 'size'
                ? `Sheet size must be at least ${failure.minWidth}x${failure.minHeight}`
                : failure.message,
        );
        this.name = 'PackFailedError';
    }
}

function bitmapToCanvas(sheet: PackedSheet<ImageBitmap>): Sheet {
    const canvas = createCanvas(sheet.width, sheet.height);
    context2d(canvas).drawImage(sheet.canvas, 0, 0);
    sheet.canvas.close();
    return { ...sheet, canvas };
}

/** Packs on the main thread; used where workers cannot render (no OffscreenCanvas). */
function packOnMainThread(images: ImageMap, options: PackOptions): Sheet[] {
    try {
        return packSheets<LoadedImage, HTMLCanvasElement>(images, options, {
            readPixels: (image) => readPixels(image.bitmap),
            imageKey: (image) => image.key,
            createSheet(width, height, draw) {
                const canvas = createCanvas(width, height);
                draw(bitmapRenderContext(context2d(canvas), (image: LoadedImage) => image.bitmap));
                return canvas;
            },
        });
    } catch (error) {
        if (error instanceof PackError) {
            throw new PackFailedError({ kind: 'size', minWidth: error.minWidth, minHeight: error.minHeight });
        }
        throw error;
    }
}

export function canPackInWorker(): boolean {
    return (
        typeof Worker !== 'undefined' &&
        typeof OffscreenCanvas !== 'undefined' &&
        typeof createImageBitmap !== 'undefined'
    );
}

/** Talks to the pack worker. Each image is sent once; later packs refer to it by id. */
class PackWorkerClient {
    private readonly worker: Worker;
    private readonly ids = new WeakMap<LoadedImage, number>();
    /** Ids the worker holds. */
    private readonly sent = new Set<number>();
    private nextImageId = 1;
    private nextRequestId = 1;
    private readonly pending = new Map<
        number,
        { resolve: (sheets: Sheet[]) => void; reject: (error: Error) => void }
    >();
    /** Set once the worker failed to start or to run; packing then stays on the main thread. */
    broken = false;

    constructor() {
        this.worker = new Worker(new URL('./pack.worker.ts', import.meta.url), { type: 'module' });
        this.worker.addEventListener('message', (event: MessageEvent<PackResponse>) => this.onMessage(event.data));
        this.worker.addEventListener('error', (event) => {
            this.broken = true;
            const error = new Error(event.message || 'Pack worker failed to start');
            for (const request of this.pending.values()) request.reject(error);
            this.pending.clear();
            this.worker.terminate();
        });
    }

    private onMessage(message: PackResponse): void {
        const request = this.pending.get(message.id);
        if (!request) return;
        this.pending.delete(message.id);
        if (message.ok) request.resolve(message.sheets.map(bitmapToCanvas));
        else request.reject(new PackFailedError(message.failure));
    }

    private idOf(image: LoadedImage): number {
        let id = this.ids.get(image);
        if (id === undefined) {
            id = this.nextImageId++;
            this.ids.set(image, id);
        }
        return id;
    }

    async pack(images: ImageMap, options: PackOptions): Promise<Sheet[]> {
        const request: PackRequest = { id: this.nextRequestId++, images: {}, added: [], removed: [], options };
        const used = new Set<number>();

        for (const [path, image] of Object.entries(images)) {
            const imageId = this.idOf(image);
            request.images[path] = imageId;
            used.add(imageId);
            if (!this.sent.has(imageId)) {
                const added: WorkerImage = { imageId, bitmap: await createImageBitmap(image.bitmap), key: image.key };
                request.added.push(added);
                this.sent.add(imageId);
            }
        }
        for (const imageId of this.sent) {
            if (!used.has(imageId)) {
                request.removed.push(imageId);
                this.sent.delete(imageId);
            }
        }

        return new Promise((resolve, reject) => {
            this.pending.set(request.id, { resolve, reject });
            this.worker.postMessage(
                request,
                request.added.map((item) => item.bitmap),
            );
        });
    }
}

let client: PackWorkerClient | null = null;

/**
 * Packs `images` into sheets and renders them, in a worker where the browser
 * supports OffscreenCanvas, otherwise on the main thread.
 * Rejects with `PackFailedError` when the sheet size is too small.
 */
export async function packImagesToSheets(images: ImageMap, options: PackOptions): Promise<Sheet[]> {
    if (Object.keys(images).length === 0) return [];

    if (canPackInWorker() && !client?.broken) {
        client ??= new PackWorkerClient();
        try {
            return await client.pack(images, options);
        } catch (error) {
            if (error instanceof PackFailedError || !client.broken) throw error;
            // The worker could not start (for example a blocked module worker): pack here instead.
        }
    }
    return packOnMainThread(images, options);
}
