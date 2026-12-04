/**
 * Pack options that older versions wrote into projects and localStorage
 * but that the app no longer supports. They are dropped on load, so old
 * projects keep loading and the values are not written back.
 */
export const LEGACY_OPTION_KEYS = ['tinify', 'tinifyKey'] as const;

export function removeLegacyOptions<T extends object>(data: T): Omit<T, (typeof LEGACY_OPTION_KEYS)[number]> {
    const result = { ...data } as Record<string, unknown>;
    for (const key of LEGACY_OPTION_KEYS) {
        delete result[key];
    }
    return result as Omit<T, (typeof LEGACY_OPTION_KEYS)[number]>;
}
