import {
    type AppInfo,
    bytesToBase64,
    type ExportImage,
    effectivePackOptions,
    encodeTexture,
    exportImageOf,
    fallbackSettings,
    getFilterByType,
    getSheetSize,
    type PackOptions,
    PixelCanvas,
    packImages,
    padPixels,
    type RgbaImage,
    renderExporter,
    renderSheet,
    scalePixels,
    sheetExportOptions,
    sheetFileName,
    type TextureCodecs,
} from '@free-tex-packer/core';

/** A decoded image and a key that is equal for equal pixels, for "detect identical". */
export interface PackImage extends RgbaImage {
    key: string;
}

export interface OutputFile {
    name: string;
    content: Uint8Array | string;
}

export interface PackJob {
    images: Readonly<Record<string, PackImage>>;
    packOptions: PackOptions;
    /** The exporter's Mustache template. */
    template: string;
    /** Extension of the data file. */
    fileExt: string;
    appInfo: AppInfo;
    codecs: TextureCodecs;
    /** Called before each sheet is encoded. */
    onSheet?: (index: number, count: number) => void;
}

/**
 * Packs, renders, encodes and exports, as the app's export does: per sheet the
 * image, the fallback image if one is set, and the data file. Everything stays
 * in memory, so a failure leaves nothing half written.
 *
 * @throws {PackError} when a sprite does not fit into the sheet size.
 */
export async function packToFiles(job: PackJob): Promise<OutputFile[]> {
    const { packOptions } = job;
    const settings = effectivePackOptions(packOptions);
    const sheets = packImages(job.images, settings, {
        readPixels: (image) => image,
        imageKey: (image) => image.key,
    });

    const filter = getFilterByType(packOptions.filter);
    const fallback = fallbackSettings(packOptions);
    const files: OutputFile[] = [];

    for (const [index, rects] of sheets.entries()) {
        job.onSheet?.(index, sheets.length);
        const name = sheetFileName(packOptions.textureName, index, sheets.length);

        const size = getSheetSize(rects, settings);
        const canvas = new PixelCanvas(size.width, size.height);
        renderSheet(canvas, rects, size, settings.extrude || 0);

        const scaled = packOptions.scale === 1 ? canvas.pixels : scalePixels(canvas.pixels, packOptions.scale);
        const pixels = filter ? filter.apply(scaled) : scaled;

        const texture = await encodeTexture(pixels, packOptions, job.codecs);
        files.push({ name: `${name}.${texture.ext}`, content: texture.bytes });

        let fallbackImage: ExportImage | undefined;
        if (fallback) {
            // Same size as the main image, so one data file fits both.
            const fallbackTexture = await encodeTexture(
                padPixels(pixels, texture.width, texture.height),
                fallback,
                job.codecs,
            );
            fallbackImage = exportImageOf(fallbackTexture, name);
            files.push({ name: fallbackImage.imageFile, content: fallbackTexture.bytes });
        }

        const options = sheetExportOptions(packOptions, name, texture, {
            imageData: bytesToBase64(texture.bytes),
            ...(fallbackImage ? { fallback: fallbackImage } : {}),
        });
        files.push({
            name: `${name}.${job.fileExt}`,
            content: renderExporter(job.template, rects, options, job.appInfo),
        });
    }

    return files;
}
