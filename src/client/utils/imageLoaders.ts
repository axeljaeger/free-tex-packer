import JSZip from 'jszip';

import type { FsPath, LoadedImage } from '../types';

export const IMAGE_TYPES: readonly string[] = ['image/png', 'image/jpg', 'image/jpeg', 'image/gif'];
const IMAGE_EXTENSIONS: readonly string[] = ['png', 'jpg', 'jpeg', 'gif'];

/** Creates an image from a data URL and waits until it is decoded. */
export async function createImage(dataUrl: string, fsPath?: FsPath): Promise<LoadedImage> {
    const img = Object.assign(new Image(), { _base64: dataUrl }) as LoadedImage;
    if (fsPath) img.fsPath = fsPath;
    img.src = dataUrl;
    try {
        await img.decode();
    } catch {
        // decode() rejects for broken images; they still load with a size of 0 like before.
    }
    return img;
}

function readAsDataUrl(file: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'));
        reader.readAsDataURL(file);
    });
}

/** Loads the PNG, JPEG and GIF files among `files`, keyed by file name; other files are skipped. */
export async function loadLocalImages(files: Iterable<File>): Promise<Record<string, LoadedImage>> {
    const loaded: Record<string, LoadedImage> = {};
    for (const file of files) {
        if (!IMAGE_TYPES.includes(file.type)) continue;
        const fsPath: FsPath = { name: file.name, path: file.name, folder: '' };
        loaded[file.name] = await createImage(await readAsDataUrl(file), fsPath);
    }
    return loaded;
}

/** True for the image files of a ZIP, without the `__MACOSX` resource forks. */
export function isZipImage(name: string): boolean {
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    return IMAGE_EXTENSIONS.includes(ext) && !name.toUpperCase().includes('__MACOSX');
}

/** Loads the images in a ZIP archive, keyed by their path inside it. Rejects for an invalid archive. */
export async function loadZipImages(file: Blob): Promise<Record<string, LoadedImage>> {
    const zip = await JSZip.loadAsync(file);
    const loaded: Record<string, LoadedImage> = {};
    for (const [name, entry] of Object.entries(zip.files)) {
        if (entry.dir || !isZipImage(name)) continue;
        const ext = name.split('.').pop()?.toLowerCase() ?? 'png';
        const data = await entry.async('base64');
        loaded[name] = await createImage(`data:image/${ext};base64,${data}`);
    }
    return loaded;
}
