/**
 * The steps from pack options to exported files that every front end shares:
 * the web app, its workers and the CLI.
 */
import { getExporterByType } from './exporters';
import type { ExportImage, ExportOptions } from './exporters/types';
import { getPackerByType } from './packers';
import type { PackOptions } from './packOptions';
import type { PackSettings } from './packProcessor';
import type { SheetSizeOptions } from './sheet';
import { applyTextureConstraints } from './textures/constraints';
import type { EncodedTexture } from './textures/encode';

/** The pack settings and sheet size options as `packImages` and the renderer need them. */
export type EffectivePackOptions = PackSettings & SheetSizeOptions;

/**
 * The options to pack with: the exporter's limits on trim and rotation and
 * what the texture format needs, such as KTX2 block sizes.
 */
export function effectivePackOptions(options: PackOptions): EffectivePackOptions {
    const exporter = getExporterByType(options.exporter);
    const constrained = applyTextureConstraints(options, options).options;
    return {
        width: constrained.width,
        height: constrained.height,
        fixedSize: constrained.fixedSize,
        powerOfTwo: constrained.powerOfTwo,
        padding: constrained.padding,
        extrude: constrained.extrude,
        sizeMultiple: constrained.sizeMultiple,
        allowTrim: constrained.allowTrim && (exporter?.allowTrim ?? true),
        allowRotation: constrained.allowRotation && (exporter?.allowRotation ?? true),
        alphaThreshold: constrained.alphaThreshold,
        detectIdentical: constrained.detectIdentical,
        packer: getPackerByType(constrained.packer),
        packerMethod: constrained.packerMethod,
    };
}

/** The base name of sheet `index`: the texture name, numbered when there are several sheets. */
export function sheetFileName(textureName: string, index: number, count: number): string {
    return textureName + (count > 1 ? `-${index}` : '');
}

/** How a fallback image appears in the templates (`config.fallback`). */
export function exportImageOf(texture: EncodedTexture, imageName: string): ExportImage {
    return {
        imageFile: `${imageName}.${texture.ext}`,
        format: texture.pixelFormat,
        textureFormat: texture.format,
        mime: texture.mime,
    };
}

/** The `config` of one exported sheet's data file. */
export function sheetExportOptions(
    packOptions: PackOptions,
    imageName: string,
    texture: EncodedTexture,
    extra: { imageData?: string; fallback?: ExportImage } = {},
): ExportOptions {
    return {
        imageName,
        imageFile: `${imageName}.${texture.ext}`,
        ...(extra.imageData !== undefined ? { imageData: extra.imageData } : {}),
        format: texture.pixelFormat,
        textureFormat: texture.format,
        mime: texture.mime,
        // A KTX2 sheet can be larger than the rendered one: it is padded to whole compression blocks.
        imageWidth: texture.width,
        imageHeight: texture.height,
        removeFileExtension: packOptions.removeFileExtension,
        prependFolderName: packOptions.prependFolderName,
        base64Export: packOptions.base64Export,
        scale: packOptions.scale,
        trimMode: packOptions.trimMode,
        ...(extra.fallback ? { fallback: extra.fallback } : {}),
    };
}
