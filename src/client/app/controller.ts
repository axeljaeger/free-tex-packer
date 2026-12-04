/**
 * The app's work outside React: packs whenever images or layout options
 * change, exports, and renders the compression preview.
 */
import {
    bytesToBase64,
    type ExportOptions,
    fallbackSettings,
    getExporterByType,
    getFilterByType,
    getTextureFormat,
    padPixels,
} from '@free-tex-packer/core';
import Controller from 'platform/Controller';
import Downloader from 'platform/Downloader';

import { encodeInWorker, previewInWorker } from '../encoder';
import { startExporter } from '../exporters';
import { needsRepack, PackFailedError, packImagesToSheets } from '../packer';
import { hideShader, showMessage, showShader, useAppStore } from '../store/appStore';
import type { OutputFile } from '../types';
import { applyFilter, pixelsToCanvas, readPixels, scaleCanvas } from '../utils/canvas';
import I18 from '../utils/I18';
import Storage from '../utils/Storage';

const { getState, setState, subscribe } = useAppStore;

export const STORAGE_LANGUAGE_KEY = 'language';

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// Packing

let packing = false;
/** Set when images or options changed during a pack; the result is outdated and a new pack follows. */
let dirty = false;
let scheduled = false;

async function pack(): Promise<void> {
    if (packing) {
        dirty = true;
        return;
    }
    packing = true;
    dirty = false;

    const { images, packOptions } = getState();
    if (Object.keys(images).length > 0) showShader();

    let failure: unknown = null;
    try {
        const sheets = await packImagesToSheets(images, packOptions);
        if (!dirty) setState((state) => ({ sheets, preview: { ...state.preview, canvases: null } }));
    } catch (error) {
        failure = error;
    }

    packing = false;
    if (dirty) {
        void pack();
        return;
    }

    hideShader();
    if (failure) {
        const description =
            failure instanceof PackFailedError && failure.failure.kind === 'size'
                ? I18.f('INVALID_SIZE_ERROR', failure.failure.minWidth, failure.failure.minHeight)
                : errorMessage(failure);
        showMessage(description);
    } else if (getState().preview.enabled) {
        void refreshPreview();
    }
}

/** Packs once after the current batch of store changes. */
export function schedulePack(): void {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
        scheduled = false;
        void pack();
    }, 0);
}

// Compression preview

let previewRun = 0;

/**
 * Encodes each sheet as it would be exported (unscaled, with the filter) and
 * decodes it again, so the result view shows compression artifacts.
 */
export async function refreshPreview(): Promise<void> {
    const run = ++previewRun;
    const { sheets, packOptions } = getState();
    setState((state) => ({ preview: { ...state.preview, canvases: null, info: I18.f('PREVIEW_ENCODING') } }));

    try {
        const filter = getFilterByType(packOptions.filter);
        const canvases: HTMLCanvasElement[] = [];
        let total = 0;
        for (const sheet of sheets) {
            const canvas = filter ? applyFilter(filter, sheet.canvas) : sheet.canvas;
            const { image, byteLength } = await previewInWorker(readPixels(canvas), packOptions);
            canvases.push(pixelsToCanvas(image));
            total += byteLength;
        }
        if (run !== previewRun || !getState().preview.enabled) return;
        setState({ preview: { enabled: true, canvases, info: sheets.length ? formatBytes(total) : '' } });
    } catch (error) {
        if (run !== previewRun) return;
        setState((state) => ({ preview: { ...state.preview, canvases: null, info: '' } }));
        showMessage(I18.f('EXPORTER_ERROR', errorMessage(error)));
    }
}

export function setPreviewEnabled(enabled: boolean): void {
    previewRun++;
    setState({ preview: { enabled, canvases: null, info: '' } });
    if (enabled) void refreshPreview();
}

export function formatBytes(bytes: number): string {
    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

// Export

/** Encodes every sheet in the encoder worker and renders its data file. */
export async function exportSheets(): Promise<OutputFile[]> {
    const { sheets, packOptions } = getState();
    const exporter = getExporterByType(packOptions.exporter);
    if (!exporter) throw new Error(`Unknown format ${packOptions.exporter}`);

    const filter = getFilterByType(packOptions.filter);
    const format = getTextureFormat(packOptions.textureFormat);
    const fallback = fallbackSettings(packOptions);
    const files: OutputFile[] = [];

    for (const [ix, sheet] of sheets.entries()) {
        const fName = packOptions.textureName + (sheets.length > 1 ? `-${ix}` : '');

        const scaled = scaleCanvas(sheet.canvas, packOptions.scale);
        const pixels = readPixels(filter ? applyFilter(filter, scaled) : scaled);

        showShader(I18.f('ENCODING_PROGRESS', format.label, ix + 1, sheets.length));
        const texture = await encodeInWorker(pixels, packOptions);
        const imageData = bytesToBase64(texture.bytes);
        const imageFile = `${fName}.${texture.ext}`;
        files.push({ name: imageFile, content: imageData, base64: true });

        let fallbackImage: ExportOptions['fallback'];
        if (fallback) {
            // Same size as the main image, so one data file fits both.
            const fallbackTexture = await encodeInWorker(padPixels(pixels, texture.width, texture.height), fallback);
            fallbackImage = {
                imageFile: `${fName}.${fallbackTexture.ext}`,
                format: fallbackTexture.pixelFormat,
                textureFormat: fallbackTexture.format,
                mime: fallbackTexture.mime,
            };
            files.push({ name: fallbackImage.imageFile, content: bytesToBase64(fallbackTexture.bytes), base64: true });
        }

        const options: ExportOptions = {
            imageName: fName,
            imageFile,
            imageData,
            format: texture.pixelFormat,
            textureFormat: texture.format,
            mime: texture.mime,
            // A KTX2 sheet can be larger than the canvas: it is padded to whole compression blocks.
            imageWidth: texture.width,
            imageHeight: texture.height,
            removeFileExtension: packOptions.removeFileExtension,
            prependFolderName: packOptions.prependFolderName,
            base64Export: packOptions.base64Export,
            scale: packOptions.scale,
            trimMode: packOptions.trimMode,
            ...(fallbackImage ? { fallback: fallbackImage } : {}),
        };

        files.push({ name: `${fName}.${exporter.fileExt}`, content: startExporter(exporter, sheet.rects, options) });
    }

    return files;
}

export async function startExport(): Promise<void> {
    if (getState().sheets.length === 0) {
        showMessage(I18.f('NO_IMAGES_ERROR'));
        return;
    }

    const { fileName, savePath } = getState().packOptions;
    // Ask for write access now: after the encoding the click no longer counts as a user gesture.
    let allowed: boolean;
    try {
        allowed = await Downloader.prepare(savePath);
    } catch (error) {
        showMessage(I18.f('EXPORTER_ERROR', errorMessage(error)));
        return;
    }
    if (!allowed) {
        showMessage(I18.f('SAVE_PATH_DENIED', savePath));
        return;
    }

    showShader();
    try {
        const files = await exportSheets();
        await Downloader.run(files, fileName, savePath);
        hideShader();
    } catch (error) {
        hideShader();
        showMessage(I18.f('EXPORTER_ERROR', errorMessage(error)));
    }
}

// Language

export async function setLocale(locale: string): Promise<void> {
    I18.init(locale);
    await I18.load();
    Storage.save(STORAGE_LANGUAGE_KEY, I18.currentLocale);
    Controller.updateLocale();
    setState({ locale: I18.currentLocale });
}

/** Repacks when images or layout options change, and refreshes the preview for other option changes. */
export function startController(): () => void {
    const unsubscribe = subscribe((state, prev) => {
        if (state.images !== prev.images || needsRepack(prev.packOptions, state.packOptions)) {
            schedulePack();
        } else if (state.packOptions !== prev.packOptions && state.preview.enabled) {
            void refreshPreview();
        }
    });
    schedulePack();
    return unsubscribe;
}
