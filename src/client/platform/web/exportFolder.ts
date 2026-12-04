/**
 * The folder the web app exports into, kept between visits. Its name is the
 * `savePath` pack option, so the UI can show it.
 */
import { ensurePermission } from './fsAccess';
import { deleteHandle, loadHandle, saveHandle } from './handleStore';

const KEY = 'export-folder';

let folder: FileSystemDirectoryHandle | null = null;
let loaded = false;

/** The remembered export folder, loaded from IndexedDB on first use. */
export async function getExportFolder(): Promise<FileSystemDirectoryHandle | null> {
    if (!loaded) {
        folder = await loadHandle<FileSystemDirectoryHandle>(KEY, 'directory');
        loaded = true;
    }
    return folder;
}

export async function setExportFolder(handle: FileSystemDirectoryHandle | null): Promise<void> {
    folder = handle;
    loaded = true;
    if (handle) await saveHandle(KEY, handle).catch(() => undefined);
    else await deleteHandle(KEY);
}

/** The export folder for `savePath`, or null when `savePath` is not the remembered folder. */
export async function exportFolderFor(savePath: string): Promise<FileSystemDirectoryHandle | null> {
    if (!savePath) return null;
    const handle = await getExportFolder();
    return handle && handle.name === savePath ? handle : null;
}

/** Asks for write access to the folder for `savePath`; true when there is none to ask for. */
export async function prepareExportFolder(savePath: string): Promise<boolean> {
    const handle = await exportFolderFor(savePath);
    return handle ? ensurePermission(handle, 'readwrite') : true;
}
