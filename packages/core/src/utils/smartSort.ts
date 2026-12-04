/**
 * Sorts file paths alphabetically, but numerically when two files in the same
 * folder have numeric names, so `run/2.png` comes before `run/10.png`.
 */
export function smartSortImages(f1: string, f2: string): number {
    const t1 = f1.split('/');
    const t2 = f2.split('/');

    const n1 = t1.pop() ?? '';
    const n2 = t2.pop() ?? '';

    if (t1.join('/') === t2.join('/')) {
        const num1 = parseInt(stripExtension(n1), 10);
        const num2 = parseInt(stripExtension(n2), 10);

        if (!Number.isNaN(num1) && !Number.isNaN(num2)) {
            if (num1 === num2) return 0;
            return num1 > num2 ? 1 : -1;
        }
    }

    if (f1 === f2) return 0;
    return f1 > f2 ? 1 : -1;
}

function stripExtension(name: string): string {
    const parts = name.split('.');
    if (parts.length > 1) parts.pop();
    return parts.join('.');
}
