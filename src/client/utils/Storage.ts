const PREFIX = 't-packer-';

/** Settings in localStorage, under keys prefixed with `t-packer-`. */
const Storage = {
    save(key: string, value: unknown): void {
        try {
            localStorage.setItem(PREFIX + key, typeof value === 'string' ? value : JSON.stringify(value));
        } catch {
            // Storage can be full or blocked (private mode); settings are then not kept.
        }
    },

    /** The stored JSON value, or null when there is none or it does not parse. */
    load(key: string): unknown {
        const value = Storage.loadString(key);
        if (value === null) return null;
        try {
            return JSON.parse(value) as unknown;
        } catch {
            return null;
        }
    },

    loadString(key: string): string | null {
        try {
            return localStorage.getItem(PREFIX + key);
        } catch {
            return null;
        }
    },
};

export default Storage;
