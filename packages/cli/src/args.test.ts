import { describe, expect, it } from 'vitest';

import { parseArgs, usage } from './args';

describe('parseArgs', () => {
    it('reads the options of the original CLI in both spellings', () => {
        expect(parseArgs(['--project', 'a.ftpp', '--output=out'])).toMatchObject({
            project: 'a.ftpp',
            output: 'out',
            inputs: [],
        });
    });

    it('collects images and folders, also after --', () => {
        expect(parseArgs(['a.png', 'sprites', '--', '--odd-name.png']).inputs).toEqual([
            'a.png',
            'sprites',
            '--odd-name.png',
        ]);
        expect(parseArgs(['-']).inputs).toEqual(['-']);
    });

    it('reads pack options, switches and their negation', () => {
        const args = parseArgs([
            '--texture-name',
            'hero',
            '--allow-rotation',
            '--no-allow-trim',
            '--power-of-two=false',
            '--padding',
            '-1',
            '--textureQuality=50',
        ]);
        expect(args.overrides).toEqual({
            textureName: 'hero',
            allowRotation: true,
            allowTrim: false,
            powerOfTwo: 'false',
            padding: '-1',
            textureQuality: '50',
        });
    });

    it('reads short switches, also combined', () => {
        expect(parseArgs(['-hq'])).toMatchObject({ help: true, quiet: true, version: false });
        expect(parseArgs(['-v', '-x']).unknown).toEqual(['-x']);
    });

    it('keeps unknown options apart', () => {
        expect(parseArgs(['--verbose', '--no-padding', '--no-allow-trim=1']).unknown).toEqual([
            '--verbose',
            '--no-padding',
            '--no-allow-trim',
        ]);
    });

    it('needs values for options that take one', () => {
        expect(() => parseArgs(['--output'])).toThrow('--output needs a value');
        expect(() => parseArgs(['--project', '--output', 'x'])).toThrow('--project needs a value');
        expect(() => parseArgs(['--project='])).toThrow('--project needs a value');
        expect(() => parseArgs(['--width'])).toThrow('--width needs a value');
    });

    it('reads the custom template options', () => {
        expect(parseArgs(['--custom-template', 't.mst', '--custom-ext', 'txt'])).toMatchObject({
            customTemplate: 't.mst',
            customExt: 'txt',
        });
    });
});

describe('usage', () => {
    it('names every option', () => {
        const text = usage();
        for (const option of ['--project <file>', '--output <folder>', '--ktx2-mode <mode>', '--list', '--quiet']) {
            expect(text).toContain(option);
        }
    });
});
