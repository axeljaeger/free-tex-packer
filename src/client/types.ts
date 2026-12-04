/** Where an image came from on disk; only the desktop app fills `folder`. */
export interface FsPath {
    name: string;
    path: string;
    folder: string;
}

/** An image the user added, decoded once. */
export interface LoadedImage {
    readonly bitmap: ImageBitmap;
    readonly width: number;
    readonly height: number;
    /** A hash of the file; equal files have equal keys, for "detect identical". */
    readonly key: string;
    /** An object URL of the file, for the thumbnail in the images list. */
    readonly url: string;
    readonly fsPath?: FsPath;
}

/** Added images by path, such as `folder/hero.png`, in display order. */
export type ImageMap = Readonly<Record<string, LoadedImage>>;

/** One file of an export. */
export interface OutputFile {
    name: string;
    content: string;
    base64?: boolean;
}
