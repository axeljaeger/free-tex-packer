import type { ExporterDefinition } from '@free-tex-packer/core';

/** The built-in templates, bundled into the CLI so it needs no files next to it. */
const templates = import.meta.glob<string>('../../core/templates/*.mst', {
    query: '?raw',
    import: 'default',
    eager: true,
});

/** The template of a built-in exporter. */
export function builtInTemplate(exporter: ExporterDefinition): string {
    const template = templates[`../../core/templates/${exporter.template}`];
    if (template === undefined) throw new Error(`Template ${exporter.template} of ${exporter.type} not found`);
    return template;
}
