import type { Filter, PixelBuffer, SpriteFrame } from '@free-tex-packer/core';

export function createCanvas(width: number, height: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    return ctx;
}

/** Reads the RGBA pixels of an image through a canvas. */
export function readPixels(image: CanvasImageSource & { width: number; height: number }): ImageData {
    const canvas = createCanvas(image.width, image.height);
    const ctx = context2d(canvas);
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, image.width, image.height);
}

/** A canvas with the given pixels. */
export function pixelsToCanvas(pixels: PixelBuffer): HTMLCanvasElement {
    const canvas = createCanvas(pixels.width, pixels.height);
    context2d(canvas).putImageData(
        new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height),
        0,
        0,
    );
    return canvas;
}

/** A copy of `canvas` with `filter` applied. */
export function applyFilter(filter: Filter, canvas: HTMLCanvasElement): HTMLCanvasElement {
    return pixelsToCanvas(filter.apply(readPixels(canvas)));
}

/** `canvas` scaled by `scale`; the canvas itself for 1. */
export function scaleCanvas(canvas: HTMLCanvasElement, scale: number): HTMLCanvasElement {
    if (scale === 1) return canvas;

    const scaled = createCanvas(Math.round(canvas.width * scale) || 1, Math.round(canvas.height * scale) || 1);
    context2d(scaled).drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, scaled.width, scaled.height);
    return scaled;
}

/**
 * Draws one sprite of `sheet` into `buffer`, rotated back to how it was added.
 * The buffer gets the original image size with the trimmed margins, or only the
 * trimmed area with `keepTrim` for a trimmed sprite. `inverseRotation` is for
 * sheets whose tool rotated sprites the other way round.
 */
export function drawSprite(
    buffer: HTMLCanvasElement,
    sheet: CanvasImageSource,
    sprite: SpriteFrame,
    { keepTrim = false, inverseRotation = false }: { keepTrim?: boolean; inverseRotation?: boolean } = {},
): void {
    const trimmed = sprite.trimmed && keepTrim;
    const { frame, spriteSourceSize: source, sourceSize } = sprite;
    buffer.width = trimmed ? source.w : sourceSize.w;
    buffer.height = trimmed ? source.h : sourceSize.h;

    const ctx = context2d(buffer);
    ctx.clearRect(0, 0, buffer.width, buffer.height);

    if (sprite.rotated) {
        ctx.save();
        ctx.translate(source.x + source.w / 2, source.y + source.h / 2);
        ctx.rotate(inverseRotation ? Math.PI / 2 : -Math.PI / 2);
        const dx = trimmed ? source.y - source.h / 2 : -source.h / 2;
        const dy = trimmed ? -(source.x + source.w / 2) : -source.w / 2;
        ctx.drawImage(sheet, frame.x, frame.y, frame.h, frame.w, dx, dy, source.h, source.w);
        ctx.restore();
    } else {
        const dx = trimmed ? 0 : source.x;
        const dy = trimmed ? 0 : source.y;
        ctx.drawImage(sheet, frame.x, frame.y, frame.w, frame.h, dx, dy, source.w, source.h);
    }
}
