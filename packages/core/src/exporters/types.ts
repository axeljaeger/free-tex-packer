/**
 * Whether the target of an exporter reads KTX2 (Basis Universal) sheets:
 * `yes` out of the box, `loader` only with a KTX2 loader, runtime or package
 * added to the project, `no` not at all. The README lists the details.
 */
export type Ktx2Support = 'yes' | 'loader' | 'no';

/** One output format: a Mustache template plus what it supports. */
export interface ExporterDefinition {
    type: string;
    description: string;
    ktx2: Ktx2Support;
    allowTrim: boolean;
    allowRotation: boolean;
    /** File name of the built-in template in `packages/core/templates`; empty for `custom`. */
    template: string;
    /** Extension of the data file, without the dot. */
    fileExt: string;
    /** Locks trim and rotation to the values above. */
    predefined?: boolean;
    /** Template text, when it is already loaded or the user wrote it (`custom`). */
    content?: string;
}

/** Information about the app that templates write into their headers. */
export interface AppInfo {
    displayName: string;
    version: string;
    url: string;
}

/** One image file of a sheet, as templates see it in `config.images` and `config.fallback`. */
export interface ExportImage {
    imageFile: string;
    /** Pixel format, such as `RGBA8888` or `UASTC`. */
    format: string;
    textureFormat: string;
    mime: string;
}

/** Settings for one exported sheet, passed to the template as `config`. */
export interface ExportOptions {
    /** Base name of the image file, without extension. Defaults to `texture`. */
    imageName?: string;
    /** File name of the image. Defaults to `<imageName>.<textureFormat>`. */
    imageFile?: string;
    /** Base64 image data without the `data:` prefix, for `base64Export`. */
    imageData?: string;
    /** Pixel format, such as `RGBA8888`. */
    format?: string;
    textureFormat: string;
    /** MIME type of the image, for the `data:` prefix of `base64Export`. Defaults to PNG or JPEG by `textureFormat`. */
    mime?: string;
    imageWidth: number;
    imageHeight: number;
    scale?: number;
    removeFileExtension?: boolean;
    prependFolderName?: boolean;
    base64Export?: boolean;
    trimMode?: 'trim' | 'crop';
    trimSpriteNames?: boolean;
    /** The same sheet in a second format, such as PNG next to KTX2. */
    fallback?: ExportImage;
}

/** What a template sees as `config`. */
export interface ExportConfig extends ExportOptions {
    imageName: string;
    imageFile: string;
    format: string;
    scale: number;
    base64Prefix: string;
    /** Every image of the sheet: the main one first, then the fallback if there is one. */
    images: ExportImage[];
}

/** What a template sees for each entry of `rects`. */
export interface ExportRect {
    name: string;
    frame: { x: number; y: number; w: number; h: number; hw: number; hh: number };
    spriteSourceSize: { x: number; y: number; w: number; h: number };
    sourceSize: { w: number; h: number };
    rotated: boolean;
    trimmed: boolean;
    first?: boolean;
    last?: boolean;
}

/** The full view passed to a template. */
export interface ExportView {
    rects: ExportRect[];
    config: ExportConfig;
    appInfo: AppInfo;
}
