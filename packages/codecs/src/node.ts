import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import type { CodecWasm, WasmProvider } from './index';

const require = createRequire(import.meta.url);

/** The file each codec loads in Node: single-threaded builds, and the SIMD build of WebP that jSquash picks there. */
const FILES: Record<CodecWasm, string> = {
    png: '@jsquash/png/codec/pkg/squoosh_png_bg.wasm',
    oxipng: '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm',
    jpeg: '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm',
    webp: '@jsquash/webp/codec/enc/webp_enc_simd.wasm',
    avif: '@jsquash/avif/codec/enc/avif_enc.wasm',
    jpegDecode: '@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm',
    webpDecode: '@jsquash/webp/codec/dec/webp_dec.wasm',
    avifDecode: '@jsquash/avif/codec/dec/avif_dec.wasm',
};

/** Loads the codec WebAssembly from `node_modules`, for Node, where the codecs cannot fetch it by URL. */
export const nodeWasmProvider: WasmProvider = async (codec) => {
    const file = await readFile(require.resolve(FILES[codec]));
    return WebAssembly.compile(file);
};
