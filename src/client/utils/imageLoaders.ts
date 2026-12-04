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

/** True for PNG, JPEG and GIF files, by type or, where the browser gives none, by extension. */
export function isImageFile(file: File): boolean {
    if (file.type) return IMAGE_TYPES.includes(file.type);
    return IMAGE_EXTENSIONS.includes(file.name.split('.').pop()?.toLowerCase() ?? '');
}

/** True for a file name with the extension of a PNG, JPEG or GIF image. */
export function hasImageExtension(name: string): boolean {
    return IMAGE_EXTENSIONS.includes(name.split('.').pop()?.toLowerCase() ?? '');
}

/** Loads the images among `entries`, keyed by their path; other files are skipped. */
export async function loadImageFiles(
    entries: Iterable<{ path: string; file: File }>,
): Promise<Record<string, LoadedImage>> {
    const loaded: Record<string, LoadedImage> = {};
    for (const { path, file } of entries) {
        if (!isImageFile(file)) continue;
        const fsPath: FsPath = { name: path, path, folder: '' };
        loaded[path] = await createImage(await readAsDataUrl(file), fsPath);
    }
    return loaded;
}

/** Loads the PNG, JPEG and GIF files among `files`, keyed by file name; other files are skipped. */
export function loadLocalImages(files: Iterable<File>): Promise<Record<string, LoadedImage>> {
    return loadImageFiles(Array.from(files, (file) => ({ path: file.name, file })));
}

/**
 * Loads the images of a folder chosen with a directory input, keyed by their
 * path from that folder on, such as `sprites/hero/walk_1.png`.
 */
export function loadFolderInputImages(files: Iterable<File>): Promise<Record<string, LoadedImage>> {
    const entries = Array.from(files, (file) => ({ path: file.webkitRelativePath || file.name, file })).filter(
        ({ path }) => !path.toUpperCase().includes('__MACOSX') && !path.split('/').some((part) => part.startsWith('.')),
    );
    return loadImageFiles(entries);
}

/** True for the image files of a ZIP, without the `__MACOSX` resource forks. */
export function isZipImage(name: string): boolean {
    return hasImageExtension(name) && !name.toUpperCase().includes('__MACOSX');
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
