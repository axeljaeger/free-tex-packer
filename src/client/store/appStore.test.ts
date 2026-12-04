import { applyPackOptionsDefaults } from '@free-tex-packer/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryStorage } from '../test-support/memoryStorage';
import type { ImageMap, LoadedImage } from '../types';
import {
    addImages,
    clearImages,
    closeDialog,
    closeMessage,
    hideShader,
    openDialog,
    removeSelectedImages,
    replacePackOptions,
    selectAllImages,
    selectImage,
    setPackOptions,
    showMessage,
    showShader,
    useAppStore,
} from './appStore';

const initial = useAppStore.getState();

function image(name: string): LoadedImage {
    return { key: name, url: `blob:${name}`, width: 8, height: 8 } as LoadedImage;
}

function images(...paths: string[]): ImageMap {
    return Object.fromEntries(paths.map((path) => [path, image(path)]));
}

function click(path: string, mods: { ctrlKey?: boolean; shiftKey?: boolean } = {}) {
    return { path, isFolder: false, ctrlKey: false, shiftKey: false, ...mods };
}

beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    useAppStore.setState(initial, true);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('images', () => {
    it('adds images in smart-sort order and replaces equal paths', () => {
        addImages(images('walk/10.png', 'walk/2.png', 'b.png'));
        const replacement = image('again');
        addImages({ 'walk/1.png': image('walk/1.png'), 'walk/2.png': replacement, 'a.png': image('a.png') });

        const state = useAppStore.getState();
        expect(Object.keys(state.images)).toEqual(['a.png', 'b.png', 'walk/1.png', 'walk/2.png', 'walk/10.png']);
        expect(state.images['walk/2.png']).toBe(replacement);
    });

    it('keeps the same state object when nothing is added', () => {
        const before = useAppStore.getState().images;
        addImages({});
        expect(useAppStore.getState().images).toBe(before);
    });

    it('removes the selected images and drops them from the selection', () => {
        addImages(images('a.png', 'b.png', 'c.png'));
        selectImage(click('a.png'));
        selectImage(click('c.png', { ctrlKey: true }));

        removeSelectedImages();
        const state = useAppStore.getState();
        expect(Object.keys(state.images)).toEqual(['b.png']);
        expect(state.selection.selected).toEqual([]);
    });

    it('does nothing on delete without a selection', () => {
        addImages(images('a.png'));
        const before = useAppStore.getState().images;
        removeSelectedImages();
        expect(useAppStore.getState().images).toBe(before);
    });

    it('frees the thumbnails of replaced and removed images', () => {
        const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
        addImages(images('a.png', 'b.png'));
        addImages(images('a.png'));
        expect(revoke.mock.calls).toEqual([['blob:a.png']]);

        clearImages();
        expect(revoke.mock.calls.slice(1).flat().sort()).toEqual(['blob:a.png', 'blob:b.png']);
        revoke.mockRestore();
    });

    it('selects all and clears everything', () => {
        addImages(images('a.png', 'b.png'));
        selectAllImages();
        expect(useAppStore.getState().selection.selected).toEqual(['a.png', 'b.png']);

        clearImages();
        expect(useAppStore.getState().images).toEqual({});
        expect(useAppStore.getState().selection.selected).toEqual([]);
    });
});

describe('pack options', () => {
    it('validates changes and saves them for the next visit', () => {
        setPackOptions({ padding: 4, packer: 'no such packer' });

        const options = useAppStore.getState().packOptions;
        expect(options.padding).toBe(4);
        expect(options.packer).toBe(applyPackOptionsDefaults({}).packer);
        expect(JSON.parse(localStorage.getItem('t-packer-pack-options') ?? 'null')).toEqual(options);
    });

    it('replaces all options from a project and fills what is missing', () => {
        setPackOptions({ padding: 4 });
        replacePackOptions({ textureName: 'hero', tinify: true });

        const options = useAppStore.getState().packOptions;
        expect(options).toEqual(applyPackOptionsDefaults({ textureName: 'hero' }));
        expect(options).not.toHaveProperty('tinify');
    });

    it('keeps working when storage is blocked', () => {
        vi.stubGlobal('localStorage', {
            setItem() {
                throw new Error('QuotaExceededError');
            },
        });
        setPackOptions({ padding: 2 });
        expect(useAppStore.getState().packOptions.padding).toBe(2);
    });
});

describe('overlays', () => {
    it('keeps the first message until it is closed', () => {
        showMessage('first');
        showMessage('second');
        expect(useAppStore.getState().message?.content).toBe('first');

        closeMessage();
        showMessage('second', [{ caption: 'OK' }]);
        expect(useAppStore.getState().message).toEqual({ content: 'second', buttons: [{ caption: 'OK' }] });
    });

    it('shows the busy overlay with an optional text', () => {
        showShader('Encoding');
        expect(useAppStore.getState().shader).toEqual({ visible: true, text: 'Encoding' });
        hideShader();
        expect(useAppStore.getState().shader).toEqual({ visible: false, text: null });
    });

    it('opens and closes dialogs independently', () => {
        openDialog('about');
        openDialog('sheetSplitter');
        closeDialog('about');
        expect(useAppStore.getState().dialogs).toEqual({
            about: false,
            editCustomExporter: false,
            sheetSplitter: true,
        });
    });
});
