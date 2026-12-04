import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { expect, type Page, test } from '@playwright/test';

/**
 * The File System Access API in Chromium. Playwright can't click through the
 * system dialogs, so the pickers return folders of the origin private file
 * system, which are the same kind of handle.
 */
const fixtures = path.join(__dirname, 'fixtures/sprites');
const SPRITES = ['block.png', 'walk_1.png', 'walk_2.png', 'walk_3.png', 'walk_4.png'];

test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium has the File System Access API');

async function mockPickers(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const root = () => navigator.storage.getDirectory();
        // The images picker opens "sprites", the export picker "export".
        const dirFor = async (id?: string) =>
            (await root()).getDirectoryHandle(id === 'export' ? 'export' : 'sprites', { create: true });
        Object.assign(window, {
            showDirectoryPicker: (options?: { id?: string }) => dirFor(options?.id),
            showOpenFilePicker: async () => {
                const dir = await dirFor('images');
                const hero = await dir.getDirectoryHandle('hero');
                return Promise.all([dir.getFileHandle('block.png'), hero.getFileHandle('walk_1.png')]);
            },
        });
    });
}

/** Copies the sprite fixtures into the origin private file system. */
async function writeSprites(page: Page): Promise<void> {
    const files = await Promise.all(
        SPRITES.map(async (name) => ({ name, data: [...(await readFile(path.join(fixtures, name)))] })),
    );
    await page.evaluate(async (list) => {
        const root = await navigator.storage.getDirectory();
        for (const entry of ['sprites', 'export']) await root.removeEntry(entry, { recursive: true }).catch(() => {});
        const dir = await root.getDirectoryHandle('sprites', { create: true });
        const sub = await dir.getDirectoryHandle('hero', { create: true });
        for (const { name, data } of list) {
            const target = name.startsWith('walk') ? sub : dir;
            const writable = await (await target.getFileHandle(name, { create: true })).createWritable();
            await writable.write(new Uint8Array(data));
            await writable.close();
        }
    }, files);
}

/** The names of the files in the private "export" folder. */
function exportedFiles(page: Page): Promise<string[]> {
    return page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const dir = await root.getDirectoryHandle('export', { create: true });
        const names: string[] = [];
        for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name);
        return names.sort();
    });
}

test.beforeEach(async ({ page }) => {
    await mockPickers(page);
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'Split sheet' })).toBeVisible();
    await writeSprites(page);
});

test('adds images and folders with the system dialogs', async ({ page }) => {
    await page.getByRole('button', { name: 'Add images' }).click();
    await expect(page.getByRole('treeitem')).toHaveCount(2);

    await page.getByRole('button', { name: 'Add folder' }).click();
    // block.png, walk_1.png, and the folders sprites and hero with five images.
    await expect(page.getByRole('treeitem', { name: /^sprites/ })).toBeVisible();
    await expect(page.getByRole('treeitem')).toHaveCount(2 + 2 + SPRITES.length);
});

test('exports into the chosen folder and remembers it after a reload', async ({ page }) => {
    const savePath = page.getByLabel('Save path');
    await expect(savePath).toHaveValue('');
    await expect(savePath).toHaveAttribute('placeholder', 'ZIP download');

    await page.getByRole('button', { name: 'Add folder' }).click();
    await expect(page.locator('.texture-view canvas')).toHaveCount(1);

    await page.getByRole('button', { name: 'Choose the folder to export into' }).click();
    await expect(savePath).toHaveValue('export');

    let downloads = 0;
    page.on('download', () => downloads++);
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await expect.poll(() => exportedFiles(page)).toEqual(['texture.json', 'texture.png']);
    expect(downloads).toBe(0);
    const json = await page.evaluate(async () => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('export');
        return (await (await dir.getFileHandle('texture.json')).getFile()).text();
    });
    const frames = Object.keys((JSON.parse(json) as { frames: Record<string, unknown> }).frames);
    expect(frames).toContain('sprites/block.png');
    expect(frames).toContain('sprites/hero/walk_1.png');

    await page.reload();
    await expect(page.getByLabel('Save path')).toHaveValue('export');

    // Back to ZIP downloads.
    await page.getByRole('button', { name: 'Download as ZIP again' }).click();
    await expect(page.getByLabel('Save path')).toHaveValue('');
    await page.reload();
    await expect(page.getByLabel('Save path')).toHaveValue('');
});
