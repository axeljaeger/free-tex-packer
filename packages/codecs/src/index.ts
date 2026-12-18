/**
 * @free-tex-packer/codecs: the WebAssembly encoders behind `TextureCodecs`.
 *
 * Every codec is imported on first use, so a bundler splits each into its own
 * chunk and a page that only writes PNG never downloads the AVIF or Basis
 * Universal modules. Runs in a page, in a worker and in Node; Node needs a
 * `wasm` provider (see `./node`), because the jSquash modules fetch their
 * WebAssembly by URL.
 */
import type {
    EncodedTexture,
    Ktx2Options,
    LosslessOptions,
    LossyOptions,
    RgbaImage,
    TextureCodecs,
} from '@free-tex-packer/core';

/**
 * The WebAssembly files a provider may be asked for. `webp` means the SIMD build where SIMD is available.
 * `png` holds the PNG encoder and decoder; the other formats decode with their own module.
 */
export type CodecWasm = 'png' | 'oxipng' | 'jpeg' | 'webp' | 'avif' | 'jpegDecode' | 'webpDecode' | 'avifDecode';

/** Image file formats the codecs can read. */
export type ImageFileFormat = 'png' | 'jpg' | 'webp' | 'avif';

function ascii(bytes: Uint8Array, start: number, length: number): string {
    return String.fromCharCode(...bytes.subarray(start, start + length));
}

/** The format of an image file, by its first bytes, or `null` for anything else. */
export function sniffImageFormat(bytes: Uint8Array): ImageFileFormat | null {
    if (bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG') return 'png';
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
    if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'webp';
    // ISO-BMFF: the ftyp box lists the brands; AVIF images name avif (still) or avis (sequence).
    if (ascii(bytes, 4, 4) === 'ftyp' && /avi[fs]/.test(ascii(bytes, 8, 32))) return 'avif';
    return null;
}

/** Reads image files to RGBA with the WebAssembly decoders, so it works without a browser. */
export interface ImageDecoder {
    /** Decodes a PNG, JPEG, WebP or AVIF file. Throws for other data. */
    decodeImage(bytes: Uint8Array): Promise<RgbaImage>;
}

/** Returns a compiled module for a codec, or `undefined` to let the codec load its own file. */
export type WasmProvider = (codec: CodecWasm) => Promise<WebAssembly.Module | undefined>;

export interface CodecsOptions {
    wasm?: WasmProvider;
}

/** `ImageData` where it exists; otherwise a plain object, which the jSquash encoders accept too. */
function toImageData(image: RgbaImage): ImageData {
    return image as unknown as ImageData;
}

function bytes(buffer: ArrayBuffer | Uint8Array): Uint8Array {
    return buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
}

function once<T>(load: () => Promise<T>): () => Promise<T> {
    let promise: Promise<T> | undefined;
    return () => {
        promise ??= load().catch((error: unknown) => {
            promise = undefined;
            throw error;
        });
        return promise;
    };
}

type EmscriptenInit = (module?: WebAssembly.Module) => Promise<unknown>;

/** Maps 0–100 to the ETC1S quality level, 1–255. */
export function etc1sQualityLevel(quality: number): number {
    return Math.min(255, Math.max(1, Math.round(1 + (quality * 254) / 100)));
}

/** Maps 0–100 to the UASTC pack level, 0 (fastest) to 3 (slowest, best). */
export function uastcPackLevel(quality: number): number {
    return Math.min(3, Math.max(0, Math.round((quality * 3) / 100)));
}

/** Reads an encoded sheet back to RGBA, to show what the compression did. */
export interface TextureDecoder {
    /** The largest mip level of a KTX2 file, or any image the platform can decode. */
    decode(texture: Pick<EncodedTexture, 'bytes' | 'format' | 'mime'>): Promise<RgbaImage>;
}

/** The parts of the Basis Universal module the decoder uses; `ktx2-encoder` types only the encoder side. */
interface BasisTranscoderModule {
    KTX2File: new (
        data: Uint8Array,
    ) => {
        isValid(): boolean;
        getWidth(): number;
        getHeight(): number;
        startTranscoding(): boolean;
        getImageTranscodedSizeInBytes(level: number, layer: number, face: number, format: number): number;
        transcodeImage(
            dst: Uint8Array,
            level: number,
            layer: number,
            face: number,
            format: number,
            getAlphaForOpaqueFormats: number,
            channel0: number,
            channel1: number,
        ): number | boolean;
        close(): void;
        delete(): void;
    };
    transcoder_texture_format: { cTFRGBA32: { value: number } };
}

interface BasisLoader {
    init(): Promise<unknown>;
}

/** Decodes a KTX2 file's largest level to RGBA with the transcoder inside the Basis encoder module. */
export function transcodeKtx2(module: BasisTranscoderModule, bytes: Uint8Array): RgbaImage {
    const file = new module.KTX2File(bytes);
    try {
        if (!file.isValid()) throw new Error('Invalid KTX2 file');
        if (!file.startTranscoding()) throw new Error('KTX2 transcoding failed to start');
        const format = module.transcoder_texture_format.cTFRGBA32.value;
        const dst = new Uint8Array(file.getImageTranscodedSizeInBytes(0, 0, 0, format));
        if (!file.transcodeImage(dst, 0, 0, 0, format, 0, -1, -1)) throw new Error('KTX2 transcoding failed');
        return { width: file.getWidth(), height: file.getHeight(), data: new Uint8ClampedArray(dst.buffer) };
    } finally {
        file.close();
        file.delete();
    }
}

function hasPlatformDecoder(): boolean {
    return typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function';
}

/** Decodes PNG, JPEG, WebP or AVIF with the platform's own decoder (pages and workers). */
async function decodeWithPlatform(bytes: Uint8Array, mime: string): Promise<RgbaImage> {
    const bitmap = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }), {
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
    });
    try {
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('OffscreenCanvas 2D is not available');
        ctx.drawImage(bitmap, 0, 0);
        const { width, height, data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        return { width, height, data };
    } finally {
        bitmap.close();
    }
}

/** A decoder result as a plain RGBA image. */
function rgba(image: { width: number; height: number; data: Uint8ClampedArray } | null): RgbaImage {
    if (!image) throw new Error('The image could not be decoded');
    return { width: image.width, height: image.height, data: image.data };
}

/** Creates the codecs. Each WebAssembly module is loaded once, on first use. */
export function createCodecs(options: CodecsOptions = {}): TextureCodecs & TextureDecoder & ImageDecoder {
    const provide = async (codec: CodecWasm) => (options.wasm ? options.wasm(codec) : undefined);

    const png = once(async () => {
        const mod = await import('@jsquash/png/encode.js');
        const wasm = await provide('png');
        await mod.init(wasm);
        return mod.default;
    });

    const oxipng = once(async () => {
        const mod = await import('@jsquash/oxipng/optimise.js');
        // init() resolves to the raw functions; calling them directly avoids the
        // `instanceof ImageData` check of the wrapper, which fails in Node.
        return mod.init(await provide('oxipng'));
    });

    const emscripten = <T>(codec: CodecWasm, load: () => Promise<{ init: unknown; default: T }>) =>
        once(async () => {
            const mod = await load();
            const wasm = await provide(codec);
            if (wasm) await (mod.init as EmscriptenInit)(wasm);
            return mod.default;
        });

    const jpeg = emscripten('jpeg', () => import('@jsquash/jpeg/encode.js'));
    const webp = emscripten('webp', () => import('@jsquash/webp/encode.js'));
    const avif = emscripten('avif', () => import('@jsquash/avif/encode.js'));
    const ktx2 = once(() => import('ktx2-encoder'));

    const pngDecode = once(async () => {
        const mod = await import('@jsquash/png/decode.js');
        await mod.init(await provide('png'));
        return mod.default;
    });
    const jpegDecode = emscripten('jpegDecode', () => import('@jsquash/jpeg/decode.js'));
    const webpDecode = emscripten('webpDecode', () => import('@jsquash/webp/decode.js'));
    const avifDecode = emscripten('avifDecode', () => import('@jsquash/avif/decode.js'));

    const decodeImage = async (file: Uint8Array): Promise<RgbaImage> => {
        // The decoders copy the bytes into WebAssembly memory; an exact ArrayBuffer keeps a view's neighbors out.
        const buffer = file.slice().buffer;
        switch (sniffImageFormat(file)) {
            case 'png':
                return rgba(await (await pngDecode())(buffer));
            case 'jpg':
                return rgba(await (await jpegDecode())(buffer));
            case 'webp':
                return rgba(await (await webpDecode())(buffer));
            case 'avif':
                return rgba(await (await avifDecode())(buffer));
            default:
                throw new Error('Not a PNG, JPEG, WebP or AVIF image');
        }
    };

    // The Basis encoder build also contains the transcoder, so the preview needs no second download.
    const basis = once(async () => {
        const mod = (await ktx2()) as unknown as Record<string, (new () => BasisLoader) | undefined>;
        const Loader = mod['BrowserBasisEncoder'] ?? mod['NodeBasisEncoder'];
        if (!Loader) throw new Error('ktx2-encoder exposes no Basis module loader');
        return (await new Loader().init()) as BasisTranscoderModule;
    });

    return {
        async png(image: RgbaImage) {
            const encode = await png();
            return bytes(await encode(toImageData(image)));
        },

        async optimizePng(file: Uint8Array, level: number) {
            const { optimise } = await oxipng();
            return bytes(optimise(file, level, false, true));
        },

        async jpeg(image: RgbaImage, { quality }: LossyOptions) {
            const encode = await jpeg();
            return bytes(await encode(toImageData(image), { quality }));
        },

        async webp(image: RgbaImage, { quality, lossless }: LosslessOptions) {
            const encode = await webp();
            // `exact` keeps the color of transparent pixels, which matters for filtering and premultiplying later.
            return bytes(
                await encode(toImageData(image), lossless ? { lossless: 1, quality: 100, exact: 1 } : { quality }),
            );
        },

        async avif(image: RgbaImage, { quality, lossless }: LosslessOptions) {
            const encode = await avif();
            return bytes(await encode(toImageData(image), lossless ? { lossless: true } : { quality }));
        },

        async ktx2(image: RgbaImage, { mode, quality, mipmaps, zstd }: Ktx2Options) {
            const { encodeToKTX2 } = await ktx2();
            const uastc = mode === 'uastc';
            const raw = new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength);
            // The encoder expects a compressed image and a decoder; the pixels are
            // already raw RGBA, so the "decoder" hands them over unchanged.
            return encodeToKTX2(raw, {
                isKTX2File: true,
                isUASTC: uastc,
                generateMipmap: mipmaps,
                needSupercompression: uastc && zstd,
                isPerceptual: true,
                isSetKTX2SRGBTransferFunc: true,
                isYFlip: false,
                ...(uastc
                    ? { uastcLDRQualityLevel: uastcPackLevel(quality) }
                    : { qualityLevel: etc1sQualityLevel(quality) }),
                imageDecoder: async () => ({ width: image.width, height: image.height, data: raw }),
            });
        },

        async decode({ bytes: file, format, mime }) {
            if (format === 'ktx2') return transcodeKtx2(await basis(), file);
            return hasPlatformDecoder() ? decodeWithPlatform(file, mime) : decodeImage(file);
        },

        decodeImage,
    };
}
