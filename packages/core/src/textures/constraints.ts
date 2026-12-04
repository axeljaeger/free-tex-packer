import { nextPowerOfTwo } from '../sheet';
import type { TextureSettings } from './settings';

/** Edge length of a compression block in ETC1S and UASTC. */
export const KTX2_BLOCK_SIZE = 4;

/**
 * Smallest padding for KTX2. Sprites sit `2 * padding` pixels apart, so 2 keeps a
 * 4 px gap: no 4x4 block holds pixels of two sprites, and colors cannot bleed
 * from one sprite into its neighbor when the blocks are compressed.
 */
export const KTX2_MIN_PADDING = 2;

/** What a format needs from the sheet size. */
export interface SizeRequirements {
    /** Width and height must be a multiple of this. */
    multipleOf: number;
    powerOfTwo: boolean;
}

export function sizeRequirements(settings: Pick<TextureSettings, 'textureFormat' | 'ktx2Mipmaps'>): SizeRequirements {
    if (settings.textureFormat !== 'ktx2') return { multipleOf: 1, powerOfTwo: false };
    return { multipleOf: KTX2_BLOCK_SIZE, powerOfTwo: settings.ktx2Mipmaps };
}

/** The pack options a format can change. */
export interface ConstrainedPackOptions {
    width: number;
    height: number;
    fixedSize: boolean;
    powerOfTwo: boolean;
    padding: number;
}

/** One pack option that a format changed, so the UI can say why. */
export interface PackAdjustment {
    option: 'width' | 'height' | 'powerOfTwo' | 'padding';
    from: number | boolean;
    to: number | boolean;
}

function roundTo(value: number, multiple: number, up: boolean): number {
    if (multiple <= 1 || value <= 0) return value;
    const rounded = (up ? Math.ceil(value / multiple) : Math.floor(value / multiple)) * multiple;
    return Math.max(multiple, rounded);
}

/**
 * Rounds a sheet size up to what the format needs: a multiple of the block
 * size, and a power of two for mipmaps. A size of 0 stays 0.
 */
export function fitSize(size: number, requirements: SizeRequirements): number {
    if (size <= 0) return size;
    let result = requirements.powerOfTwo ? nextPowerOfTwo(size) : size;
    result = roundTo(result, requirements.multipleOf, true);
    return result;
}

/**
 * Applies what the texture format needs to the pack options:
 * for KTX2 a sheet size that is a multiple of 4, a power of two with mipmaps,
 * and enough padding that sprites never share a compression block.
 * Returns the options to pack with and the list of changes.
 */
export function applyTextureConstraints<T extends ConstrainedPackOptions>(
    options: T,
    settings: Pick<TextureSettings, 'textureFormat' | 'ktx2Mipmaps'>,
): { options: T & { sizeMultiple: number }; adjustments: PackAdjustment[] } {
    const requirements = sizeRequirements(settings);
    const adjustments: PackAdjustment[] = [];
    const result = { ...options, sizeMultiple: requirements.multipleOf };

    if (settings.textureFormat !== 'ktx2') {
        return { options: result, adjustments };
    }

    if (requirements.powerOfTwo && !options.powerOfTwo) {
        result.powerOfTwo = true;
        adjustments.push({ option: 'powerOfTwo', from: false, to: true });
    }

    // A fixed size is the sheet size, so it grows to the next block; a maximum
    // shrinks, so the rounded-up sheet still stays within it.
    for (const option of ['width', 'height'] as const) {
        const value = options[option];
        const rounded = roundTo(value, requirements.multipleOf, options.fixedSize);
        if (rounded !== value) {
            result[option] = rounded;
            adjustments.push({ option, from: value, to: rounded });
        }
    }

    if (options.padding < KTX2_MIN_PADDING) {
        result.padding = KTX2_MIN_PADDING;
        adjustments.push({ option: 'padding', from: options.padding, to: KTX2_MIN_PADDING });
    }

    return { options: result, adjustments };
}
