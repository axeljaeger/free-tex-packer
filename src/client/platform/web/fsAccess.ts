/**
 * The File System Access API, where the browser has it (Chromium on the
 * desktop). TypeScript's DOM library has the handles but not the pickers or
 * the permission calls, so they are typed here.
 */
import type { OutputFile } from '../../types';

export type PermissionMode = 'read' | 'readwrite';

interface PickerOptions {
    /** The browser remembers the last folder per id and starts the next picker there. */
    id?: string;
    startIn?: FileSystemHandle | 'desktop' | 'documents' | 'downloads' | 'pictures';
}

interface OpenFilePickerOptions extends PickerOptions {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: { description?: string; accept: Record<string, string[]> }[];
}

interface DirectoryPickerOptions extends PickerOptions {
    mode?: PermissionMode;
}

interface PickerWindow {
    showOpenFilePicker(options?: OpenFilePickerOptions): Promise<FileSystemFileHandle[]>;
    showDirectoryPicker(options?: DirectoryPickerOptions): Promise<FileSystemDirectoryHandle>;
}

interface PermissionHandle {
    queryPermission?(descriptor: { mode: PermissionMode }): Promise<PermissionState>;
    requestPermission?(descriptor: { mode: PermissionMode }): Promise<PermissionState>;
}

function pickerWindow(): Partial<PickerWindow> {
    return typeof window === 'undefined' ? {} : (window as unknown as Partial<PickerWindow>);
}

/** True where the pickers exist; they need a secure context and a top-level page. */
export function hasFileSystemAccess(): boolean {
    const w = pickerWindow();
    return typeof w.showOpenFilePicker === 'function' && typeof w.showDirectoryPicker === 'function';
}

/** True when the user closed the picker without choosing. */
export function isAbort(error: unknown): boolean {
    return error instanceof DOMException && error.name === 'AbortError';
}

export async function pickFiles(options: OpenFilePickerOptions): Promise<FileSystemFileHandle[]> {
    const { showOpenFilePicker } = pickerWindow();
    if (!showOpenFilePicker) return [];
    try {
        return await showOpenFilePicker(options);
    } catch (error) {
        if (isAbort(error)) return [];
        throw error;
    }
}

export async function pickDirectory(options: DirectoryPickerOptions): Promise<FileSystemDirectoryHandle | null> {
    const { showDirectoryPicker } = pickerWindow();
    if (!showDirectoryPicker) return null;
    try {
        return await showDirectoryPicker(options);
    } catch (error) {
        if (isAbort(error)) return null;
        throw error;
    }
}

/**
 * Makes sure the page may use `handle` in `mode`. Asking needs a user gesture,
 * so call this right in a click handler, before slow work.
 */
export async function ensurePermission(handle: FileSystemHandle, mode: PermissionMode): Promise<boolean> {
    const h = handle as FileSystemHandle & PermissionHandle;
    // Browsers without the permission calls grant what the picker returned.
    if (!h.queryPermission || !h.requestPermission) return true;
    if ((await h.queryPermission({ mode })) === 'granted') return true;
    return (await h.requestPermission({ mode })) === 'granted';
}

/** One file of a folder, with its path relative to the folder the user picked. */
export interface FolderFile {
    /** Slash-separated, starting with the picked folder's name, such as `sprites/hero/walk_1.png`. */
    path: string;
    file: File;
}

/**
 * Lists the files under `dir` whose names `accept` takes, depth first and in
 * name order. Skips `__MACOSX` resource forks and hidden folders.
 */
export async function listFolder(
    dir: FileSystemDirectoryHandle,
    accept: (name: string) => boolean,
    base = dir.name,
): Promise<FolderFile[]> {
    const entries: FileSystemHandle[] = [];
    for await (const entry of dir.values()) entries.push(entry);
    entries.sort((a, b) => a.name.localeCompare(b.name));

    const result: FolderFile[] = [];
    for (const entry of entries) {
        const path = `${base}/${entry.name}`;
        if (entry.kind === 'directory') {
            if (entry.name.startsWith('.') || entry.name.toUpperCase() === '__MACOSX') continue;
            result.push(...(await listFolder(entry as FileSystemDirectoryHandle, accept, path)));
        } else if (accept(entry.name)) {
            result.push({ path, file: await (entry as FileSystemFileHandle).getFile() });
        }
    }
    return result;
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

/** The bytes or text to write for `file`. */
export function outputData(file: OutputFile): Uint8Array<ArrayBuffer> | string {
    return file.base64 ? base64ToBytes(file.content) : file.content;
}

/** Splits an output file name into its folders and its file name; rejects names that leave the folder. */
export function splitOutputPath(name: string): { folders: string[]; fileName: string } {
    const parts = name.split(/[\\/]/).filter((part) => part !== '' && part !== '.');
    if (parts.length === 0 || parts.includes('..')) throw new Error(`Invalid file name: ${name}`);
    const fileName = parts.pop() as string;
    return { folders: parts, fileName };
}

/** Writes `files` into `dir`, creating subfolders and replacing files of the same name. */
export async function writeFiles(dir: FileSystemDirectoryHandle, files: readonly OutputFile[]): Promise<void> {
    for (const file of files) {
        const { folders, fileName } = splitOutputPath(file.name);
        let target = dir;
        for (const folder of folders) target = await target.getDirectoryHandle(folder, { create: true });
        const handle = await target.getFileHandle(fileName, { create: true });
        const writable = await handle.createWritable();
        try {
            await writable.write(outputData(file));
            await writable.close();
        } catch (error) {
            await writable.abort().catch(() => undefined);
            throw error;
        }
    }
}
