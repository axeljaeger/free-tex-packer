import type { PlatformFileSystem } from '../types';

/** The browser has no file dialogs of its own: the UI uses file inputs and drag and drop. */
const FileSystem: PlatformFileSystem = {
    native: false,
    addImages: async () => ({}),
    addFolder: async () => ({}),
    selectFolder: async () => null,
};

export default FileSystem;
