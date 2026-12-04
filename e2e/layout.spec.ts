import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'Split sheet' })).toBeVisible();
});

test('the page is a fixed app shell that never scrolls or rubber-bands', async ({ page }) => {
    const root = await page.evaluate(() => {
        const html = getComputedStyle(document.documentElement);
        const element = document.scrollingElement ?? document.documentElement;
        return {
            overflow: html.overflowY,
            overscroll: html.overscrollBehaviorY,
            scrollable: element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth,
        };
    });
    expect(root).toEqual({ overflow: 'hidden', overscroll: 'none', scrollable: false });

    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, 500);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('panels still scroll on a short window, the page stays put', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 450 });
    const props = page.locator('.props-list');
    expect(await props.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);

    await props.hover();
    await page.mouse.wheel(0, 300);
    await expect.poll(() => props.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('below the minimum size the app container scrolls instead of cutting content off', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 400 });
    const container = page.locator('.main-container');
    const size = await container.evaluate((el) => ({
        x: el.scrollWidth > el.clientWidth,
        y: el.scrollHeight > el.clientHeight,
    }));
    expect(size).toEqual({ x: true, y: true });

    await container.evaluate((el) => el.scrollTo(el.scrollWidth, el.scrollHeight));
    await expect(page.locator('.props-list')).toBeInViewport({ ratio: 0.1 });
});
