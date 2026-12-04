import { fixFileName, type SplitFrame, type Splitter } from './Splitter';

interface Region {
    name: string;
    rotated: boolean;
    x: number;
    y: number;
    w?: number;
    h?: number;
    origW?: number;
    origH?: number;
    offsetX?: number;
    offsetY?: number;
}

function splitLines(data: string): string[] {
    return data.split('\n').map((line) => line.replace(/\r$/, ''));
}

function ints(value: string): number[] {
    return value.split(',').map((part) => parseInt(part.trim(), 10));
}

const PAGE_ATTRIBUTES = /^(size|format|filter|repeat|pma|scale)\s*:/;

/** Page attributes are unindented in Spine 3 and indented in Spine 4. */
function isPageAttribute(line: string): boolean {
    return /^\s/.test(line) || PAGE_ATTRIBUTES.test(line);
}

function toFrame(region: Region): SplitFrame {
    const w = region.w ?? 0;
    const h = region.h ?? 0;
    const sourceSize = { w: region.origW ?? w, h: region.origH ?? h };
    return {
        name: fixFileName(region.name),
        frame: { x: region.x, y: region.y, w, h },
        spriteSourceSize: { x: region.offsetX ?? 0, y: region.offsetY ?? 0, w, h },
        sourceSize,
        rotated: region.rotated,
        trimmed: w !== sourceSize.w || h !== sourceSize.h,
    };
}

function applyAttribute(region: Region, key: string, value: string): void {
    const [a = 0, b = 0, c, d] = ints(value);
    switch (key) {
        case 'rotate':
            region.rotated = value === 'true' || value === '90';
            break;
        case 'xy':
            region.x = a;
            region.y = b;
            break;
        case 'size':
            region.w = a;
            region.h = b;
            break;
        case 'orig':
            region.origW = a;
            region.origH = b;
            break;
        case 'offset':
            region.offsetX = a;
            region.offsetY = b;
            break;
        // Spine 4 writes position and size, and offset and original size, on one line each.
        case 'bounds':
            region.x = a;
            region.y = b;
            region.w = c ?? 0;
            region.h = d ?? 0;
            break;
        case 'offsets':
            region.offsetX = a;
            region.offsetY = b;
            if (c !== undefined) region.origW = c;
            if (d !== undefined) region.origH = d;
            break;
    }
}

/**
 * Spine texture atlas (`.atlas`): a page name, page attributes, then one block per
 * region with indented `key: value` lines. Reads the first page only.
 */
const Spine: Splitter = {
    type: 'Spine',
    inverseRotation: true,

    check(data) {
        const lines = splitLines(data).filter((line) => line.trim() !== '');
        const [page, size] = lines;
        return page !== undefined && !PAGE_ATTRIBUTES.test(page) && (size?.trim().startsWith('size:') ?? false);
    },

    split(data) {
        const res: SplitFrame[] = [];
        const lines = splitLines(data);

        let i = lines.findIndex((line) => line.trim() !== '');
        if (i < 0) return res;
        i++;

        // Skip the page attributes up to the first region name.
        while (i < lines.length && isPageAttribute(lines[i] ?? '')) i++;

        let current: Region | null = null;
        for (; i < lines.length; i++) {
            const raw = lines[i] ?? '';
            const line = raw.trim();
            if (!line) {
                // A blank line ends the page.
                if (current) break;
                continue;
            }

            // Region attributes are indented; a line at the margin names a region, even with a colon in it.
            const colon = line.indexOf(':');
            if (!/^\s/.test(raw) || colon < 0) {
                if (current) res.push(toFrame(current));
                current = { name: line, rotated: false, x: 0, y: 0 };
            } else if (current) {
                applyAttribute(current, line.slice(0, colon).trim(), line.slice(colon + 1).trim());
            }
        }

        if (current) res.push(toFrame(current));
        return res;
    },
};

export default Spine;
