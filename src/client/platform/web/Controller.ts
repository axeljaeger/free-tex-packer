import { setPackOptions, useAppStore } from '../../store/appStore';
import type { PlatformController } from '../types';
import { getExportFolder } from './exportFolder';
import { hasFileSystemAccess } from './fsAccess';

/** Clears a save path that names no remembered folder, such as one from a desktop project. */
async function restoreExportFolder(): Promise<void> {
    const { savePath } = useAppStore.getState().packOptions;
    if (!savePath) return;
    const folder = await getExportFolder();
    if (folder?.name !== savePath) setPackOptions({ savePath: '' });
}

const Controller: PlatformController = {
    init() {
        if (hasFileSystemAccess()) void restoreExportFolder();
    },
    updateLocale() {},
};

export default Controller;
