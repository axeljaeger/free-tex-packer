/** The image formats a sheet can be exported as. */
export type TextureFormat = 'png' | 'jpg' | 'webp' | 'avif' | 'ktx2';

/** How KTX2 stores its blocks: ETC1S is small, UASTC keeps more quality. */
export type Ktx2Mode = 'etc1s' | 'uastc';

export interface TextureFormatInfo {
    format: TextureFormat;
    /** File extension, without the dot. */
    ext: string;
    mime: string;
    /** Label for menus. */
    label: string;
    /** `quality` changes the output. */
    hasQuality: boolean;
    /** Offers a lossless mode next to `quality`. */
    hasLossless: boolean;
    /** Keeps the alpha channel. */
    hasAlpha: boolean;
}

export const textureFormats: readonly TextureFormatInfo[] = [
    {
        format: 'png',
        ext: 'png',
        mime: 'image/png',
        label: 'PNG',
        hasQuality: false,
        hasLossless: false,
        hasAlpha: true,
    },
    {
        format: 'jpg',
        ext: 'jpg',
        mime: 'image/jpeg',
        label: 'JPEG',
        hasQuality: true,
        hasLossless: false,
        hasAlpha: false,
    },
    {
        format: 'webp',
        ext: 'webp',
        mime: 'image/webp',
        label: 'WebP',
        hasQuality: true,
        hasLossless: true,
        hasAlpha: true,
    },
    {
        format: 'avif',
        ext: 'avif',
        mime: 'image/avif',
        label: 'AVIF',
        hasQuality: true,
        hasLossless: true,
        hasAlpha: true,
    },
    {
        format: 'ktx2',
        ext: 'ktx2',
        mime: 'image/ktx2',
        label: 'KTX2 (Basis)',
        hasQuality: true,
        hasLossless: false,
        hasAlpha: true,
    },
];

export function isTextureFormat(value: unknown): value is TextureFormat {
    return textureFormats.some((info) => info.format === value);
}

export function getTextureFormat(format: TextureFormat): TextureFormatInfo {
    const info = textureFormats.find((item) => item.format === format);
    if (!info) throw new Error(`Unknown texture format: ${String(format)}`);
    return info;
}
