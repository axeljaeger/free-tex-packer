/** Where an image came from on disk; only the desktop app fills `folder`. */
export interface FsPath {
    name: string;
    path: string;
    folder: string;
}

/** An image the user added. The data URL identifies equal images for "detect identical". */
export type LoadedImage = HTMLImageElement & { _base64: string; fsPath?: FsPath };

/** Added images by path, such as `folder/hero.png`, in display order. */
export type ImageMap = Readonly<Record<string, LoadedImage>>;

/** One file of an export. */
export interface OutputFile {
    name: string;
    content: string;
    base64?: boolean;
}
