const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function char(n: number, shift: number): string {
    return ALPHABET.charAt((n >> shift) & 63);
}

/** Standard base64 with padding, without `btoa`, so it works without a DOM. */
export function bytesToBase64(bytes: Uint8Array): string {
    const parts: string[] = [];
    let chunk = '';
    let i = 0;
    for (; i + 2 < bytes.length; i += 3) {
        const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
        chunk += char(n, 18) + char(n, 12) + char(n, 6) + char(n, 0);
        if (chunk.length >= 8192) {
            parts.push(chunk);
            chunk = '';
        }
    }
    const rest = bytes.length - i;
    if (rest === 1) {
        const n = (bytes[i] ?? 0) << 16;
        chunk += `${char(n, 18)}${char(n, 12)}==`;
    } else if (rest === 2) {
        const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8);
        chunk += `${char(n, 18)}${char(n, 12)}${char(n, 6)}=`;
    }
    parts.push(chunk);
    return parts.join('');
}
