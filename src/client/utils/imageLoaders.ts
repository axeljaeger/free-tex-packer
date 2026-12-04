import JSZip from 'jszip';

import type { FsPath, LoadedImage } from '../types';

export const IMAGE_TYPES: readonly string[] = ['image/png', 'image/jpg', 'image/jpeg', 'image/gif'];
const IMAGE_EXTENSIONS: readonly string[] = ['png', 'jpg', 'jpeg', 'gif'];

function hex(bytes: ArrayBuffer): string {
    return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** FNV-1a over the bytes, for pages without `crypto.subtle` (plain HTTP outside localhost). */
function fnv1a(bytes: Uint8Array): string {
    let hash = 0x811c9dc5;
    for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193);
    return (hash >>> 0).toString(16).padStart(8, '0');
}

/** A key that is equal for files with equal bytes. */
export async function fileKey(file: Blob): Promise<string> {
    const data = await file.arrayBuffer();
    if (globalThis.crypto?.subtle) return hex(await crypto.subtle.digest('SHA-256', data));
    return `${data.byteLength}-${fnv1a(new Uint8Array(data))}`;
}

/** Decodes an image file. Rejects for a file the browser cannot decode. */
export async function loadImage(file: Blob, fsPath?: FsPath): Promise<LoadedImage> {
    const [bitmap, key] = await Promise.all([createImageBitmap(file), fileKey(file)]);
    const url = URL.createObjectURL(file);
    const { width, height } = bitmap;
    return fsPath ? { bitmap, width, height, key, url, fsPath } : { bitmap, width, height, key, url };
}

/** Decodes the images among `files`, keyed by their path; images that do not decode are left out. */
async function decodeAll(files: Iterable<{ path: string; file: Blob; fsPath?: FsPath }>) {
    const loaded: Record<string, LoadedImage> = {};
    for (const { path, file, fsPath } of files) {
        try {
            loaded[path] = await loadImage(file, fsPath);
        } catch {
            // A broken or unsupported file: the other images still load.
        }
    }
    return loaded;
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
export function loadImageFiles(entries: Iterable<{ path: string; file: File }>): Promise<Record<string, LoadedImage>> {
    return decodeAll(
        Array.from(entries)
            .filter(({ file }) => isImageFile(file))
            .map(({ path, file }) => ({ path, file, fsPath: { name: path, path, folder: '' } })),
    );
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
    const files: { path: string; file: Blob }[] = [];
    for (const [name, entry] of Object.entries(zip.files)) {
        if (entry.dir || !isZipImage(name)) continue;
        files.push({ path: name, file: await entry.async('blob') });
    }
    return decodeAll(files);
}
