import exporters, { getExporterByType } from './exporters';
import filters, { getFilterByType } from './filters';
import packers, { getPackerByType } from './packers';
import { applyTextureSettingsDefaults, type TextureSettings } from './textures/settings';

/**
 * Pack options that older versions wrote into projects and localStorage
 * but that the app no longer supports. They are dropped on load, so old
 * projects keep loading and the values are not written back.
 */
export const LEGACY_OPTION_KEYS = ['tinify', 'tinifyKey'] as const;

export function removeLegacyOptions<T extends object>(data: T): Omit<T, (typeof LEGACY_OPTION_KEYS)[number]> {
    const result = { ...data } as Record<string, unknown>;
    for (const key of LEGACY_OPTION_KEYS) {
        delete result[key];
    }
    return result as Omit<T, (typeof LEGACY_OPTION_KEYS)[number]>;
}

/** The pack settings as the app stores them in localStorage and project files. */
export interface PackOptions extends TextureSettings {
    textureName: string;
    removeFileExtension: boolean;
    prependFolderName: boolean;
    base64Export: boolean;
    scale: number;
    /** `type` of a filter from `filters`. */
    filter: string;
    /** `type` of an exporter from `exporters`. */
    exporter: string;
    fileName: string;
    savePath: string;
    width: number;
    height: number;
    fixedSize: boolean;
    powerOfTwo: boolean;
    padding: number;
    extrude: number;
    allowRotation: boolean;
    allowTrim: boolean;
    trimMode: 'trim' | 'crop';
    alphaThreshold: number;
    detectIdentical: boolean;
    /** `type` of a packer from `packers`. */
    packer: string;
    /** A key of the packer's `methods`. */
    packerMethod: string;
}

function str(value: unknown): string | undefined {
    return typeof value === 'string' ? value : undefined;
}

function bool(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function numberOr(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Turns whatever was stored (possibly nothing, possibly from an older version)
 * into complete, valid pack options. Unknown filters, exporters, packers and
 * methods fall back to the first entry of their list.
 */
export function applyPackOptionsDefaults(input: unknown): PackOptions {
    const data: Record<string, unknown> =
        typeof input === 'object' && input !== null ? removeLegacyOptions(input as Record<string, unknown>) : {};

    const packer = getPackerByType(str(data['packer'])) ?? packers[0];
    const packerMethods = packer ? Object.keys(packer.methods) : [];
    const packerMethod = str(data['packerMethod']);

    return {
        textureName: str(data['textureName']) || 'texture',
        ...applyTextureSettingsDefaults(data),
        removeFileExtension: bool(data['removeFileExtension'], false),
        prependFolderName: bool(data['prependFolderName'], true),
        base64Export: bool(data['base64Export'], false),
        scale: numberOr(data['scale'], 0) || 1,
        filter: getFilterByType(str(data['filter']))?.type ?? filters[0]?.type ?? 'none',
        exporter: getExporterByType(str(data['exporter']))?.type ?? exporters[0]?.type ?? '',
        fileName: str(data['fileName']) || 'pack-result',
        savePath: str(data['savePath']) || '',
        width: numberOr(data['width'], 2048),
        height: numberOr(data['height'], 2048),
        fixedSize: bool(data['fixedSize'], false),
        powerOfTwo: bool(data['powerOfTwo'], false),
        padding: numberOr(data['padding'], 0),
        extrude: numberOr(data['extrude'], 0),
        allowRotation: bool(data['allowRotation'], true),
        allowTrim: bool(data['allowTrim'], true),
        trimMode: data['trimMode'] === 'crop' ? 'crop' : 'trim',
        alphaThreshold: numberOr(data['alphaThreshold'], 0),
        detectIdentical: bool(data['detectIdentical'], true),
        packer: packer?.type ?? '',
        packerMethod:
            packerMethod !== undefined && packerMethods.includes(packerMethod)
                ? packerMethod
                : (packerMethods[0] ?? ''),
    };
}
