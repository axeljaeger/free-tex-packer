import type { PixelBuffer } from '../types';
import { sizeRequirements } from './constraints';
import { getTextureFormat, type Ktx2Mode, type TextureFormat } from './formats';
import { fitPixels, premultiplyAlpha, type RgbaImage } from './pixels';
import type { TextureSettings } from './settings';

export interface LossyOptions {
    /** 0 to 100. */
    quality: number;
}

export interface LosslessOptions extends LossyOptions {
    lossless: boolean;
}

export interface Ktx2Options {
    mode: Ktx2Mode;
    /** 0 to 100; mapped to the ETC1S quality level or the UASTC pack level. */
    quality: number;
    mipmaps: boolean;
    /** UASTC only: Zstandard supercompression. */
    zstd: boolean;
}

/**
 * The image encoders. The core only decides what to encode and how; the codecs
 * do the work, usually WebAssembly modules (see `@free-tex-packer/codecs`),
 * so the core keeps no dependency on them and loads nothing it does not use.
 */
export interface TextureCodecs {
    png(image: RgbaImage): Promise<Uint8Array>;
    /** Lossless re-compression of a PNG file, level 1 to 6. */
    optimizePng(png: Uint8Array, level: number): Promise<Uint8Array>;
    jpeg(image: RgbaImage, options: LossyOptions): Promise<Uint8Array>;
    webp(image: RgbaImage, options: LosslessOptions): Promise<Uint8Array>;
    avif(image: RgbaImage, options: LosslessOptions): Promise<Uint8Array>;
    ktx2(image: RgbaImage, options: Ktx2Options): Promise<Uint8Array>;
}

/** An encoded sheet and what the exporter templates need to know about it. */
export interface EncodedTexture {
    bytes: Uint8Array;
    format: TextureFormat;
    /** File extension, without the dot. */
    ext: string;
    mime: string;
    /** Pixel format for the templates, such as `RGBA8888`. */
    pixelFormat: string;
    /** Size of the encoded image; can be larger than the input when the format needs padding. */
    width: number;
    height: number;
}

/** The pixel format a template writes for these settings. */
export function pixelFormatFor(settings: Pick<TextureSettings, 'textureFormat' | 'ktx2Mode'>): string {
    switch (settings.textureFormat) {
        case 'jpg':
            return 'RGB888';
        case 'ktx2':
            return settings.ktx2Mode === 'etc1s' ? 'ETC1S' : 'UASTC';
        default:
            return 'RGBA8888';
    }
}

/**
 * Encodes one sheet. Pads it with transparent pixels where the format needs a
 * particular size (KTX2), so the sprite coordinates stay valid.
 */
export async function encodeTexture(
    pixels: PixelBuffer,
    settings: TextureSettings,
    codecs: TextureCodecs,
): Promise<EncodedTexture> {
    const info = getTextureFormat(settings.textureFormat);
    const image = fitPixels(pixels, sizeRequirements(settings));
    const quality = settings.textureQuality;

    let bytes: Uint8Array;
    switch (settings.textureFormat) {
        case 'png':
            bytes = await codecs.png(image);
            if (settings.pngOptimizeLevel > 0) {
                bytes = await codecs.optimizePng(bytes, settings.pngOptimizeLevel);
            }
            break;
        case 'jpg':
            bytes = await codecs.jpeg(image, { quality });
            break;
        case 'webp':
            bytes = await codecs.webp(image, { quality, lossless: settings.textureLossless });
            break;
        case 'avif':
            bytes = await codecs.avif(image, { quality, lossless: settings.textureLossless });
            break;
        case 'ktx2':
            if (settings.premultiplyAlpha) premultiplyAlpha(image);
            bytes = await codecs.ktx2(image, {
                mode: settings.ktx2Mode,
                quality,
                mipmaps: settings.ktx2Mipmaps,
                zstd: settings.ktx2Zstd,
            });
            break;
    }

    return {
        bytes,
        format: info.format,
        ext: info.ext,
        mime: info.mime,
        pixelFormat: pixelFormatFor(settings),
        width: image.width,
        height: image.height,
    };
}
