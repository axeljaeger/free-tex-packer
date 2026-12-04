import { useState } from 'react';

import { setDownloadProgress, showMessage, showUpdater, type UpdateInfo, useAppStore } from '../store/appStore';
import I18 from '../utils/I18';
import Storage from '../utils/Storage';

const STORAGE_SKIPPED_VERSIONS_KEY = 'skipped-versions';

function skippedVersions(): string[] {
    const value = Storage.load(STORAGE_SKIPPED_VERSIONS_KEY);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

/** Desktop only: offers a new release. The desktop shell installs it and reports the download progress. */
export default function Updater({ data, onInstall }: { data: UpdateInfo; onInstall?: () => void }) {
    const [installing, setInstalling] = useState(false);
    const downloadProgress = useAppStore((state) => state.downloadProgress);

    if (skippedVersions().includes(data.releaseName)) return null;

    const close = () => showUpdater(null);

    const skip = () => {
        showMessage(I18.f('SKIP_VERSION_CONFIRM'), [
            {
                caption: I18.f('YES'),
                callback: () => {
                    Storage.save(STORAGE_SKIPPED_VERSIONS_KEY, [...skippedVersions(), data.releaseName]);
                    close();
                },
            },
            { caption: I18.f('NO') },
        ]);
    };

    const install = () => {
        setInstalling(true);
        setDownloadProgress(0);
        onInstall?.();
    };

    return (
        <div className="updater-shader">
            <div className="updater-content">
                <div className="updater-header">{I18.f('UPDATER_TITLE', data.releaseName)}</div>
                <div
                    className="updater-release-notes"
                    // biome-ignore lint/security/noDangerouslySetInnerHtml: release notes of this repository's own GitHub releases, rendered as HTML by GitHub.
                    dangerouslySetInnerHTML={{ __html: data.releaseNotes }}
                ></div>

                {installing ? (
                    <div className="updater-download">
                        <div className="updater-download-progress" style={{ width: `${downloadProgress}%` }}></div>
                    </div>
                ) : (
                    <div className="updater-controls">
                        <button type="button" className="btn back-600 border-color-gray color-white" onClick={close}>
                            {I18.f('CLOSE')}
                        </button>
                        <button type="button" className="btn back-600 border-color-gray color-white" onClick={skip}>
                            {I18.f('SKIP_VERSION')}
                        </button>
                        <button type="button" className="btn back-600 border-color-gray color-white" onClick={install}>
                            {I18.f('INSTALL')}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
