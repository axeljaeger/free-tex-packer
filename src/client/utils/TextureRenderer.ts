import {
    getSheetSize,
    type RenderContext,
    renderSheet,
    type SheetSizeOptions,
    type SpriteRect,
} from '@free-tex-packer/core';

/** An image loaded by the app; the loaders keep its data URL for identical detection. */
export type LoadedImage = HTMLImageElement & { _base64?: string };

function createCanvas(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    return ctx;
}

/** Draws one packed sheet into a canvas with the core renderer. */
class TextureRenderer {
    readonly buffer: HTMLCanvasElement;
    width = 0;
    height = 0;

    constructor(data: readonly SpriteRect<CanvasImageSource>[], options: SheetSizeOptions = {}) {
        this.buffer = createCanvas(0, 0);
        this.render(data, options);
    }

    static getSize(data: readonly SpriteRect[], options: SheetSizeOptions = {}): { width: number; height: number } {
        return getSheetSize(data, options);
    }

    render(data: readonly SpriteRect<CanvasImageSource>[], options: SheetSizeOptions = {}): void {
        const size = getSheetSize(data, options);
        this.width = size.width;
        this.height = size.height;
        this.buffer.width = size.width;
        this.buffer.height = size.height;

        const ctx: RenderContext<CanvasImageSource> = context2d(this.buffer);
        renderSheet(ctx, data, size, options.extrude || 0);
    }

    /** The sheet scaled by `val`; the buffer itself for 1. */
    scale(val: number): HTMLCanvasElement {
        if (val === 1) return this.buffer;

        const scaled = createCanvas(
            Math.round(this.buffer.width * val) || 1,
            Math.round(this.buffer.height * val) || 1,
        );
        context2d(scaled).drawImage(
            this.buffer,
            0,
            0,
            this.buffer.width,
            this.buffer.height,
            0,
            0,
            scaled.width,
            scaled.height,
        );
        return scaled;
    }
}

/** Reads the RGBA pixels of an image through a canvas. */
export function readPixels(image: CanvasImageSource & { width: number; height: number }): ImageData {
    const canvas = createCanvas(image.width, image.height);
    const ctx = context2d(canvas);
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, image.width, image.height);
}

/** A copy of `canvas` with `filter` applied. */
export function applyFilter(
    filter: { apply(pixels: ImageData): ImageData },
    canvas: HTMLCanvasElement,
): HTMLCanvasElement {
    const result = createCanvas(canvas.width, canvas.height);
    const pixels = context2d(canvas).getImageData(0, 0, canvas.width, canvas.height);
    context2d(result).putImageData(filter.apply(pixels), 0, 0);
    return result;
}

export default TextureRenderer;
