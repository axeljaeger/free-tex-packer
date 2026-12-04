/**
 * Translations from the CSV files in static/localization: one `KEY;text`
 * pair per line. Texts may contain `%s` and `%d` placeholders, also
 * positional as `%1$s`.
 */

type Strings = Readonly<Record<string, string>>;

let currentLocale = 'en';
let strings: Strings = {};
const supportedLanguages: string[] = ['en'];
let path = 'static/localization';

/** Parses `KEY;text` lines; blank lines and lines without a key are skipped. */
export function parseStrings(data: string): Record<string, string> {
    const result: Record<string, string> = {};
    for (const line of data.split('\n')) {
        const separator = line.indexOf(';');
        const key = (separator < 0 ? line : line.slice(0, separator)).trim();
        if (!key) continue;
        // Values cannot contain `;`: the old parser cut them there, and the CSV files rely on that.
        const value = separator < 0 ? '' : (line.slice(separator + 1).split(';')[0] ?? '');
        result[key] = value.trim();
    }
    return result;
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

    get strings(): Strings {
        return strings;
    },

    get supportedLanguages(): readonly string[] {
        return supportedLanguages;
    },

    configure(options: { path: string; languages: readonly string[] }): void {
        path = options.path;
        supportedLanguages.splice(0, supportedLanguages.length, ...options.languages);
    },

    /** Picks `locale`, or the browser language, or the first supported language. */
    init(locale: string | null = null): void {
        let candidate = locale || navigator.language.slice(0, 2);
        if (!supportedLanguages.includes(candidate)) candidate = supportedLanguages[0] ?? 'en';
        currentLocale = candidate;
    },

    /** Loads the strings of the current locale. */
    async load(): Promise<void> {
        const response = await fetch(`${path}/${currentLocale}.csv?v=${Date.now()}`);
        if (!response.ok) throw new Error(`${response.url} HTTP Error ${response.status}: ${response.statusText}`);
        strings = parseStrings(await response.text());
    },

    /** Only for tests. */
    setStrings(data: Strings): void {
        strings = data;
    },

    /** The text for `key` with its placeholders filled, or `{KEY}` when it is missing. */
    f(key: string, ...values: unknown[]): string {
        const value = strings[key];
        if (value === undefined) return `{${key}}`;
        return values.length ? formatString(value, values) : value;
    },
};

export default I18;
