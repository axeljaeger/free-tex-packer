import { applyPackOptionsDefaults } from '@free-tex-packer/core';
import { describe, expect, it } from 'vitest';

import { applyOverrides, findPackFlag, kebabCase, matchChoice, PACK_FLAGS, UsageError } from './options';

const base = applyPackOptionsDefaults({});

describe('pack flags', () => {
    it('cover every pack option except the save path and ZIP name', () => {
        const keys = PACK_FLAGS.map((flag) => flag.key).sort();
        const expected = Object.keys(base)
            .filter((key) => key !== 'savePath' && key !== 'fileName')
            .sort();
        expect(keys).toEqual(expected);
    });

    it('are named in kebab case or by their key', () => {
        expect(kebabCase('ktx2Mode')).toBe('ktx2-mode');
        expect(kebabCase('base64Export')).toBe('base64-export');
        expect(findPackFlag('png-optimize-level')?.key).toBe('pngOptimizeLevel');
        expect(findPackFlag('pngOptimizeLevel')?.key).toBe('pngOptimizeLevel');
        expect(findPackFlag('nope')).toBeUndefined();
    });
});

describe('matchChoice', () => {
    const exporterTypes = ['JSON (hash)', 'pixi.js', 'Phaser 3', 'css (modern)', 'css (old)', 'UnrealEngine'];

    it('ignores case, spaces and punctuation', () => {
        expect(matchChoice('JSON (hash)', exporterTypes)).toBe('JSON (hash)');
        expect(matchChoice('jsonhash', exporterTypes)).toBe('JSON (hash)');
        expect(matchChoice('phaser-3', exporterTypes)).toBe('Phaser 3');
        expect(matchChoice('PIXIJS', exporterTypes)).toBe('pixi.js');
    });

    it('knows the exporter names of the original core', () => {
        expect(matchChoice('Pixi', exporterTypes, 'exporter')).toBe('pixi.js');
        expect(matchChoice('OldCss', exporterTypes, 'exporter')).toBe('css (old)');
        expect(matchChoice('Unreal', exporterTypes, 'exporter')).toBe('UnrealEngine');
        expect(matchChoice('Unreal', exporterTypes)).toBeUndefined();
    });
});

describe('applyOverrides', () => {
    it('keeps the base options without overrides', () => {
        expect(applyOverrides(base, {})).toEqual(base);
    });

    it('reads on and off in several spellings', () => {
        expect(applyOverrides(base, { allowTrim: 'no', powerOfTwo: 'YES', fixedSize: true }).allowTrim).toBe(false);
        expect(applyOverrides(base, { powerOfTwo: 'on' }).powerOfTwo).toBe(true);
        expect(() => applyOverrides(base, { allowTrim: 'maybe' })).toThrow('--allow-trim is on or off, not "maybe"');
    });

    it('checks numbers and their ranges', () => {
        expect(applyOverrides(base, { padding: '3', scale: '0.5' })).toMatchObject({ padding: 3, scale: 0.5 });
        expect(() => applyOverrides(base, { padding: '' })).toThrow(UsageError);
        expect(() => applyOverrides(base, { width: '-1' })).toThrow('--width must be at least 0, not -1');
        expect(() => applyOverrides(base, { pngOptimizeLevel: '7' })).toThrow('between 0 and 6');
        expect(() => applyOverrides(base, { padding: true })).toThrow('needs a number');
        expect(() => applyOverrides(base, { exporter: true })).toThrow('--exporter needs a value');
    });

    it('checks the method against the chosen packer', () => {
        const options = applyOverrides(base, { packer: 'maxrectspacker', packerMethod: 'smart' });
        expect(options).toMatchObject({ packer: 'MaxRectsPacker', packerMethod: 'Smart' });
        expect(() => applyOverrides(base, { packerMethod: 'Smart' })).toThrow(
            /Unknown --packer-method "Smart". Choose one of: BestShortSideFit/,
        );
    });

    it('drops a method the new packer does not have', () => {
        const project = applyPackOptionsDefaults({ packer: 'MaxRectsBin', packerMethod: 'BestAreaFit' });
        expect(applyOverrides(project, { packer: 'MaxRectsPacker' }).packerMethod).toBe('Smart');
        expect(applyOverrides(project, { padding: '1' }).packerMethod).toBe('BestAreaFit');
    });
});
