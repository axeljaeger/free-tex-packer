import MaxRectsBin from './packers/MaxRectsBin';
import OptimalPacker from './packers/OptimalPacker';
import packers from './packers';
import type { PackerClass } from './packers/Packer';
import { getSheetSize, nextPowerOfTwo } from './sheet';
import { trimRects } from './trim';
import type { ImageSize, PixelBuffer, SpriteRect } from './types';

/** The settings that affect packing; the UI's pack options satisfy this. */
export interface PackSettings {
    /** Maximum sheet size; 0 means unbounded (the sum of all sprite sizes). */
    width?: number;
    height?: number;
    fixedSize?: boolean;
    powerOfTwo?: boolean;
    padding?: number;
    extrude?: number;
    /** Sheet sizes are rounded up to a multiple of this (see `applyTextureConstraints`). */
    sizeMultiple?: number;
    allowTrim?: boolean;
    /** Alpha at or below this value counts as transparent when trimming. */
    alphaThreshold?: number;
    allowRotation?: boolean;
    detectIdentical?: boolean;
    packer?: PackerClass | null;
    packerMethod?: string;
}

export interface PackHooks<TImage> {
    /** Reads the pixels of an image; needed when `allowTrim` is on. */
    readPixels?: (image: TImage) => PixelBuffer;
    /**
     * A value that is equal for images with equal pixels, such as their data URL;
     * used by `detectIdentical`. Defaults to the image itself.
     */
    imageKey?: (image: TImage) => unknown;
}

/** Packing cannot start or cannot finish with the given sheet size. */
export class PackError extends Error {
    constructor(
        readonly code: 'INVALID_SIZE',
        readonly minWidth: number,
        readonly minHeight: number,
    ) {
        super(`Sheet size must be at least ${minWidth}x${minHeight}`);
        this.name = 'PackError';
    }
}

interface PackerCombo {
    packerClass: PackerClass;
    packerMethod: string;
    allowRotation: boolean;
}

/**
 * Removes sprites whose image equals an earlier one. Each removed sprite gets
 * `identical` set to the sprite it duplicates.
 */
export function detectIdentical<TImage>(
    rects: SpriteRect<TImage>[],
    imageKey: (image: TImage) => unknown,
): { rects: SpriteRect<TImage>[]; identical: SpriteRect<TImage>[] } {
    const identical: SpriteRect<TImage>[] = [];

    for (let i = 0; i < rects.length; i++) {
        const rect1 = rects[i];
        if (!rect1 || identical.includes(rect1)) continue;
        const key = imageKey(rect1.image);
        for (let n = i + 1; n < rects.length; n++) {
            const rect2 = rects[n];
            if (rect2 && !identical.includes(rect2) && imageKey(rect2.image) === key) {
                rect2.identical = rect1;
                identical.push(rect2);
            }
        }
    }

    const remaining = rects.filter((rect) => !identical.includes(rect));
    return { rects: remaining, identical };
}

/**
 * Adds a clone, with `skipRender`, for every identical sprite whose original was
 * placed in `rects`, and removes those sprites from `identical`.
 */
export function applyIdentical<TImage>(
    rects: SpriteRect<TImage>[],
    identical: SpriteRect<TImage>[],
): SpriteRect<TImage>[] {
    const clones: SpriteRect<TImage>[] = [];
    const placed: SpriteRect<TImage>[] = [];

    for (const item of identical) {
        const rect = item.identical && rects.includes(item.identical) ? item.identical : undefined;
        if (!rect) continue;

        clones.push({
            ...rect,
            name: item.name,
            image: item.image,
            originalFile: item.file,
            skipRender: true,
            cloned: true,
        });
        placed.push(item);
    }

    for (const item of placed) {
        identical.splice(identical.indexOf(item), 1);
    }

    rects.push(...clones);
    return rects;
}

function cloneRect<TImage>(rect: SpriteRect<TImage>): SpriteRect<TImage> {
    return {
        ...rect,
        frame: { ...rect.frame },
        spriteSourceSize: { ...rect.spriteSourceSize },
        sourceSize: { ...rect.sourceSize },
    };
}

function allPackerCombos(allowRotation: boolean): PackerCombo[] {
    const combos: PackerCombo[] = [];
    for (const packerClass of packers) {
        if (packerClass === OptimalPacker) continue;
        for (const packerMethod of Object.values(packerClass.methods)) {
            combos.push({ packerClass, packerMethod, allowRotation: false });
            if (allowRotation) {
                combos.push({ packerClass, packerMethod, allowRotation: true });
            }
        }
    }
    return combos;
}

/**
 * Packs `images` into as few sheets as possible. The keys of `images` are file
 * paths; the result holds one list of placed sprites per sheet.
 *
 * With `OptimalPacker` selected every packer and method is tried, and the result
 * with the fewest sheets, then the least wasted area, wins.
 *
 * @throws {PackError} when a sprite cannot fit into a sheet of the given size.
 */
export function packImages<TImage extends ImageSize>(
    images: Readonly<Record<string, TImage>>,
    options: PackSettings = {},
    hooks: PackHooks<TImage> = {},
): SpriteRect<TImage>[][] {
    const padding = options.padding || 0;
    const extrude = options.extrude || 0;
    const margin = padding * 2 + extrude * 2;
    const alphaThreshold = Math.min(options.alphaThreshold || 0, 255);

    let rects: SpriteRect<TImage>[] = [];
    let maxWidth = 0;
    let maxHeight = 0;
    let minWidth = 0;
    let minHeight = 0;

    for (const key of Object.keys(images).sort()) {
        const img = images[key];
        if (!img) continue;

        maxWidth += img.width;
        maxHeight += img.height;
        minWidth = Math.max(minWidth, img.width + margin);
        minHeight = Math.max(minHeight, img.height + margin);

        rects.push({
            frame: { x: 0, y: 0, w: img.width, h: img.height },
            rotated: false,
            trimmed: false,
            spriteSourceSize: { x: 0, y: 0, w: img.width, h: img.height },
            sourceSize: { w: img.width, h: img.height },
            name: key.split('.')[0] ?? key,
            file: key,
            image: img,
        });
    }

    let width = options.width || maxWidth;
    let height = options.height || maxHeight;

    if (options.powerOfTwo) {
        width = nextPowerOfTwo(width);
        height = nextPowerOfTwo(height);
    }

    if (width < minWidth || height < minHeight) {
        throw new PackError('INVALID_SIZE', minWidth, minHeight);
    }

    if (options.allowTrim) {
        if (!hooks.readPixels) throw new Error('packImages: allowTrim needs hooks.readPixels');
        trimRects(rects, hooks.readPixels, alphaThreshold);
    }

    for (const item of rects) {
        item.frame.w += margin;
        item.frame.h += margin;
    }

    let identical: SpriteRect<TImage>[] = [];
    const imageKey = hooks.imageKey ?? ((image: TImage) => image);

    if (options.detectIdentical) {
        const res = detectIdentical(rects, imageKey);
        rects = res.rects;
        identical = res.identical;
    }

    const selectedPacker = options.packer || MaxRectsBin;
    const packerCombos: PackerCombo[] =
        selectedPacker === OptimalPacker
            ? allPackerCombos(Boolean(options.allowRotation))
            : [
                  {
                      packerClass: selectedPacker,
                      packerMethod: options.packerMethod || MaxRectsBin.methods.BestShortSideFit,
                      allowRotation: Boolean(options.allowRotation),
                  },
              ];

    let sourceArea = 0;
    for (const rect of rects) {
        sourceArea += rect.sourceSize.w * rect.sourceSize.h;
    }

    let optimalRes: SpriteRect<TImage>[][] = [];
    let optimalSheets = Infinity;
    let optimalEfficiency = 0;

    for (const combo of packerCombos) {
        const res: SpriteRect<TImage>[][] = [];
        let sheetArea = 0;

        // Packers change the sprites they place, so each attempt works on copies.
        const pending = packerCombos.length > 1 ? rects.map(cloneRect) : [...rects];
        const pendingIdentical =
            packerCombos.length > 1
                ? identical.flatMap((rect) => {
                      const original = pending.find(
                          (candidate) => rect.identical && imageKey(candidate.image) === imageKey(rect.identical.image),
                      );
                      return original ? [{ ...rect, identical: original }] : [];
                  })
                : identical;

        while (pending.length) {
            const packer = new combo.packerClass(width, height, combo.allowRotation);
            let result = packer.pack([...pending], combo.packerMethod);

            if (result.length === 0) {
                // Nothing fits any more: stop instead of creating empty sheets forever.
                throw new PackError('INVALID_SIZE', minWidth, minHeight);
            }

            for (const item of result) {
                item.frame.x += padding + extrude;
                item.frame.y += padding + extrude;
                item.frame.w -= margin;
                item.frame.h -= margin;
            }

            const placed = new Set(result);
            for (let i = pending.length - 1; i >= 0; i--) {
                const item = pending[i];
                if (item && placed.has(item)) pending.splice(i, 1);
            }

            if (options.detectIdentical) {
                result = applyIdentical(result, pendingIdentical);
            }

            res.push(result);

            const sheet = getSheetSize(result, options);
            sheetArea += sheet.width * sheet.height;
        }

        const sheets = res.length;
        const efficiency = sourceArea / sheetArea;

        if (sheets < optimalSheets || (sheets === optimalSheets && efficiency > optimalEfficiency)) {
            optimalRes = res;
            optimalSheets = sheets;
            optimalEfficiency = efficiency;
        }
    }

    return optimalRes;
}
