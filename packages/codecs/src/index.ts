/**
 * @free-tex-packer/codecs: the WebAssembly encoders behind `TextureCodecs`.
 *
 * Every codec is imported on first use, so a bundler splits each into its own
 * chunk and a page that only writes PNG never downloads the AVIF or Basis
 * Universal modules. Runs in a page, in a worker and in Node; Node needs a
 * `wasm` provider (see `./node`), because the jSquash modules fetch their
 * WebAssembly by URL.
 */
import type { Ktx2Options, LosslessOptions, LossyOptions, RgbaImage, TextureCodecs } from '@free-tex-packer/core';

/** The WebAssembly files a provider may be asked for. `webp` means the SIMD build where SIMD is available. */
export type CodecWasm = 'png' | 'oxipng' | 'jpeg' | 'webp' | 'avif';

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

/** Creates the codecs. Each WebAssembly module is loaded once, on first use. */
export function createCodecs(options: CodecsOptions = {}): TextureCodecs {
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
    };
}
