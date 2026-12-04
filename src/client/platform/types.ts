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
    /** The shell has its own dialogs and saves into paths the user types; the UI shows no file inputs. */
    readonly native: boolean;
    /** `addImages` and `addFolder` open dialogs; otherwise the UI uses file inputs. */
    readonly canOpenDialogs: boolean;
    /** The export can go straight into a folder that `selectFolder` picks; otherwise it is a download. */
    readonly canSaveToFolder: boolean;
    addImages(): Promise<Record<string, LoadedImage>>;
    addFolder(): Promise<Record<string, LoadedImage>>;
    /** Asks for an export folder and returns its path or name for `savePath`; null when cancelled. */
    selectFolder(): Promise<string | null>;
    /** Forgets the export folder that `selectFolder` picked. */
    clearFolder(): Promise<void>;
}

export interface PlatformDownloader {
    /**
     * Called right in the export click, before the slow encoding: asks for the
     * permission to write into `savePath` while the click still counts as a
     * user gesture. False when the user refused.
     */
    prepare(savePath: string): Promise<boolean>;
    /** Saves the exported files: into `savePath` when it names a folder the shell can write to, otherwise as a ZIP download. */
    run(files: readonly OutputFile[], fileName: string, savePath?: string): Promise<void>;
}
