import { Observer, GLOBAL_EVENT } from './Observer';
import {
    applyTextureConstraints,
    bytesToBase64,
    getFilterByType,
    getTextureFormat,
    PackError,
    packImages,
} from '@free-tex-packer/core';
import TextureRenderer, { applyFilter, readPixels } from './utils/TextureRenderer';
import { encodeInWorker } from './encoder';
import I18 from './utils/I18';
import { startExporter } from './exporters';
import Downloader from 'platform/Downloader';

let INSTANCE = null;

class APP {
    constructor() {
        INSTANCE = this;

        this.images = {};
        this.packOptions = {};
        this.packResult = null;

        this.onPackComplete = this.onPackComplete.bind(this);
        this.onPackError = this.onPackError.bind(this);

        Observer.on(GLOBAL_EVENT.IMAGES_LIST_CHANGED, this.onImagesListChanged, this);
        Observer.on(GLOBAL_EVENT.PACK_OPTIONS_CHANGED, this.onPackOptionsChanged, this);
        Observer.on(GLOBAL_EVENT.PACK_EXPORTER_CHANGED, this.onPackExporterOptionsChanged, this);
        Observer.on(GLOBAL_EVENT.START_EXPORT, this.startExport, this);
    }

    static get i() {
        return INSTANCE;
    }

    onImagesListChanged(data) {
        this.images = data;
        this.pack();
    }

    onPackOptionsChanged(data) {
        this.packOptions = data;
        this.pack();
    }

    onPackExporterOptionsChanged(data) {
        this.packOptions = data;
    }

    pack() {
        const keys = Object.keys(this.images);

        if (keys.length > 0) {
            Observer.emit(GLOBAL_EVENT.SHOW_SHADER);
            setTimeout(() => this.doPack(), 0);
        } else {
            this.doPack();
        }
    }

    /** The pack options with what the texture format needs, such as KTX2 block sizes. */
    getEffectivePackOptions() {
        return applyTextureConstraints(this.packOptions, this.packOptions).options;
    }

    doPack() {
        let result;
        try {
            result = packImages(this.images, this.getEffectivePackOptions(), {
                readPixels,
                imageKey: (image) => image._base64,
            });
        } catch (e) {
            const description =
                e instanceof PackError ? I18.f('INVALID_SIZE_ERROR', e.minWidth, e.minHeight) : String(e?.message ?? e);
            this.onPackError({ description });
            return;
        }
        this.onPackComplete(result);
    }

    onPackComplete(res) {
        this.packResult = [];
        const options = this.getEffectivePackOptions();

        for (const data of res) {
            const renderer = new TextureRenderer(data, options);

            this.packResult.push({
                data: data,
                buffer: renderer.buffer,
                renderer: renderer,
            });
        }

        Observer.emit(GLOBAL_EVENT.PACK_COMPLETE, this.packResult);
        Observer.emit(GLOBAL_EVENT.HIDE_SHADER);
    }

    onPackError(err) {
        Observer.emit(GLOBAL_EVENT.HIDE_SHADER);
        Observer.emit(GLOBAL_EVENT.SHOW_MESSAGE, err.description);
    }

    startExport() {
        if (!this.packResult?.length) {
            Observer.emit(GLOBAL_EVENT.SHOW_MESSAGE, I18.f('NO_IMAGES_ERROR'));
            return;
        }

        Observer.emit(GLOBAL_EVENT.SHOW_SHADER);
        setTimeout(() => this.doExport(), 0);
    }

    doExport() {
        this.exportSheets().then(
            (files) => {
                if (files) Downloader.run(files, this.packOptions.fileName, this.packOptions.savePath);
                Observer.emit(GLOBAL_EVENT.HIDE_SHADER);
            },
            (e) => {
                Observer.emit(GLOBAL_EVENT.HIDE_SHADER);
                Observer.emit(GLOBAL_EVENT.SHOW_MESSAGE, I18.f('EXPORTER_ERROR', e instanceof Error ? e.message : e));
            },
        );
    }

    /** Encodes every sheet in the encoder worker and renders its data file. */
    async exportSheets() {
        const exporter = this.packOptions.exporter;
        const textureName = this.packOptions.textureName;
        const filter = getFilterByType(this.packOptions.filter);
        const format = getTextureFormat(this.packOptions.textureFormat);

        const files = [];

        let ix = 0;
        for (const item of this.packResult) {
            const fName = textureName + (this.packResult.length > 1 ? `-${ix}` : '');

            const buffer = item.renderer.scale(this.packOptions.scale);
            const canvas = filter ? applyFilter(filter, buffer) : buffer;
            const pixels = readPixels(canvas);

            Observer.emit(
                GLOBAL_EVENT.SHADER_PROGRESS,
                I18.f('ENCODING_PROGRESS', format.label, ix + 1, this.packResult.length),
            );
            const texture = await encodeInWorker(pixels, this.packOptions);
            const imageData = bytesToBase64(texture.bytes);
            const imageFile = `${fName}.${texture.ext}`;

            files.push({
                name: imageFile,
                content: imageData,
                base64: true,
            });

            const options = {
                imageName: `${fName}`,
                imageFile,
                imageData,
                format: texture.pixelFormat,
                textureFormat: texture.format,
                mime: texture.mime,
                // A KTX2 sheet can be larger than the canvas: it is padded to whole compression blocks.
                imageWidth: texture.width,
                imageHeight: texture.height,
                removeFileExtension: this.packOptions.removeFileExtension,
                prependFolderName: this.packOptions.prependFolderName,
                base64Export: this.packOptions.base64Export,
                scale: this.packOptions.scale,
                trimMode: this.packOptions.trimMode,
            };

            files.push({
                name: `${fName}.${this.packOptions.exporter.fileExt}`,
                content: startExporter(exporter, item.data, options),
            });

            ix++;
        }

        return files;
    }
}

export default APP;
