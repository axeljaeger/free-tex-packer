import { hasImageExtension, loadImageFiles } from '../../utils/imageLoaders';
import type { PlatformFileSystem } from '../types';
import { setExportFolder } from './exportFolder';
import { hasFileSystemAccess, listFolder, pickDirectory, pickFiles } from './fsAccess';

/** Picker ids: the browser starts each picker in the folder last chosen for the same id. */
const IMAGES_PICKER = 'images';
const EXPORT_PICKER = 'export';

const supported = hasFileSystemAccess();

/**
 * Chromium on the desktop has the File System Access API: the app opens
 * images and folders with the system dialogs and exports straight into a
 * folder. Other browsers use file inputs, drag and drop, and ZIP downloads.
 */
const FileSystem: PlatformFileSystem = {
    native: false,
    canOpenDialogs: supported,
    canSaveToFolder: supported,

    async addImages() {
        const handles = await pickFiles({
            id: IMAGES_PICKER,
            multiple: true,
            types: [
                {
                    description: 'Images',
                    accept: { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/gif': ['.gif'] },
                },
            ],
        });
        const files = await Promise.all(handles.map((handle) => handle.getFile()));
        return loadImageFiles(files.map((file) => ({ path: file.name, file })));
    },

    async addFolder() {
        const dir = await pickDirectory({ id: IMAGES_PICKER, mode: 'read' });
        return dir ? loadImageFiles(await listFolder(dir, hasImageExtension)) : {};
    },

    async selectFolder() {
        const dir = await pickDirectory({ id: EXPORT_PICKER, mode: 'readwrite' });
        if (!dir) return null;
        await setExportFolder(dir);
        return dir.name;
    },

    clearFolder: () => setExportFolder(null),
};

export default FileSystem;
