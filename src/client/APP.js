import { Observer, GLOBAL_EVENT } from './Observer';
import { getFilterByType, PackError, packImages } from '@free-tex-packer/core';
import TextureRenderer, { applyFilter, readPixels } from './utils/TextureRenderer';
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

    doPack() {
        let result;
        try {
            result = packImages(this.images, this.packOptions, {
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

        for (const data of res) {
            const renderer = new TextureRenderer(data, this.packOptions);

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
        const exporter = this.packOptions.exporter;
        const textureName = this.packOptions.textureName;
        const filter = getFilterByType(this.packOptions.filter);

        const files = [];

        let ix = 0;
        for (const item of this.packResult) {
            const fName = textureName + (this.packResult.length > 1 ? `-${ix}` : '');

            const buffer = item.renderer.scale(this.packOptions.scale);

            let imageData = (filter ? applyFilter(filter, buffer) : buffer).toDataURL(
                this.packOptions.textureFormat === 'png' ? 'image/png' : 'image/jpeg',
            );
            const parts = imageData.split(',');
            parts.shift();
            imageData = parts.join(',');

            files.push({
                name: `${fName}.${this.packOptions.textureFormat}`,
                content: imageData,
                base64: true,
            });

            //TODO: move to options
            const pixelFormat = this.packOptions.textureFormat === 'png' ? 'RGBA8888' : 'RGB888';

            const options = {
                imageName: `${fName}`,
                imageFile: `${fName}.${this.packOptions.textureFormat}`,
                imageData: imageData,
                format: pixelFormat,
                textureFormat: this.packOptions.textureFormat,
                imageWidth: buffer.width,
                imageHeight: buffer.height,
                removeFileExtension: this.packOptions.removeFileExtension,
                prependFolderName: this.packOptions.prependFolderName,
                base64Export: this.packOptions.base64Export,
                scale: this.packOptions.scale,
                trimMode: this.packOptions.trimMode,
            };

            try {
                files.push({
                    name: `${fName}.${this.packOptions.exporter.fileExt}`,
                    content: startExporter(exporter, item.data, options),
                });
            } catch (e) {
                Observer.emit(GLOBAL_EVENT.HIDE_SHADER);
                Observer.emit(GLOBAL_EVENT.SHOW_MESSAGE, I18.f('EXPORTER_ERROR', e instanceof Error ? e.message : e));
                return;
            }

            ix++;
        }

        Downloader.run(files, this.packOptions.fileName, this.packOptions.savePath);
        Observer.emit(GLOBAL_EVENT.HIDE_SHADER);
    }
}

export default APP;
