import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import en from '../locales/en.json';
import languages from '../locales/languages.json';
import I18, { formatString, resolveLocale } from './I18';

const locales = path.join(__dirname, '../locales');

function readLocale(lang: string): Record<string, unknown> {
    return JSON.parse(readFileSync(path.join(locales, `${lang}.json`), 'utf8')) as Record<string, unknown>;
}

/** The source of the app, without tests, where every key must appear. */
function appSource(dir: string): string {
    return readdirSync(dir, { withFileTypes: true, recursive: true })
        .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.'))
        .map((entry) => readFileSync(path.join(entry.parentPath, entry.name), 'utf8'))
        .join('\n');
}

afterEach(async () => {
    await I18.load('en');
});

describe('translations', () => {
    it('has a file for every language in languages.json, and no other', () => {
        const files = readdirSync(locales)
            .filter((name) => name !== 'languages.json')
            .map((name) => name.replace('.json', ''));
        expect(files.sort()).toEqual(languages.map((item) => item.lang).sort());
    });

    it.each(languages.map((item) => item.lang))('%s has only English keys, and only texts', (lang) => {
        const strings = readLocale(lang);
        expect(Object.keys(strings).filter((key) => !(key in en))).toEqual([]);
        expect(Object.values(strings).filter((value) => typeof value !== 'string' || value === '')).toEqual([]);
    });

    it.each(languages.map((item) => item.lang))('%s keeps the placeholders of the English text', (lang) => {
        const placeholders = (text: string) => (text.match(/%(\d+\$)?[sd]/g) ?? []).length;
        const strings = readLocale(lang) as Record<string, string>;
        const wrong = Object.entries(strings).filter(
            ([key, text]) => placeholders(text) !== placeholders(en[key as keyof typeof en]),
        );
        expect(wrong).toEqual([]);
    });

    it('uses every English key in the app', () => {
        const source = appSource(path.join(__dirname, '..'));
        const used = (key: string) => source.includes(`'${key}'`) || source.includes(`"${key}"`);
        // `<LABEL>_TITLE` is the tooltip of a property row labelled LABEL.
        const unused = Object.keys(en).filter(
            (key) => !used(key) && !(key.endsWith('_TITLE') && used(key.slice(0, -6))),
        );
        expect(unused).toEqual([]);
    });
});

describe('resolveLocale', () => {
    it('prefers the stored locale, then the browser language, then English', () => {
        expect(resolveLocale('de', 'ru-RU')).toBe('de');
        expect(resolveLocale(null, 'ru-RU')).toBe('ru');
        expect(resolveLocale('xx', 'zh-CN')).toBe('zh-cn');
        expect(resolveLocale(null, 'fr-FR')).toBe('en');
    });
});

describe('I18', () => {
    it('loads a translation and fills missing keys with English', async () => {
        await I18.load('de');
        expect(I18.currentLocale).toBe('de');
        expect(I18.f('EXPORT')).toBe(readLocale('de')['EXPORT']);

        I18.setStrings({ EXPORT: 'Exportieren' });
        expect(I18.f('CANCEL')).toBe(en.CANCEL);
    });

    it('falls back to English for an unknown locale', async () => {
        await I18.load('xx');
        expect(I18.currentLocale).toBe('en');
        expect(I18.f('EXPORT')).toBe(en.EXPORT);
    });

    it('knows which keys exist', () => {
        expect(I18.has('WIDTH_TITLE')).toBe(true);
        expect(I18.has('HOLD_TRIM_TITLE')).toBe(false);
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
