import {
    applyTextureConstraints,
    getExporterByType,
    getPackerByType,
    getSheetSize,
    type ImageSize,
    type PackOptions,
    type PackSettings,
    type PixelBuffer,
    packImages,
    type RenderContext,
    renderSheet,
    type SheetSizeOptions,
    type SpriteRect,
} from '@free-tex-packer/core';

/** A placed sprite without its image, so it can travel between worker and page. */
export type PackedRect = SpriteRect<null>;

/** One packed sheet: where each sprite went and the rendered pixels. */
export interface PackedSheet<TCanvas> {
    rects: PackedRect[];
    width: number;
    height: number;
    canvas: TCanvas;
}

/** The pack settings and sheet size options as `packImages` and the renderer need them. */
export type EffectivePackOptions = PackSettings & SheetSizeOptions;

/** The pack options that change the packed layout or the rendered sheet. */
const LAYOUT_OPTION_KEYS = [
    'width',
    'height',
    'fixedSize',
    'powerOfTwo',
    'padding',
    'extrude',
    'allowRotation',
    'allowTrim',
    'alphaThreshold',
    'detectIdentical',
    'packer',
    'packerMethod',
    'exporter',
    'textureFormat',
    'ktx2Mipmaps',
] as const satisfies readonly (keyof PackOptions)[];

/** True when going from `a` to `b` needs a new pack; other options only affect the export. */
export function needsRepack(a: PackOptions, b: PackOptions): boolean {
    return LAYOUT_OPTION_KEYS.some((key) => a[key] !== b[key]);
}

/**
 * The options to pack with: the exporter's limits on trim and rotation and
 * what the texture format needs, such as KTX2 block sizes.
 */
export function effectivePackOptions(options: PackOptions): EffectivePackOptions {
    const exporter = getExporterByType(options.exporter);
    const constrained = applyTextureConstraints(options, options).options;
    return {
        width: constrained.width,
        height: constrained.height,
        fixedSize: constrained.fixedSize,
        powerOfTwo: constrained.powerOfTwo,
        padding: constrained.padding,
        extrude: constrained.extrude,
        sizeMultiple: constrained.sizeMultiple,
        allowTrim: constrained.allowTrim && (exporter?.allowTrim ?? true),
        allowRotation: constrained.allowRotation && (exporter?.allowRotation ?? true),
        alphaThreshold: constrained.alphaThreshold,
        detectIdentical: constrained.detectIdentical,
        packer: getPackerByType(constrained.packer),
        packerMethod: constrained.packerMethod,
    };
}

/**
 * A render context that draws each sprite with its bitmap: the core renderer
 * passes the sprite itself as the image.
 */
export function bitmapRenderContext<TSprite>(
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    bitmapOf: (sprite: TSprite) => CanvasImageSource,
): RenderContext<TSprite> {
    return {
        save: () => ctx.save(),
        restore: () => ctx.restore(),
        translate: (x, y) => ctx.translate(x, y),
        rotate: (angle) => ctx.rotate(angle),
        clearRect: (x, y, w, h) => ctx.clearRect(x, y, w, h),
        drawImage: (sprite, sx, sy, sw, sh, dx, dy, dw, dh) =>
            ctx.drawImage(bitmapOf(sprite), sx, sy, sw, sh, dx, dy, dw, dh),
    };
}

/** What packing needs from the place it runs in: the page, or a worker with OffscreenCanvas. */
export interface PackEnvironment<TImage, TCanvas> {
    readPixels(image: TImage): PixelBuffer;
    /** Equal for images with equal pixels; used by "detect identical". */
    imageKey(image: TImage): unknown;
    /** Creates a canvas of the given size and lets `draw` render into it. */
    createSheet(width: number, height: number, draw: (ctx: RenderContext<TImage>) => void): TCanvas;
}

function withoutImage<TImage>(rect: SpriteRect<TImage>): PackedRect {
    const { image: _image, identical: _identical, ...rest } = rect;
    return { ...rest, image: null };
}

/**
 * Packs `images` and renders each sheet. Throws `PackError` when a sprite
 * does not fit into the sheet size.
 */
export function packSheets<TImage extends ImageSize, TCanvas>(
    images: Readonly<Record<string, TImage>>,
    options: PackOptions,
    env: PackEnvironment<TImage, TCanvas>,
): PackedSheet<TCanvas>[] {
    if (Object.keys(images).length === 0) return [];

    const settings = effectivePackOptions(options);
    const result = packImages(images, settings, {
        readPixels: (image) => env.readPixels(image),
        imageKey: (image) => env.imageKey(image),
    });

    return result.map((rects) => {
        const size = getSheetSize(rects, settings);
        const canvas = env.createSheet(size.width, size.height, (ctx) =>
            renderSheet(ctx, rects, size, settings.extrude || 0),
        );
        return { rects: rects.map(withoutImage), width: size.width, height: size.height, canvas };
    });
}
