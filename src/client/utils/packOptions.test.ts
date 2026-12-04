import { describe, expect, it } from 'vitest';
import { removeLegacyOptions } from './packOptions';

describe('removeLegacyOptions', () => {
    it('drops TinyPNG settings from old projects', () => {
        const old = { textureName: 'atlas', tinify: true, tinifyKey: 'secret', padding: 2 };
        expect(removeLegacyOptions(old)).toEqual({ textureName: 'atlas', padding: 2 });
    });

    it('does not mutate the input', () => {
        const old = { tinify: true };
        removeLegacyOptions(old);
        expect(old).toEqual({ tinify: true });
    });

    it('leaves current options untouched', () => {
        expect(removeLegacyOptions({ scale: 1 })).toEqual({ scale: 1 });
    });
});
