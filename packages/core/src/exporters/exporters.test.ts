import { describe, expect, it } from 'vitest';

import { readTemplate, SAMPLE_OPTIONS, sampleSheet, TEST_APP_INFO } from '../test-support/fixtures';
import exporters, { formatters, getExporterByType, prepareData, renderExporter, validateTemplate } from '.';

const builtIn = exporters.filter((exporter) => exporter.template !== '');

function snapshotName(type: string, fileExt: string): string {
    const slug = type
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    return `__snapshots__/${slug}.${fileExt}`;
}

describe('exporter templates', () => {
    it.each(builtIn.map((exporter) => [exporter.type, exporter] as const))(
        '%s matches its snapshot',
        async (_, exporter) => {
            const output = renderExporter(
                readTemplate(exporter.template),
                sampleSheet(),
                SAMPLE_OPTIONS,
                TEST_APP_INFO,
            );
            await expect(output).toMatchFileSnapshot(snapshotName(exporter.type, exporter.fileExt));
        },
    );

    it('JSON (hash) with base64, scale, crop and short names matches its snapshot', async () => {
        const output = renderExporter(
            readTemplate('JsonHash.mst'),
            sampleSheet(),
            {
                ...SAMPLE_OPTIONS,
                base64Export: true,
                scale: 0.5,
                trimMode: 'crop',
                removeFileExtension: true,
                prependFolderName: false,
            },
            TEST_APP_INFO,
        );
        await expect(output).toMatchFileSnapshot('__snapshots__/json-hash-variant.json');
    });

    it('writes valid JSON for every JSON exporter', () => {
        for (const exporter of builtIn.filter((item) => item.fileExt === 'json')) {
            const output = renderExporter(
                readTemplate(exporter.template),
                sampleSheet(),
                SAMPLE_OPTIONS,
                TEST_APP_INFO,
            );
            expect(() => JSON.parse(output), exporter.type).not.toThrow();
        }
    });

    it('finds exporters by type', () => {
        expect(getExporterByType('Spine')?.template).toBe('Spine.mst');
        expect(getExporterByType('nope')).toBeNull();
    });

    it('validates templates', () => {
        expect(() => validateTemplate('{{#rects}}{{name}}{{/rects}}')).not.toThrow();
        expect(() => validateTemplate('{{#rects}}{{name}}')).toThrow();
    });
});

describe('prepareData', () => {
    it('fills config defaults', () => {
        const { config } = prepareData([], { textureFormat: 'jpg', imageWidth: 1, imageHeight: 1 });
        expect(config).toMatchObject({
            imageName: 'texture',
            imageFile: 'texture.jpg',
            format: 'RGBA8888',
            scale: 1,
            base64Prefix: 'data:image/jpeg;base64,',
        });
    });

    it('marks the first and last rect', () => {
        const { rects } = prepareData(sampleSheet(), SAMPLE_OPTIONS);
        expect(rects.map((rect) => [rect.first ?? false, rect.last ?? false])).toEqual([
            [true, false],
            [false, false],
            [false, false],
            [false, false],
            [false, true],
        ]);
    });

    it('names sprites after the original file of a clone', () => {
        const { rects } = prepareData(sampleSheet(), { ...SAMPLE_OPTIONS, removeFileExtension: true });
        expect(rects.map((rect) => rect.name)).toEqual([
            'hero/idle',
            'hero/run_01',
            'coin',
            'ui/button#1;a:b',
            'coin_copy',
        ]);
    });

    it('scales every coordinate', () => {
        const { rects } = prepareData(sampleSheet(), { ...SAMPLE_OPTIONS, scale: 0.5 });
        expect(rects[1]).toMatchObject({
            frame: { x: 17.5, y: 0.5, w: 15, h: 18, hw: 7.5, hh: 9 },
            spriteSourceSize: { x: 2, y: 1, w: 15, h: 18 },
            sourceSize: { w: 20, h: 20 },
        });
    });

    it('drops the trim offsets in crop mode', () => {
        const { rects } = prepareData(sampleSheet(), { ...SAMPLE_OPTIONS, trimMode: 'crop' });
        expect(rects[1]).toMatchObject({
            trimmed: false,
            spriteSourceSize: { x: 0, y: 0, w: 30, h: 36 },
            sourceSize: { w: 30, h: 36 },
        });
    });

    it('trims whitespace around names when asked', () => {
        const [sprite] = sampleSheet();
        if (!sprite) throw new Error('fixture is empty');
        sprite.file = '  padded.png ';
        const { rects } = prepareData([sprite], { ...SAMPLE_OPTIONS, trimSpriteNames: true });
        expect(rects[0]?.name).toBe('padded.png');
    });
});

describe('formatters', () => {
    it('compute offsets and escape names', () => {
        expect(formatters.add(1, 2)).toBe(3);
        expect(formatters.subtract(5, 2)).toBe(3);
        expect(formatters.multiply(2, 3)).toBe(6);
        expect(formatters.divide(6, 3)).toBe(2);
        expect(formatters.offsetLeft(10, 20, 100)).toBe(-30);
        expect(formatters.offsetRight(10, 20, 100)).toBe(30);
        expect(formatters.mirror(10, 20, 100)).toBe(70);
        expect(formatters.escapeName('a/b\\c%d#e:f;g')).toBe('a-b-c%25d%23e%3Af%3Bg');
    });
});

describe('fallback image', () => {
    const fallback = { imageFile: 'atlas.png', format: 'RGBA8888', textureFormat: 'png', mime: 'image/png' };
    const ktx2 = {
        ...SAMPLE_OPTIONS,
        imageFile: 'atlas.ktx2',
        format: 'UASTC',
        textureFormat: 'ktx2',
        mime: 'image/ktx2',
        fallback,
    };

    it('lists every image in config.images, main image first', () => {
        expect(prepareData([], ktx2).config.images).toEqual([
            { imageFile: 'atlas.ktx2', format: 'UASTC', textureFormat: 'ktx2', mime: 'image/ktx2' },
            fallback,
        ]);
        expect(prepareData([], SAMPLE_OPTIONS).config.images).toHaveLength(1);
    });

    it.each(['JsonHash.mst', 'JsonArray.mst', 'Unreal.mst'])('%s names the fallback in meta', (template) => {
        const output = renderExporter(readTemplate(template), sampleSheet(), ktx2, TEST_APP_INFO);
        const meta = (JSON.parse(output) as { meta: Record<string, unknown> }).meta;
        expect(meta['image']).toBe('atlas.ktx2');
        expect(meta['format']).toBe('UASTC');
        expect(meta['fallback']).toEqual({ image: 'atlas.png', format: 'RGBA8888' });
    });
});
