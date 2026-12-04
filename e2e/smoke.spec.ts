import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { expect, type Page, test } from '@playwright/test';
import JSZip from 'jszip';

const fixtures = path.join(__dirname, 'fixtures/sprites');
const SPRITES = ['block.png', 'walk_1.png', 'walk_2.png', 'walk_3.png', 'walk_4.png'];

/** Errors the page logged; a smoke test fails on any of them. */
function collectErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    return errors;
}

/** Makes Chromium look like a browser without the File System Access API. */
async function hideFilePickers(page: Page): Promise<void> {
    await page.addInitScript(() => {
        for (const name of ['showOpenFilePicker', 'showDirectoryPicker', 'showSaveFilePicker']) {
            Object.defineProperty(window, name, { value: undefined, configurable: true, writable: true });
        }
    });
}

async function addSprites(page: Page): Promise<void> {
    await page.getByLabel('Add images').setInputFiles(SPRITES.map((name) => path.join(fixtures, name)));
    await expect(page.getByRole('treeitem')).toHaveCount(SPRITES.length);
    await expect(page.locator('.texture-view canvas')).toHaveCount(1);
}

/** Exports and returns the files of the downloaded ZIP. */
async function exportZip(page: Page): Promise<JSZip> {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('pack-result.zip');
    return JSZip.loadAsync(await readFile(await download.path()));
}

test.beforeEach(async ({ page }) => {
    // These tests use the file inputs every browser has; fileAccess.spec.ts covers the pickers of Chromium.
    await hideFilePickers(page);
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'Split sheet' })).toBeVisible();
});

test('packs images in the worker and exports PNG with JSON', async ({ page }) => {
    const errors = collectErrors(page);
    const workers: string[] = [];
    page.on('worker', (worker) => workers.push(worker.url()));

    await addSprites(page);
    expect(workers.some((url) => url.includes('pack.worker'))).toBe(true);

    // walk_4 equals walk_2, so "detect identical" packs it once.
    const size = await page.locator('.texture-view canvas').evaluate((canvas: HTMLCanvasElement) => ({
        width: canvas.width,
        height: canvas.height,
    }));
    expect(size.width).toBeGreaterThan(0);
    expect(size.height).toBeGreaterThan(0);

    const zip = await exportZip(page);
    expect(Object.keys(zip.files).sort()).toEqual(['texture.json', 'texture.png']);

    const data = JSON.parse((await zip.file('texture.json')?.async('string')) ?? '{}') as {
        frames: Record<string, { frame: { x: number; y: number }; trimmed: boolean }>;
        meta: { size: { w: number; h: number } };
    };
    expect(Object.keys(data.frames).sort()).toEqual(SPRITES);
    expect(data.frames['walk_4.png']?.frame).toEqual(data.frames['walk_2.png']?.frame);
    expect(data.frames['walk_1.png']?.trimmed).toBe(true);
    expect(data.meta.size).toEqual({ w: size.width, h: size.height });

    const png = await zip.file('texture.png')?.async('uint8array');
    expect([...(png ?? []).slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
    expect(errors).toEqual([]);
});

test('exports WebP with the WASM encoder', async ({ page }) => {
    await addSprites(page);
    await page.getByLabel('Texture format').selectOption('webp');
    const zip = await exportZip(page);
    expect(Object.keys(zip.files).sort()).toEqual(['texture.json', 'texture.webp']);
    const webp = await zip.file('texture.webp')?.async('uint8array');
    expect(new TextDecoder().decode(webp?.slice(8, 12))).toBe('WEBP');
});

test('adds a folder through the folder input and keeps its structure in the names', async ({ page }) => {
    await page.getByLabel('Add folder').setInputFiles(fixtures);
    await expect(page.getByRole('treeitem')).toHaveCount(SPRITES.length + 1);
    // Without a folder to write to, the export stays a ZIP download.
    await expect(page.getByLabel('Save path')).toHaveCount(0);

    const zip = await exportZip(page);
    const data = JSON.parse((await zip.file('texture.json')?.async('string')) ?? '{}') as {
        frames: Record<string, unknown>;
    };
    expect(Object.keys(data.frames).sort()).toEqual(SPRITES.map((name) => `sprites/${name}`));
});

test('selects with click, Shift and Ctrl+A, and deletes the selection', async ({ page }) => {
    await addSprites(page);
    const items = page.getByRole('treeitem');

    await items.filter({ hasText: 'walk_1.png' }).click();
    await items.filter({ hasText: 'walk_3.png' }).click({ modifiers: ['Shift'] });
    await expect(page.locator('[role=treeitem][aria-selected=true]')).toHaveCount(3);

    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(items).toHaveCount(2);

    await page.locator('body').press('Control+a');
    await expect(page.locator('[role=treeitem][aria-selected=true]')).toHaveCount(2);
});

test('shows an error when the sprites do not fit', async ({ page }) => {
    await addSprites(page);
    const width = page.getByLabel('Width');
    await width.fill('10');
    await width.press('Enter');
    await expect(page.getByRole('alertdialog')).toContainText('Invalid size');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('switches the language and remembers it', async ({ page }) => {
    await page.getByLabel('language:').selectOption('de');
    await expect(page.getByRole('button', { name: 'Exportieren' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Exportieren' })).toBeVisible();
});

test('opens the sheet splitter and the about dialog', async ({ page }) => {
    await page.getByRole('button', { name: 'Split sheet' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'About' }).click();
    await expect(page.getByRole('dialog')).toContainText('Free texture packer');
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('repacks while the padding is typed', async ({ page }) => {
    await addSprites(page);
    const canvas = page.locator('.texture-view canvas');
    const before = await canvas.evaluate((element: HTMLCanvasElement) => element.width);

    const padding = page.getByLabel('Padding');
    await padding.fill('');
    await padding.pressSequentially('8');
    await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.width)).toBeGreaterThan(before);
    await expect(padding).toHaveValue('8');
});

test('pack options follow the format, ignore invalid numbers and survive a reload', async ({ page }) => {
    const rotation = page.getByLabel('Allow rotation:');
    await expect(rotation).toBeChecked();
    // UIKit cannot rotate sprites: the option turns off and cannot be changed.
    await page.getByRole('combobox', { name: 'Format:', exact: true }).selectOption('UIKit');
    await expect(rotation).not.toBeChecked();
    await expect(rotation).toBeDisabled();

    await page.getByLabel('Detect identical:').uncheck();
    const scale = page.getByRole('spinbutton', { name: 'Scale:' });
    await scale.fill('0.5');
    await scale.press('Enter');
    // An empty entry keeps the stored value.
    await scale.fill('');
    await scale.blur();
    await expect(scale).toHaveValue('0.5');

    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Format:', exact: true })).toHaveValue('UIKit');
    await expect(page.getByLabel('Detect identical:')).not.toBeChecked();
    await expect(page.getByRole('spinbutton', { name: 'Scale:' })).toHaveValue('0.5');
});

test('the sheet splitter shows the grid size only for the grid format', async ({ page }) => {
    await page.getByRole('button', { name: 'Split sheet' }).click();
    const dialog = page.getByRole('dialog');
    const format = dialog.getByLabel('Format:');
    const width = dialog.getByLabel('Width:');

    await format.selectOption('Grid');
    await expect(width).toBeVisible();
    await width.fill('16');
    await expect(width).toHaveValue('16');
    await dialog.getByLabel('Hold trim:').check();

    await format.selectOption('JSON (hash)');
    await expect(width).toHaveCount(0);
    await expect(dialog.getByLabel('Hold trim:')).toBeChecked();
});

test('the custom format has a labelled edit button that opens its template', async ({ page }) => {
    const edit = page.getByRole('button', { name: 'Edit custom format' });
    await expect(edit).toBeHidden();
    await page.getByRole('combobox', { name: 'Format:', exact: true }).selectOption('custom');
    await edit.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('skips a file that is not a valid image and loads the others', async ({ page }, testInfo) => {
    const errors = collectErrors(page);
    const broken = testInfo.outputPath('broken.png');
    await writeFile(broken, 'not a png');
    await page.getByLabel('Add images').setInputFiles([path.join(fixtures, 'block.png'), broken]);
    await expect(page.getByRole('treeitem')).toHaveCount(1);
    await expect(page.getByRole('treeitem')).toContainText('block.png');
    await expect(page.locator('.texture-view canvas')).toHaveCount(1);
    expect(errors).toEqual([]);
});
