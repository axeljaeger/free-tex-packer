import { isTextureFormat, type Ktx2Mode, type TextureFormat } from './formats';

/** Formats that can go next to the main image as a fallback. KTX2 needs other sheet sizes, so it can only be the main format. */
export type FallbackFormat = Exclude<TextureFormat, 'ktx2'>;

export const FALLBACK_FORMATS: readonly FallbackFormat[] = ['png', 'jpg', 'webp', 'avif'];

function isFallbackFormat(value: unknown): value is FallbackFormat {
    return FALLBACK_FORMATS.some((format) => format === value);
}

/** The pack options that decide how a sheet is encoded. */
export interface TextureSettings {
    textureFormat: TextureFormat;
    /** 0 to 100, for JPEG, WebP, AVIF and KTX2. */
    textureQuality: number;
    /** WebP and AVIF: lossless instead of `textureQuality`. */
    textureLossless: boolean;
    /** PNG: oxipng optimization level, 0 (off) to 6. */
    pngOptimizeLevel: number;
    ktx2Mode: Ktx2Mode;
    /** KTX2: store a full mipmap chain. Forces power-of-two sheets. */
    ktx2Mipmaps: boolean;
    /** KTX2 with UASTC: Zstandard supercompression. ETC1S always uses BasisLZ. */
    ktx2Zstd: boolean;
    /** KTX2: multiply color by alpha before compressing. */
    premultiplyAlpha: boolean;
    /**
     * A second image of each sheet in another format, such as PNG next to KTX2
     * for engines or devices without the main format. `none` writes one image.
     */
    fallbackFormat: FallbackFormat | 'none';
}

export const DEFAULT_TEXTURE_SETTINGS: Readonly<TextureSettings> = {
    textureFormat: 'png',
    textureQuality: 80,
    textureLossless: false,
    pngOptimizeLevel: 0,
    ktx2Mode: 'uastc',
    ktx2Mipmaps: false,
    ktx2Zstd: true,
    premultiplyAlpha: false,
    fallbackFormat: 'none',
};

export const MAX_PNG_OPTIMIZE_LEVEL = 6;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
    if (typeof value !== 'number' && typeof value !== 'string') return fallback;
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.round(number)));
}

function bool(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

/** Complete, valid texture settings from whatever was stored; unknown values fall back to the defaults. */
export function applyTextureSettingsDefaults(data: Readonly<Record<string, unknown>>): TextureSettings {
    const d = DEFAULT_TEXTURE_SETTINGS;
    const format = data['textureFormat'];
    const mode = data['ktx2Mode'];
    const fallback = data['fallbackFormat'];
    return {
        textureFormat: isTextureFormat(format) ? format : d.textureFormat,
        textureQuality: clampInt(data['textureQuality'], 0, 100, d.textureQuality),
        textureLossless: bool(data['textureLossless'], d.textureLossless),
        pngOptimizeLevel: clampInt(data['pngOptimizeLevel'], 0, MAX_PNG_OPTIMIZE_LEVEL, d.pngOptimizeLevel),
        ktx2Mode: mode === 'etc1s' || mode === 'uastc' ? mode : d.ktx2Mode,
        ktx2Mipmaps: bool(data['ktx2Mipmaps'], d.ktx2Mipmaps),
        ktx2Zstd: bool(data['ktx2Zstd'], d.ktx2Zstd),
        premultiplyAlpha: bool(data['premultiplyAlpha'], d.premultiplyAlpha),
        fallbackFormat: isFallbackFormat(fallback) ? fallback : d.fallbackFormat,
    };
}

/**
 * The settings for the fallback image, or `null` when there is none. A fallback
 * in the main format is pointless and counts as none. The fallback keeps the
 * quality settings, but never premultiplies: it is meant for plain loaders.
 */
export function fallbackSettings(settings: TextureSettings): TextureSettings | null {
    const format = settings.fallbackFormat;
    if (format === 'none' || format === settings.textureFormat) return null;
    return { ...settings, textureFormat: format, premultiplyAlpha: false, fallbackFormat: 'none' };
}
