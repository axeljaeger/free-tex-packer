/** Splits a name into runs of digits and runs of other characters. */
function tokens(name: string): string[] {
    return name.match(/\d+|\D+/g) ?? [];
}

function isDigits(token: string): boolean {
    const code = token.charCodeAt(0);
    return code >= 48 && code <= 57;
}

/**
 * Sorts file paths in natural order: runs of digits compare by their value,
 * so `walk_2.png` comes before `walk_10.png` and `run/2.png` before
 * `run/10.png`. Everything else compares character by character, the same
 * on every system (no locale), so `a.png` comes before `a/2.png`.
 */
export function smartSortImages(f1: string, f2: string): number {
    const t1 = tokens(f1);
    const t2 = tokens(f2);

    for (let i = 0; i < Math.min(t1.length, t2.length); i++) {
        const a = t1[i] ?? '';
        const b = t2[i] ?? '';
        if (isDigits(a) && isDigits(b)) {
            const diff = Number(a) - Number(b);
            if (diff !== 0) return diff < 0 ? -1 : 1;
        } else if (a !== b) {
            return a < b ? -1 : 1;
        }
    }
    return Math.sign(t1.length - t2.length);
}
