import type { SpriteRect } from './types';

export interface SheetSizeOptions {
    width?: number;
    height?: number;
    fixedSize?: boolean;
    powerOfTwo?: boolean;
    padding?: number;
    extrude?: number;
    /** Rounds width and height up to a multiple of this, such as 4 for block-compressed KTX2. */
    sizeMultiple?: number;
}

/** The smallest power of two that is at least `value`. */
export function nextPowerOfTwo(value: number): number {
    const exponent = Math.round(Math.log(value) / Math.log(2));
    const candidate = 2 ** exponent;
    return candidate < value ? 2 ** (exponent + 1) : candidate;
}

/** The size of the sheet that holds `data`: the fixed size, or the bounding box plus padding. */
export function getSheetSize(
    data: readonly SpriteRect[],
    options: SheetSizeOptions = {},
): { width: number; height: number } {
    let width = options.width || 0;
    let height = options.height || 0;

    if (!options.fixedSize) {
        width = 0;
        height = 0;

        for (const item of data) {
            const w = item.frame.x + (item.rotated ? item.frame.h : item.frame.w);
            const h = item.frame.y + (item.rotated ? item.frame.w : item.frame.h);
            width = Math.max(width, w);
            height = Math.max(height, h);
        }

        const margin = (options.padding || 0) + (options.extrude || 0);
        width += margin;
        height += margin;
    }

    if (options.powerOfTwo) {
        width = nextPowerOfTwo(width);
        height = nextPowerOfTwo(height);
    }

    const multiple = options.sizeMultiple || 1;
    if (multiple > 1) {
        width = Math.ceil(width / multiple) * multiple;
        height = Math.ceil(height / multiple) * multiple;
    }

    return { width, height };
}

/** The 2D context methods the renderer uses; both canvas and OffscreenCanvas contexts have them. */
export interface RenderContext<TImage> {
    save(): void;
    restore(): void;
    translate(x: number, y: number): void;
    rotate(angle: number): void;
    clearRect(x: number, y: number, w: number, h: number): void;
    drawImage(
        image: TImage,
        sx: number,
        sy: number,
        sw: number,
        sh: number,
        dx: number,
        dy: number,
        dw: number,
        dh: number,
    ): void;
}

/** Repeats the outermost pixels of a sprite `extrude` times around it, against bleeding when filtering. */
function renderExtrude<TImage>(ctx: RenderContext<TImage>, item: SpriteRect<TImage>, extrude: number): void {
    if (!extrude) return;

    const dx = item.rotated ? 0 : item.frame.x;
    const dy = item.rotated ? 0 : item.frame.y;
    const { frame, sourceSize, spriteSourceSize } = item;
    const img = item.image;

    // Corners
    ctx.drawImage(img, 0, 0, 1, 1, dx - extrude, dy - extrude, extrude, extrude);
    ctx.drawImage(img, 0, sourceSize.h - 1, 1, 1, dx - extrude, dy + frame.h, extrude, extrude);
    ctx.drawImage(img, sourceSize.w - 1, 0, 1, 1, dx + frame.w, dy - extrude, extrude, extrude);
    ctx.drawImage(img, sourceSize.w - 1, sourceSize.h - 1, 1, 1, dx + frame.w, dy + frame.h, extrude, extrude);

    // Borders
    ctx.drawImage(img, 0, spriteSourceSize.y, 1, spriteSourceSize.h, dx - extrude, dy, extrude, frame.h);
    ctx.drawImage(img, sourceSize.w - 1, spriteSourceSize.y, 1, spriteSourceSize.h, dx + frame.w, dy, extrude, frame.h);
    ctx.drawImage(img, spriteSourceSize.x, 0, spriteSourceSize.w, 1, dx, dy - extrude, frame.w, extrude);
    ctx.drawImage(img, spriteSourceSize.x, sourceSize.h - 1, spriteSourceSize.w, 1, dx, dy + frame.h, frame.w, extrude);
}

function renderItem<TImage>(ctx: RenderContext<TImage>, item: SpriteRect<TImage>, extrude: number): void {
    if (item.skipRender) return;

    const { frame, spriteSourceSize } = item;

    if (item.rotated) {
        ctx.save();
        ctx.translate(frame.x + frame.h, frame.y);
        ctx.rotate(Math.PI / 2);
        renderExtrude(ctx, item, extrude);
        ctx.drawImage(
            item.image,
            spriteSourceSize.x,
            spriteSourceSize.y,
            spriteSourceSize.w,
            spriteSourceSize.h,
            0,
            0,
            frame.w,
            frame.h,
        );
        ctx.restore();
    } else {
        renderExtrude(ctx, item, extrude);
        ctx.drawImage(
            item.image,
            spriteSourceSize.x,
            spriteSourceSize.y,
            spriteSourceSize.w,
            spriteSourceSize.h,
            frame.x,
            frame.y,
            frame.w,
            frame.h,
        );
    }
}

/** Draws all sprites of one sheet into `ctx`, which must already have the size from `getSheetSize`. */
export function renderSheet<TImage>(
    ctx: RenderContext<TImage>,
    data: readonly SpriteRect<TImage>[],
    size: { width: number; height: number },
    extrude = 0,
): void {
    ctx.clearRect(0, 0, size.width, size.height);
    for (const item of data) {
        renderItem(ctx, item, extrude);
    }
}
