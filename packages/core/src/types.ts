/** An axis-aligned rectangle in pixels, as the exporters write it. */
export interface FrameRect {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface Size {
    w: number;
    h: number;
}

/** Anything that has pixel dimensions: an image, a bitmap or a canvas. */
export interface ImageSize {
    readonly width: number;
    readonly height: number;
}

/**
 * RGBA pixels, 4 bytes per pixel, row by row. `ImageData` satisfies this,
 * but so does a plain object, which keeps the core usable without a DOM.
 */
export interface PixelBuffer {
    readonly width: number;
    readonly height: number;
    readonly data: Uint8ClampedArray;
}

/** The geometry of one sprite in a sheet. */
export interface SpriteFrame {
    /** Position and size inside the sheet. */
    frame: FrameRect;
    /** The trimmed area inside the original image. */
    spriteSourceSize: FrameRect;
    /** Size of the original image. */
    sourceSize: Size;
    rotated: boolean;
    trimmed: boolean;
}

/** Something a packer can place: it reads `frame.w`/`frame.h` and writes `frame.x`/`frame.y` and `rotated`. */
export interface Packable {
    frame: FrameRect;
    rotated: boolean;
}

/** One sprite going through packing, trimming and export. */
export interface SpriteRect<TImage = unknown> extends SpriteFrame {
    /** File name without extension. */
    name: string;
    /** Key of the image in the input map, usually a path such as `folder/hero.png`. */
    file: string;
    /** For a clone of an identical sprite: the file it was cloned for. */
    originalFile?: string;
    image: TImage;
    /** Set on a sprite whose pixels match an earlier one, which is packed in its place. */
    identical?: SpriteRect<TImage>;
    /** A clone shares the pixels of another sprite, so the renderer skips it. */
    skipRender?: boolean;
    cloned?: boolean;
}
