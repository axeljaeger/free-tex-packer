import type { LoadedImage, OutputFile } from '../types';

/**
 * What a shell (web, later Tauri) provides to the app. Each shell has its own
 * folder with one module per adapter; Vite's `platform` alias picks the folder.
 */
export interface PlatformController {
    /** Called once at start, before the first render. */
    init(): void;
    /** Called after the strings of a new locale are loaded, for native menus. */
    updateLocale(): void;
}

export interface PlatformFileSystem {
    /** Whether the shell has its own dialogs; otherwise the UI uses file inputs. */
    readonly native: boolean;
    addImages(): Promise<Record<string, LoadedImage>>;
    addFolder(): Promise<Record<string, LoadedImage>>;
    /** Asks for an export folder; null when cancelled or not supported. */
    selectFolder(): Promise<string | null>;
}

export interface PlatformDownloader {
    /** Saves the exported files: as a ZIP download on the web, into `savePath` on the desktop. */
    run(files: readonly OutputFile[], fileName: string, savePath?: string): Promise<void>;
}
