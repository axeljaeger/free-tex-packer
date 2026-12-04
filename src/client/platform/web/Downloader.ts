import JSZip from 'jszip';

import type { PlatformDownloader } from '../types';
import { exportFolderFor, prepareExportFolder } from './exportFolder';
import { writeFiles } from './fsAccess';

/** The name of the ZIP download: `fileName`, with `.zip` added when it has another extension. */
export function zipFileName(fileName: string): string {
    return fileName.split('.').pop() === 'zip' ? fileName : `${fileName}.zip`;
}

/** Lets the browser save `blob` as a download. */
export function saveBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Revoke later: some browsers start the download only after the click handler returns.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const Downloader: PlatformDownloader = {
    prepare: prepareExportFolder,

    async run(files, fileName, savePath = '') {
        const folder = await exportFolderFor(savePath);
        if (folder) {
            await writeFiles(folder, files);
            return;
        }
        const zip = new JSZip();
        for (const file of files) {
            zip.file(file.name, file.content, { base64: !!file.base64 });
        }
        saveBlob(await zip.generateAsync({ type: 'blob' }), zipFileName(fileName));
    },
};

export default Downloader;
