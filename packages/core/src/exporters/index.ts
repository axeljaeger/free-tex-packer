/// <reference path="../typings/mustache-wax.d.ts" />
import wax from '@jvitela/mustache-wax';
import mustache from 'mustache';

import type { SpriteRect } from '../types';
import exporters from './list';
import type { AppInfo, ExportConfig, ExporterDefinition, ExportOptions, ExportRect, ExportView } from './types';

type Formatter = (...args: never[]) => unknown;

/**
 * Formatters templates can use with mustache-wax's pipe syntax,
 * e.g. `{{ frame.x | add:frame.w }}`.
 */
export const formatters = {
    add: (v1: number, v2: number) => v1 + v2,
    subtract: (v1: number, v2: number) => v1 - v2,
    multiply: (v1: number, v2: number) => v1 * v2,
    divide: (v1: number, v2: number) => v1 / v2,
    offsetLeft: (start: number, size1: number, size2: number) => start + size1 / 2 - size2 / 2,
    offsetRight: (start: number, size1: number, size2: number) => size2 / 2 - (start + size1 / 2),
    mirror: (start: number, size1: number, size2: number) => size2 - start - size1,
    escapeName: (name: string) =>
        name
            .replace(/%/g, '%25')
            .replace(/#/g, '%23')
            .replace(/:/g, '%3A')
            .replace(/;/g, '%3B')
            .replace(/\\/g, '-')
            .replace(/\//g, '-'),
} satisfies Record<string, Formatter>;

let waxInstalled = false;

/** mustache-wax patches the shared mustache instance; do it once, on first use. */
function installFormatters(): void {
    if (waxInstalled) return;
    wax(mustache);
    (mustache as typeof mustache & { Formatters: Record<string, Formatter> }).Formatters = formatters;
    waxInstalled = true;
}

export function getExporterByType(type: string | undefined): ExporterDefinition | null {
    return exporters.find((item) => item.type === type) ?? null;
}

/** Turns packed sprites into the view a template renders: names, scaled frames and `config`. */
export function prepareData(
    data: readonly SpriteRect[],
    options: ExportOptions,
): { rects: ExportRect[]; config: ExportConfig } {
    const imageName = options.imageName || 'texture';
    const imageFile = options.imageFile || `${imageName}.${options.textureFormat}`;
    const format = options.format || 'RGBA8888';
    const mime = options.mime || (options.textureFormat === 'png' ? 'image/png' : 'image/jpeg');
    const config: ExportConfig = {
        ...options,
        imageName,
        imageFile,
        format,
        scale: options.scale || 1,
        base64Prefix: `data:${mime};base64,`,
        images: [
            { imageFile, format, textureFormat: options.textureFormat, mime },
            ...(options.fallback ? [options.fallback] : []),
        ],
    };
    const scale = config.scale;

    const rects: ExportRect[] = data.map((item) => {
        let name = item.originalFile || item.file;

        if (options.trimSpriteNames) {
            name = name.trim();
        }

        if (options.removeFileExtension) {
            const parts = name.split('.');
            if (parts.length > 1) parts.pop();
            name = parts.join('.');
        }

        if (!options.prependFolderName) {
            name = name.split('/').pop() ?? name;
        }

        const frame = {
            x: item.frame.x,
            y: item.frame.y,
            w: item.frame.w,
            h: item.frame.h,
            hw: item.frame.w / 2,
            hh: item.frame.h / 2,
        };
        const spriteSourceSize = { ...item.spriteSourceSize };
        const sourceSize = { w: item.sourceSize.w, h: item.sourceSize.h };

        let trimmed = item.trimmed;

        if (item.trimmed && options.trimMode === 'crop') {
            trimmed = false;
            spriteSourceSize.x = 0;
            spriteSourceSize.y = 0;
            sourceSize.w = spriteSourceSize.w;
            sourceSize.h = spriteSourceSize.h;
        }

        if (scale !== 1) {
            for (const key of ['x', 'y', 'w', 'h', 'hw', 'hh'] as const) frame[key] *= scale;
            for (const key of ['x', 'y', 'w', 'h'] as const) spriteSourceSize[key] *= scale;
            sourceSize.w *= scale;
            sourceSize.h *= scale;
        }

        return { name, frame, spriteSourceSize, sourceSize, rotated: item.rotated, trimmed };
    });

    const first = rects[0];
    const last = rects[rects.length - 1];
    if (first) first.first = true;
    if (last) last.last = true;

    return { rects, config };
}

/** Renders a template for one sheet. Throws when the template is invalid. */
export function renderTemplate(template: string, view: ExportView): string {
    installFormatters();
    return mustache.render(template, view);
}

/** Throws a descriptive error when `template` is not valid Mustache. */
export function validateTemplate(template: string): void {
    mustache.parse(template);
}

/** Renders the data file of one sheet with `template`. */
export function renderExporter(
    template: string,
    data: readonly SpriteRect[],
    options: ExportOptions,
    appInfo: AppInfo,
): string {
    const { rects, config } = prepareData(data, options);
    return renderTemplate(template, { rects, config, appInfo });
}

export type {
    AppInfo,
    ExportConfig,
    ExporterDefinition,
    ExportImage,
    ExportOptions,
    ExportRect,
    ExportView,
    Ktx2Support,
} from './types';
export default exporters;
