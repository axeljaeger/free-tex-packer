import { describe, expect, it } from 'vitest';

import { renderExporter } from '../exporters';
import { readTemplate, SAMPLE_OPTIONS, sampleSheet, TEST_APP_INFO } from '../test-support/fixtures';
import splitters, {
    fixFileName,
    getDefaultSplitter,
    getSplitterByData,
    getSplitterByType,
    Grid,
    JsonArray,
    JsonHash,
    Spine,
    UIKit,
    XML,
} from '.';

const GRID_OPTIONS = { textureWidth: 0, textureHeight: 0, width: 0, height: 0, padding: 0 };

/** The sheet without the clone, whose name repeats a frame. */
const sheet = () => sampleSheet().filter((item) => !item.cloned);
const render = (template: string) => renderExporter(readTemplate(template), sheet(), SAMPLE_OPTIONS, TEST_APP_INFO);

describe('fixFileName', () => {
    it('adds .png unless the name has an image extension', () => {
        expect(fixFileName('a')).toBe('a.png');
        expect(fixFileName('a.JPG')).toBe('a.JPG');
        expect(fixFileName('a.jpeg')).toBe('a.jpeg');
        expect(fixFileName('a.gif')).toBe('a.gif.png');
    });
});

describe('Grid', () => {
    it('cuts equal cells and numbers them with leading zeros', () => {
        const frames = Grid.split('', { textureWidth: 100, textureHeight: 50, width: 20, height: 20, padding: 2 });
        expect(frames).toHaveLength(8);
        expect(frames[0]).toMatchObject({ name: '0.png', frame: { x: 2, y: 2, w: 20, h: 20 } });
        expect(frames[5]).toMatchObject({ name: '5.png', frame: { x: 26, y: 26 } });
        expect(Grid.check('')).toBe(true);
    });
});

describe.each([
    { splitter: JsonHash, template: 'JsonHash.mst' },
    { splitter: JsonArray, template: 'JsonArray.mst' },
    { splitter: XML, template: 'XML.mst' },
    { splitter: UIKit, template: 'UIKit.mst' },
])('$splitter.type', ({ splitter, template }) => {
    it('reads back what the exporter wrote', () => {
        const data = render(template);
        expect(splitter.check(data)).toBe(true);
        expect(getSplitterByData(data)).toBe(splitter);

        const frames = splitter.split(data, GRID_OPTIONS);
        expect(frames.map((frame) => frame.name)).toEqual(sheet().map((item) => item.file));
        frames.forEach((frame, i) => {
            const original = sheet()[i];
            expect(frame.frame).toEqual(original?.frame);
            expect(frame.sourceSize).toEqual(original?.sourceSize);
            if (splitter !== UIKit) expect(frame.rotated).toBe(original?.rotated);
            expect(frame.trimmed).toBe(original?.trimmed);
            if (original?.trimmed) expect(frame.spriteSourceSize).toEqual(original.spriteSourceSize);
        });
    });

    it('rejects other data', () => {
        expect(splitter.check('not a sprite sheet')).toBe(false);
        expect(splitter.split('not a sprite sheet', GRID_OPTIONS)).toEqual([]);
    });
});

describe('Spine', () => {
    it('reads back what the exporter wrote', () => {
        const data = render('Spine.mst');
        expect(Spine.check(data)).toBe(true);
        expect(getSplitterByData(data)).toBe(Spine);

        const frames = Spine.split(data, GRID_OPTIONS);
        expect(frames.map((frame) => frame.name)).toEqual(sheet().map((item) => item.file));
        expect(frames[1]).toMatchObject({
            frame: { x: 35, y: 1, w: 30, h: 36 },
            sourceSize: { w: 40, h: 40 },
            trimmed: true,
        });
        expect(frames[2]?.rotated).toBe(true);
    });

    it('reads atlases that start with a blank line, as Spine 3 writes them', () => {
        const data =
            '\nsheet.png\nsize: 64,64\nformat: RGBA8888\nfilter: Linear,Linear\nrepeat: none\nhead\n  rotate: false\n  xy: 2, 4\n  size: 10, 12\n  orig: 14, 16\n  offset: 1, 2\n  index: -1\n';
        expect(Spine.check(data)).toBe(true);
        expect(Spine.split(data, GRID_OPTIONS)).toEqual([
            {
                name: 'head.png',
                frame: { x: 2, y: 4, w: 10, h: 12 },
                spriteSourceSize: { x: 1, y: 2, w: 10, h: 12 },
                sourceSize: { w: 14, h: 16 },
                rotated: false,
                trimmed: true,
            },
        ]);
    });

    it('reads the Spine 4 bounds and offsets lines', () => {
        const data =
            'sheet.png\n\tsize: 64,64\n\tfilter: Linear,Linear\nhead\n\tbounds: 2,4,10,12\n\toffsets: 1,2,14,16\n\trotate: 90\n';
        expect(Spine.check(data)).toBe(true);
        expect(Spine.split(data, GRID_OPTIONS)[0]).toMatchObject({
            frame: { x: 2, y: 4, w: 10, h: 12 },
            sourceSize: { w: 14, h: 16 },
            rotated: true,
        });
    });

    it('rejects other data', () => {
        expect(Spine.check('{"frames": {}}')).toBe(false);
        expect(Spine.split('', GRID_OPTIONS)).toEqual([]);
    });
});

describe('XML', () => {
    it('decodes entities in names', () => {
        const data = '<TextureAtlas><sprite n="a&amp;b&#x21;&#33;" x="1" y="2" w="3" h="4"/></TextureAtlas>';
        expect(XML.split(data, GRID_OPTIONS)[0]).toMatchObject({ name: 'a&b!!.png', sourceSize: { w: 3, h: 4 } });
    });

    it('does not take Starling atlases', () => {
        expect(XML.check(render('Starling.mst'))).toBe(false);
    });
});

describe('JSON splitters', () => {
    it('fill in missing sizes from the frame', () => {
        const data = JSON.stringify({ frames: { a: { frame: { x: 1, y: 2, w: 3, h: 4 } } } });
        expect(JsonHash.split(data, GRID_OPTIONS)[0]).toEqual({
            name: 'a.png',
            frame: { x: 1, y: 2, w: 3, h: 4 },
            spriteSourceSize: { x: 0, y: 0, w: 3, h: 4 },
            sourceSize: { w: 3, h: 4 },
            rotated: false,
            trimmed: false,
        });
    });
});

describe('splitter registry', () => {
    it('finds splitters by type and defaults to the grid', () => {
        for (const splitter of splitters) expect(getSplitterByType(splitter.type)).toBe(splitter);
        expect(getSplitterByType('nope')).toBeNull();
        expect(getDefaultSplitter()).toBe(Grid);
        expect(getSplitterByData('plain text')).toBeNull();
    });
});
