import { getExporterByType, validateTemplate } from '@free-tex-packer/core';
import { useId, useState } from 'react';

import appInfo from '../../../package.json';
import { saveCustomExporter } from '../app/customExporter';
import { schedulePack } from '../app/controller';
import { closeDialog, showMessage } from '../store/appStore';
import I18 from '../utils/I18';

export default function EditCustomExporter() {
    const exporter = getExporterByType('custom');
    const [content, setContent] = useState(exporter?.content ?? '');
    const [allowTrim, setAllowTrim] = useState(exporter?.allowTrim ?? true);
    const [allowRotation, setAllowRotation] = useState(exporter?.allowRotation ?? true);
    const [fileExt, setFileExt] = useState(exporter?.fileExt ?? 'txt');
    const id = useId();

    const close = () => closeDialog('editCustomExporter');

    const save = () => {
        try {
            validateTemplate(content);
        } catch (e) {
            showMessage(I18.f('EXPORTER_ERROR', e instanceof Error ? e.message : String(e)));
            return;
        }
        saveCustomExporter({ content, allowTrim, allowRotation, fileExt });
        // Trim and rotation of the custom format may have changed.
        schedulePack();
        close();
    };

    return (
        <div className="edit-custom-exporter-shader">
            <div className="edit-custom-exporter-content" role="dialog" aria-modal="true">
                <div>
                    <a href={appInfo.homepage} className="color-800" target="_blank" rel="noopener">
                        {I18.f('DOCUMENTATION')}
                    </a>
                </div>

                <div>
                    <textarea
                        className="edit-custom-exporter-data"
                        aria-label="Template"
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                    ></textarea>
                </div>

                <div>
                    <label htmlFor={`${id}-trim`}>
                        <b>{I18.f('ALLOW_TRIM')}</b>
                    </label>
                    <input
                        id={`${id}-trim`}
                        className="border-color-gray"
                        type="checkbox"
                        checked={allowTrim}
                        onChange={(e) => setAllowTrim(e.target.checked)}
                    />

                    <label htmlFor={`${id}-rotation`}>
                        <b>{I18.f('ALLOW_ROTATION')}</b>
                    </label>
                    <input
                        id={`${id}-rotation`}
                        className="border-color-gray"
                        type="checkbox"
                        checked={allowRotation}
                        onChange={(e) => setAllowRotation(e.target.checked)}
                    />

                    <label htmlFor={`${id}-ext`}>
                        <b>{I18.f('FILE_EXT')}</b>
                    </label>
                    <input
                        id={`${id}-ext`}
                        className="border-color-gray"
                        type="text"
                        value={fileExt}
                        onChange={(e) => setFileExt(e.target.value)}
                    />
                </div>

                <div className="edit-custom-exporter-controls">
                    <button type="button" className="btn back-800 border-color-gray color-white" onClick={save}>
                        {I18.f('SAVE')}
                    </button>
                    &nbsp;&nbsp;&nbsp;
                    <button type="button" className="btn back-black border-color-gray color-white" onClick={close}>
                        {I18.f('CANCEL')}
                    </button>
                </div>
            </div>
        </div>
    );
}
