import { fixFileName, type SplitFrame, type Splitter } from './Splitter';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(value: string): string {
    return value.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, entity: string) => {
        if (entity[0] === '#') {
            const code =
                entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
            return Number.isFinite(code) ? String.fromCodePoint(code) : match;
        }
        return ENTITIES[entity] ?? match;
    });
}

function parseAttributes(source: string): Record<string, string> {
    const attributes: Record<string, string> = {};
    for (const match of source.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        const [, name, doubleQuoted, singleQuoted] = match;
        if (name) attributes[name] = decodeEntities(doubleQuoted ?? singleQuoted ?? '');
    }
    return attributes;
}

/** The document without its XML declaration, doctype and comments. */
function stripProlog(data: string): string {
    return data
        .replace(/<\?[\s\S]*?\?>/g, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<!DOCTYPE[^>]*>/gi, '')
        .trim();
}

function spriteTags(data: string): string[] {
    return [...data.matchAll(/<sprite\b([^>]*?)\/?>/g)].map((match) => match[1] ?? '');
}

/**
 * The plain XML format this app writes: a `TextureAtlas` root with one `sprite`
 * element per frame. Parsed without a DOM, so it also works in a worker or in Node.
 */
const XML: Splitter = {
    type: 'XML',
    inverseRotation: false,

    check(data) {
        return /^<TextureAtlas[\s>/]/.test(stripProlog(data)) && spriteTags(data).length > 0;
    },

    split(data) {
        const res: SplitFrame[] = [];
        for (const tag of spriteTags(stripProlog(data))) {
            const a = parseAttributes(tag);
            const n = (key: string, fallback = 0) => {
                const value = Number(a[key]);
                return a[key] !== undefined && Number.isFinite(value) ? value : fallback;
            };
            const w = n('w');
            const h = n('h');
            // Untrimmed sprites are written without the o* attributes.
            const sourceSize = { w: n('oW', w), h: n('oH', h) };

            res.push({
                name: fixFileName(a['n'] ?? ''),
                frame: { x: n('x'), y: n('y'), w, h },
                spriteSourceSize: { x: n('oX'), y: n('oY'), w, h },
                sourceSize,
                rotated: a['r'] === 'y',
                trimmed: w < sourceSize.w || h < sourceSize.h,
            });
        }
        return res;
    },
};

export default XML;
