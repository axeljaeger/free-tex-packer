import { getExporterByType } from '@free-tex-packer/core';

import Storage from '../utils/Storage';

const STORAGE_CUSTOM_EXPORTER_KEY = 'custom-exporter';

export interface CustomExporterSettings {
    content: string;
    allowTrim: boolean;
    allowRotation: boolean;
    fileExt: string;
}

function isSettings(value: unknown): value is Partial<CustomExporterSettings> {
    return typeof value === 'object' && value !== null;
}

/** Applies the custom template the user saved on an earlier visit to the `custom` exporter. */
export function loadCustomExporter(): void {
    const data = Storage.load(STORAGE_CUSTOM_EXPORTER_KEY);
    const exporter = getExporterByType('custom');
    if (!exporter || !isSettings(data)) return;
    if (typeof data.content === 'string') exporter.content = data.content;
    if (typeof data.allowTrim === 'boolean') exporter.allowTrim = data.allowTrim;
    if (typeof data.allowRotation === 'boolean') exporter.allowRotation = data.allowRotation;
    if (typeof data.fileExt === 'string') exporter.fileExt = data.fileExt;
}

/** Updates the `custom` exporter and keeps it for the next visit. */
export function saveCustomExporter(settings: CustomExporterSettings): void {
    const exporter = getExporterByType('custom');
    if (!exporter) return;
    Object.assign(exporter, settings);
    Storage.save(STORAGE_CUSTOM_EXPORTER_KEY, exporter);
}
