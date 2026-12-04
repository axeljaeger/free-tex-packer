import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

const require = createRequire(import.meta.url);

/** The Basis Universal transcoder that three.js ships, the same build its KTX2Loader uses in browsers. */
interface KTX2File {
    isValid(): boolean;
    getWidth(): number;
    getHeight(): number;
    getLevels(): number;
    getHasAlpha(): boolean;
    isUASTC(): boolean;
    isETC1S(): boolean;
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
    ): number;
    close(): void;
    delete(): void;
}

interface BasisModule {
    initializeBasis(): void;
    KTX2File: new (data: Uint8Array) => KTX2File;
}

/** `cTFRGBA32` in the transcoder's format enum. */
const RGBA32 = 13;

let modulePromise: Promise<BasisModule> | undefined;

function loadTranscoder(): Promise<BasisModule> {
    modulePromise ??= (async () => {
        const dir = 'three/examples/jsm/libs/basis/';
        // The file is a CommonJS script, but its folder is marked as ESM, so `require` cannot load it.
        const file = require.resolve(`${dir}basis_transcoder.js`);
        const source = await readFile(file, 'utf8');
        const factory = new Function('require', '__filename', '__dirname', `${source}\nreturn BASIS;`)(
            require,
            file,
            dirname(file),
        ) as (options: { wasmBinary: Uint8Array }) => Promise<BasisModule>;
        const wasmBinary = await readFile(require.resolve(`${dir}basis_transcoder.wasm`));
        const module = await factory({ wasmBinary });
        module.initializeBasis();
        return module;
    })();
    return modulePromise;
}

export interface TranscodedKtx2 {
    width: number;
    height: number;
    levels: number;
    hasAlpha: boolean;
    mode: 'etc1s' | 'uastc';
    /** RGBA pixels of each mip level, largest first. */
    pixels: Uint8Array[];
}

/** Loads a KTX2 file with the Basis transcoder and decodes every level to RGBA. */
export async function transcodeKtx2(bytes: Uint8Array): Promise<TranscodedKtx2> {
    const basis = await loadTranscoder();
    const file = new basis.KTX2File(bytes);
    try {
        if (!file.isValid()) throw new Error('Invalid KTX2 file');
        if (!file.startTranscoding()) throw new Error('startTranscoding failed');

        const levels = file.getLevels();
        const pixels: Uint8Array[] = [];
        for (let level = 0; level < levels; level++) {
            const dst = new Uint8Array(file.getImageTranscodedSizeInBytes(level, 0, 0, RGBA32));
            if (!file.transcodeImage(dst, level, 0, 0, RGBA32, 0, -1, -1)) {
                throw new Error(`transcodeImage failed for level ${level}`);
            }
            pixels.push(dst);
        }

        return {
            width: file.getWidth(),
            height: file.getHeight(),
            levels,
            hasAlpha: file.getHasAlpha(),
            mode: file.isETC1S() ? 'etc1s' : 'uastc',
            pixels,
        };
    } finally {
        file.close();
        file.delete();
    }
}
