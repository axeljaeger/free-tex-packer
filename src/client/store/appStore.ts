import { applyPackOptionsDefaults, type PackOptions, smartSortImages } from '@free-tex-packer/core';
import { create } from 'zustand';

import type { Sheet } from '../packer';
import type { ImageMap, LoadedImage } from '../types';
import Storage from '../utils/Storage';
import { applySelect, EMPTY_SELECTION, pruneSelection, type SelectEvent, type Selection, selectAll } from './selection';

export const STORAGE_OPTIONS_KEY = 'pack-options';

export interface MessageButton {
    caption: string;
    callback?: () => void;
}

export interface Message {
    content: string;
    /** Shown in this order; an OK button when empty. */
    buttons: readonly MessageButton[];
}

/** A release the desktop app offers to install. */
export interface UpdateInfo {
    releaseName: string;
    /** HTML from the release on GitHub. */
    releaseNotes: string;
}

export type Dialog = 'about' | 'editCustomExporter' | 'sheetSplitter';

export interface PreviewState {
    enabled: boolean;
    /** One decoded sheet per packed sheet, or null while encoding. */
    canvases: readonly HTMLCanvasElement[] | null;
    /** The total file size, or a progress text. */
    info: string;
}

export interface AppState {
    /** The language the strings are loaded for; changing it re-renders the UI. */
    locale: string;
    images: ImageMap;
    selection: Selection;
    packOptions: PackOptions;
    sheets: readonly Sheet[];
    /** The busy overlay; `text` replaces "Please wait". */
    shader: { visible: boolean; text: string | null };
    message: Message | null;
    dialogs: Readonly<Record<Dialog, boolean>>;
    updater: UpdateInfo | null;
    downloadProgress: number;
    preview: PreviewState;
}

function loadPackOptions(): PackOptions {
    return applyPackOptionsDefaults(Storage.load(STORAGE_OPTIONS_KEY));
}

export const useAppStore = create<AppState>()(() => ({
    locale: 'en',
    images: {},
    selection: EMPTY_SELECTION,
    packOptions: loadPackOptions(),
    sheets: [],
    shader: { visible: false, text: null },
    message: null,
    dialogs: { about: false, editCustomExporter: false, sheetSplitter: false },
    updater: null,
    downloadProgress: 0,
    preview: { enabled: false, canvases: null, info: '' },
}));

const { getState, setState } = useAppStore;

/** Sorts images by path, with numbers in natural order (walk_2 before walk_10). */
export function sortImages(images: ImageMap): Record<string, LoadedImage> {
    const sorted: Record<string, LoadedImage> = {};
    for (const name of Object.keys(images).sort(smartSortImages)) {
        const image = images[name];
        if (image) sorted[name] = image;
    }
    return sorted;
}

function setImages(images: ImageMap): void {
    const paths = Object.keys(images);
    setState((state) => ({ images, selection: pruneSelection(paths, state.selection) }));
}

// Images

export function addImages(data: ImageMap): void {
    if (Object.keys(data).length === 0) return;
    setImages(sortImages({ ...getState().images, ...data }));
}

export function removeSelectedImages(): void {
    const { images, selection } = getState();
    if (selection.selected.length === 0) return;
    const remaining = { ...images };
    for (const path of selection.selected) delete remaining[path];
    setImages(remaining);
}

export function clearImages(): void {
    setState({ images: {}, selection: EMPTY_SELECTION });
}

export function selectImage(event: SelectEvent): void {
    setState((state) => ({ selection: applySelect(Object.keys(state.images), state.selection, event) }));
}

export function selectAllImages(): void {
    setState((state) => ({ selection: selectAll(Object.keys(state.images), state.selection) }));
}

export function clearSelection(): void {
    setState({ selection: EMPTY_SELECTION });
}

// Pack options

/** Changes some pack options; they are validated and, on the web, saved for the next visit. */
export function setPackOptions(changes: Partial<PackOptions>): void {
    const packOptions = applyPackOptionsDefaults({ ...getState().packOptions, ...changes });
    setState({ packOptions });
    if (PLATFORM === 'web') savePackOptions();
}

/** Replaces all pack options, for example from a project file. */
export function replacePackOptions(data: unknown): void {
    setState({ packOptions: applyPackOptionsDefaults(data) });
    if (PLATFORM === 'web') savePackOptions();
}

export function savePackOptions(): void {
    Storage.save(STORAGE_OPTIONS_KEY, getState().packOptions);
}

// Overlays and dialogs

export function showShader(text: string | null = null): void {
    setState({ shader: { visible: true, text } });
}

export function hideShader(): void {
    setState({ shader: { visible: false, text: null } });
}

/** Shows a message box, unless one is already open. */
export function showMessage(content: string, buttons: readonly MessageButton[] = []): void {
    if (getState().message) return;
    setState({ message: { content, buttons } });
}

export function closeMessage(): void {
    setState({ message: null });
}

export function openDialog(dialog: Dialog): void {
    setState((state) => ({ dialogs: { ...state.dialogs, [dialog]: true } }));
}

export function closeDialog(dialog: Dialog): void {
    setState((state) => ({ dialogs: { ...state.dialogs, [dialog]: false } }));
}

export function showUpdater(info: UpdateInfo | null): void {
    setState({ updater: info, downloadProgress: 0 });
}

export function setDownloadProgress(downloadProgress: number): void {
    setState({ downloadProgress });
}
