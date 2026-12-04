import FileSystem from 'platform/FileSystem';
import { type ChangeEvent, type DragEvent, useEffect, useMemo, useState } from 'react';

import {
    addImages,
    clearImages,
    hideShader,
    removeSelectedImages,
    selectAllImages,
    selectImage,
    showMessage,
    showShader,
    useAppStore,
} from '../store/appStore';
import { buildImageTree } from '../store/imageTree';
import type { LoadedImage } from '../types';
import I18, { type MessageKey } from '../utils/I18';
import { IMAGE_TYPES, loadFolderInputImages, loadLocalImages, loadZipImages } from '../utils/imageLoaders';
import ImagesTree from './ImagesTree';

const ZIP_TYPES = '.zip,application/octet-stream,application/zip,application/x-zip,application/x-zip-compressed';

/** Shows the busy overlay while `load` runs and adds what it loaded. */
async function load(task: () => Promise<Record<string, LoadedImage>>, errorKey?: MessageKey): Promise<void> {
    showShader();
    try {
        addImages(await task());
        hideShader();
    } catch {
        hideShader();
        if (errorKey) showMessage(I18.f(errorKey));
    }
}

/** Turns a file input into a folder picker; every browser supports the prefixed attribute. */
function enableDirectoryPicking(input: HTMLInputElement | null): void {
    if (input) input.webkitdirectory = true;
}

const TEXT_INPUT_TYPES = new Set(['text', 'number', 'search', 'email', 'url', 'password', 'tel']);

/** True while the user edits text, where Ctrl+A selects the text instead of the images. */
function isEditingText(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
    return target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type);
}

export default function ImagesList() {
    const images = useAppStore((state) => state.images);
    const selection = useAppStore((state) => state.selection);
    const [dragOver, setDragOver] = useState(false);

    const paths = useMemo(() => Object.keys(images), [images]);
    const selected = useMemo(() => new Set(selection.selected), [selection.selected]);
    const tree = useMemo(() => buildImageTree(paths, selected), [paths, selected]);

    useEffect(() => {
        // Ctrl+A selects all images, unless the user is editing a field.
        const handleKeys = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !isEditingText(e.target)) {
                e.preventDefault();
                selectAllImages();
            }
        };
        window.addEventListener('keydown', handleKeys);
        return () => window.removeEventListener('keydown', handleKeys);
    }, []);

    const onAddImages = (e: ChangeEvent<HTMLInputElement>) => {
        const files = [...(e.target.files ?? [])];
        // Clear the input, so choosing the same files again fires a change.
        e.target.value = '';
        if (files.length) void load(() => loadLocalImages(files));
    };

    const onAddFolder = (e: ChangeEvent<HTMLInputElement>) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = '';
        if (files.length) void load(() => loadFolderInputImages(files), 'READ_FILES_ERROR');
    };

    const onAddZip = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) void load(() => loadZipImages(file), 'INVALID_ZIP_ERROR');
    };

    const onDrop = (e: DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        const files = [...e.dataTransfer.files];
        if (files.length) void load(() => loadLocalImages(files));
    };

    const clear = () => {
        if (!paths.length) return;
        showMessage(I18.f('CLEAR_WARNING'), [
            { caption: I18.f('YES'), callback: clearImages },
            { caption: I18.f('NO') },
        ]);
    };

    return (
        <div className="images-list border-color-gray back-white">
            <div className="images-controllers border-color-gray">
                {FileSystem.native || FileSystem.canOpenDialogs ? (
                    <span>
                        <button
                            type="button"
                            className="btn back-800 border-color-gray color-white"
                            onClick={() => void load(() => FileSystem.addImages(), 'READ_FILES_ERROR')}
                            title={I18.f('ADD_IMAGES_TITLE')}
                        >
                            {I18.f('ADD_IMAGES')}
                        </button>
                        <button
                            type="button"
                            className="btn back-800 border-color-gray color-white"
                            onClick={() => void load(() => FileSystem.addFolder(), 'READ_FILES_ERROR')}
                            title={I18.f('ADD_FOLDER_TITLE')}
                        >
                            {I18.f('ADD_FOLDER')}
                        </button>
                    </span>
                ) : (
                    <span>
                        <div
                            className="btn back-800 border-color-gray color-white file-upload"
                            title={I18.f('ADD_IMAGES_TITLE')}
                        >
                            {I18.f('ADD_IMAGES')}
                            <input
                                type="file"
                                aria-label={I18.f('ADD_IMAGES')}
                                multiple
                                accept={IMAGE_TYPES.join(',')}
                                onChange={onAddImages}
                            />
                        </div>
                        <div
                            className="btn back-800 border-color-gray color-white file-upload"
                            title={I18.f('ADD_FOLDER_TITLE')}
                        >
                            {I18.f('ADD_FOLDER')}
                            <input
                                type="file"
                                aria-label={I18.f('ADD_FOLDER')}
                                ref={enableDirectoryPicking}
                                onChange={onAddFolder}
                            />
                        </div>
                    </span>
                )}
                {FileSystem.native ? null : (
                    <div
                        className="btn back-800 border-color-gray color-white file-upload"
                        title={I18.f('ADD_ZIP_TITLE')}
                    >
                        {I18.f('ADD_ZIP')}
                        <input type="file" aria-label={I18.f('ADD_ZIP')} accept={ZIP_TYPES} onChange={onAddZip} />
                    </div>
                )}

                <button
                    type="button"
                    className="btn back-800 border-color-gray color-white"
                    onClick={removeSelectedImages}
                    title={I18.f('DELETE_TITLE')}
                >
                    {I18.f('DELETE')}
                </button>
                <button
                    type="button"
                    className="btn back-800 border-color-gray color-white"
                    onClick={clear}
                    title={I18.f('CLEAR_TITLE')}
                >
                    {I18.f('CLEAR')}
                </button>

                <hr />
            </div>

            {/* biome-ignore lint/a11y/noStaticElementInteractions: a drop zone for dragged files; the buttons above open the same file dialogs. */}
            <div
                className="images-tree"
                onDrop={onDrop}
                onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
            >
                <ImagesTree
                    root={tree}
                    images={images}
                    selected={selected}
                    current={selection.current}
                    onSelect={selectImage}
                />
                {paths.length > 0 ? null : (
                    <div className={`image-drop-help${dragOver ? ' selected' : ''}`}>{I18.f('IMAGE_DROP_HELP')}</div>
                )}
            </div>
        </div>
    );
}
