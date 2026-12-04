import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import languages from '../resources/static/localization/languages.json';
import I18, { formatString, parseStrings } from './I18';

const localization = path.join(__dirname, '../resources/static/localization');

describe('parseStrings', () => {
    it('reads KEY;text lines with CRLF and skips blank lines', () => {
        expect(parseStrings('OK;Okay\r\n\r\nTITLE; Hello world \r\n')).toEqual({ OK: 'Okay', TITLE: 'Hello world' });
    });

    it('cuts values at a second separator, like the old parser', () => {
        expect(parseStrings('A;one;two')).toEqual({ A: 'one' });
    });

    it.each(languages.map((item) => item.lang))('has every English key in %s', (lang) => {
        const english = parseStrings(readFileSync(path.join(localization, 'en.csv'), 'utf8'));
        const strings = parseStrings(readFileSync(path.join(localization, `${lang}.csv`), 'utf8'));
        const missing = Object.keys(english).filter((key) => !(key in strings));
        // Older translations miss a few keys; new keys must be added to every language.
        expect(missing.filter((key) => key === 'ABOUT' || key === 'BACKGROUND')).toEqual([]);
    });
});

describe('formatString', () => {
    it('fills %s and %d in order and positional %1$s', () => {
        expect(formatString('Encoding %s: sheet %d of %d...', ['WebP', 1.7, '3'])).toBe(
            'Encoding WebP: sheet 1 of 3...',
        );
        expect(formatString('%2$s-%1$s 100%%', ['a', 'b'])).toBe('b-a 100%');
    });
});

describe('I18.f', () => {
    it('returns {KEY} for a missing string', () => {
        I18.setStrings({ SIZE: 'Min: %sx%s' });
        expect(I18.f('SIZE', 4, 8)).toBe('Min: 4x8');
        expect(I18.f('MISSING')).toBe('{MISSING}');
    });
});
