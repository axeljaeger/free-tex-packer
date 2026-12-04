import {
    type AppInfo,
    type ExporterDefinition,
    type ExportOptions,
    renderExporter,
    type SpriteRect,
} from '@free-tex-packer/core';

import packageInfo from '../../package.json';

/** The built-in templates, bundled with the app so they also work offline. */
const templates = import.meta.glob<string>('../../packages/core/templates/*.mst', {
    query: '?raw',
    import: 'default',
    eager: true,
});

export const appInfo: AppInfo = {
    displayName: packageInfo.displayName,
    version: packageInfo.version,
    url: packageInfo.url,
};

function templateFor(exporter: ExporterDefinition): string {
    if (exporter.content !== undefined) return exporter.content;
    const template = templates[`../../packages/core/templates/${exporter.template}`];
    if (template === undefined) throw new Error(`${exporter.template} not found`);
    return template;
}

/** Renders the data file of one sheet. Throws for a missing or invalid template. */
export function startExporter(
    exporter: ExporterDefinition,
    data: readonly SpriteRect[],
    options: ExportOptions,
): string {
    return renderExporter(templateFor(exporter), data, options, appInfo);
}
