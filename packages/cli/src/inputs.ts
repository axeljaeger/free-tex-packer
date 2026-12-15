import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

/** Images found while searching a folder; files named directly are read whatever their extension. */
export const FOLDER_IMAGE_EXT = /\.(png|jpe?g|webp|avif)$/i;

/** One image to pack: its sprite name (the key in the data file) and where it is. */
export interface ImageSource {
    name: string;
    path: string;
}

/** Old projects from Windows use backslashes. */
function toSlashes(value: string): string {
    return value.split('\\').join('/');
}

function baseName(value: string): string {
    return toSlashes(value).replace(/\/+$/, '').split('/').pop() ?? value;
}

async function kindOf(file: string): Promise<'file' | 'folder' | 'missing'> {
    try {
        return (await stat(file)).isDirectory() ? 'folder' : 'file';
    } catch {
        return 'missing';
    }
}

/**
 * The images in `folder` and below, named `<folder name>/<path inside>` as the
 * app names them. `__MACOSX` folders from unpacked ZIP files are skipped.
 */
export async function folderImages(folder: string): Promise<ImageSource[]> {
    const result: ImageSource[] = [];

    const walk = async (dir: string, prefix: string): Promise<void> => {
        const entries = await readdir(dir, { withFileTypes: true });
        entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
        for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (!entry.name.toUpperCase().includes('__MACOSX')) await walk(full, `${prefix}${entry.name}/`);
            } else if (FOLDER_IMAGE_EXT.test(entry.name)) {
                result.push({ name: `${prefix}${entry.name}`, path: full });
            }
        }
    };

    await walk(folder, `${baseName(folder)}/`);
    return result;
}

export interface InputList {
    /** Single images. */
    images: readonly string[];
    /** Folders whose images all belong to the sheet. */
    folders: readonly string[];
    /** Relative paths start here. */
    baseDir: string;
}

/**
 * Collects the images to pack. Each problem, such as a missing file or two
 * different images with the same name, is reported; packing only starts
 * when there are none.
 */
export async function collectImages(lists: readonly InputList[]): Promise<{
    images: ImageSource[];
    problems: string[];
}> {
    const byName = new Map<string, ImageSource>();
    const problems: string[] = [];

    const add = (image: ImageSource) => {
        const existing = byName.get(image.name);
        if (existing && existing.path !== image.path) {
            problems.push(`Two images are named ${image.name}: ${existing.path} and ${image.path}`);
            return;
        }
        byName.set(image.name, image);
    };

    for (const list of lists) {
        for (const entry of list.images) {
            const file = path.resolve(list.baseDir, toSlashes(entry));
            const kind = await kindOf(file);
            if (kind === 'missing') problems.push(`Image not found: ${entry}`);
            else if (kind === 'folder') for (const image of await folderImages(file)) add(image);
            else add({ name: baseName(file), path: file });
        }

        for (const entry of list.folders) {
            const folder = path.resolve(list.baseDir, toSlashes(entry));
            const kind = await kindOf(folder);
            if (kind !== 'folder') {
                problems.push(`Folder not found: ${entry}`);
                continue;
            }
            for (const image of await folderImages(folder)) add(image);
        }
    }

    return { images: [...byName.values()], problems };
}
