/**
 * Translations from src/client/locales: one JSON object of `KEY: text` per
 * language. English is bundled and fills keys a translation lacks; the other
 * languages load as separate chunks. Texts may contain `%s` and `%d`
 * placeholders, also positional as `%1$s`.
 */
import en from '../locales/en.json';
import languages from '../locales/languages.json';

/** A key of the English strings; every text the UI shows has one. */
export type MessageKey = keyof typeof en;

type Strings = Readonly<Record<MessageKey, string>>;
type Translation = Readonly<Partial<Record<MessageKey, string>>>;

const translations = import.meta.glob<Translation>(['../locales/*.json', '!../locales/{en,languages}.json'], {
    import: 'default',
});

export const supportedLanguages: readonly string[] = languages.map((item) => item.lang);

let currentLocale = 'en';
let strings: Strings = en;

/** `locale` if it is supported, otherwise the browser language, otherwise English. */
export function resolveLocale(locale: string | null, browserLanguage: string): string {
    for (const candidate of [locale, browserLanguage.toLowerCase(), browserLanguage.slice(0, 2).toLowerCase()]) {
        if (candidate && supportedLanguages.includes(candidate)) return candidate;
    }
    return 'en';
}

/** Fills `%s`, `%d`, `%1$s` and `%%` in `format`. */
export function formatString(format: string, values: readonly unknown[]): string {
    let next = 0;
    return format.replace(
        /%%|%(?:(\d+)\$)?([sd])/g,
        (match, position: string | undefined, type: string | undefined) => {
            if (match === '%%') return '%';
            const value = position ? values[Number(position) - 1] : values[next++];
            if (type === 'd') {
                const number = Number(value) || 0;
                return String(Math.trunc(number));
            }
            return String(value);
        },
    );
}

const I18 = {
    get currentLocale(): string {
        return currentLocale;
    },

    /** Loads the strings of `locale`, or of the best supported language when it is null or unknown. */
    async load(locale: string | null): Promise<void> {
        const next = resolveLocale(locale, typeof navigator === 'undefined' ? '' : navigator.language);
        const load = translations[`../locales/${next}.json`];
        strings = load ? { ...en, ...(await load()) } : en;
        currentLocale = load ? next : 'en';
    },

    /** Only for tests. */
    setStrings(data: Translation): void {
        strings = { ...en, ...data };
    },

    has(key: string): key is MessageKey {
        return Object.hasOwn(en, key);
    },

    /** The text for `key` with its placeholders filled. */
    f(key: MessageKey, ...values: unknown[]): string {
        const value = strings[key];
        return values.length ? formatString(value, values) : value;
    },
};

export default I18;
