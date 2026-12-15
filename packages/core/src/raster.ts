import type { RenderContext } from './sheet';
import type { PixelBuffer } from './types';
import type { RgbaImage } from './textures/pixels';

/** A transparent RGBA image of the given size. */
export function createPixels(width: number, height: number): RgbaImage {
    return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/** A 2D affine transform as a canvas keeps it: x' = a*x + c*y + e, y' = b*x + d*y + f. */
interface Transform {
    a: number;
    b: number;
    c: number;
    d: number;
    e: number;
    f: number;
}

const IDENTITY: Readonly<Transform> = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** cos(π/2) is 6e-17, not 0; snapping keeps quarter turns exact, so no pixel is sampled twice or skipped. */
function snap(value: number): number {
    const rounded = Math.round(value);
    return Math.abs(value - rounded) < 1e-9 ? rounded : value;
}

/**
 * A render context that draws into an RGBA buffer, for places without a canvas
 * such as Node. It does what `renderSheet` needs: translations, rotations and
 * `drawImage` with nearest-neighbor sampling (sprites are drawn 1:1, and the
 * extrude borders stretch a single pixel row), composited source-over.
 */
export class PixelCanvas implements RenderContext<PixelBuffer> {
    readonly pixels: RgbaImage;
    private transform: Transform = { ...IDENTITY };
    private readonly stack: Transform[] = [];

    constructor(width: number, height: number) {
        this.pixels = createPixels(width, height);
    }

    get width(): number {
        return this.pixels.width;
    }

    get height(): number {
        return this.pixels.height;
    }

    save(): void {
        this.stack.push({ ...this.transform });
    }

    restore(): void {
        this.transform = this.stack.pop() ?? { ...IDENTITY };
    }

    translate(x: number, y: number): void {
        const t = this.transform;
        t.e += t.a * x + t.c * y;
        t.f += t.b * x + t.d * y;
    }

    rotate(angle: number): void {
        const cos = snap(Math.cos(angle));
        const sin = snap(Math.sin(angle));
        const { a, b, c, d } = this.transform;
        this.transform.a = a * cos + c * sin;
        this.transform.b = b * cos + d * sin;
        this.transform.c = c * cos - a * sin;
        this.transform.d = d * cos - b * sin;
    }

    /** Clears a device-space rectangle; like the renderer, it ignores the transform. */
    clearRect(x: number, y: number, w: number, h: number): void {
        const x0 = Math.max(0, Math.floor(x));
        const y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(this.width, Math.ceil(x + w));
        const y1 = Math.min(this.height, Math.ceil(y + h));
        for (let row = y0; row < y1; row++) {
            this.pixels.data.fill(0, (row * this.width + x0) * 4, (row * this.width + x1) * 4);
        }
    }

    drawImage(
        image: PixelBuffer,
        sx: number,
        sy: number,
        sw: number,
        sh: number,
        dx: number,
        dy: number,
        dw: number,
        dh: number,
    ): void {
        if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return;

        const { a, b, c, d, e, f } = this.transform;
        const det = a * d - b * c;
        if (det === 0) return;

        // The destination rectangle in device space, clipped to the canvas.
        const xs = [dx, dx + dw, dx, dx + dw];
        const ys = [dy, dy, dy + dh, dy + dh];
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let i = 0; i < 4; i++) {
            const ux = xs[i] ?? 0;
            const uy = ys[i] ?? 0;
            const px = a * ux + c * uy + e;
            const py = b * ux + d * uy + f;
            minX = Math.min(minX, px);
            minY = Math.min(minY, py);
            maxX = Math.max(maxX, px);
            maxY = Math.max(maxY, py);
        }
        const x0 = Math.max(0, Math.floor(minX));
        const y0 = Math.max(0, Math.floor(minY));
        const x1 = Math.min(this.width, Math.ceil(maxX));
        const y1 = Math.min(this.height, Math.ceil(maxY));

        const src = image.data;
        const dst = this.pixels.data;
        const scaleX = sw / dw;
        const scaleY = sh / dh;
        const srcRight = Math.min(image.width, Math.ceil(sx + sw)) - 1;
        const srcBottom = Math.min(image.height, Math.ceil(sy + sh)) - 1;

        for (let py = y0; py < y1; py++) {
            for (let px = x0; px < x1; px++) {
                // Back from the pixel center to user space, then to the source image.
                const cx = px + 0.5 - e;
                const cy = py + 0.5 - f;
                const ux = (d * cx - c * cy) / det;
                const uy = (a * cy - b * cx) / det;
                if (ux < dx || ux >= dx + dw || uy < dy || uy >= dy + dh) continue;

                const srcX = Math.min(srcRight, Math.max(0, Math.floor(sx + (ux - dx) * scaleX)));
                const srcY = Math.min(srcBottom, Math.max(0, Math.floor(sy + (uy - dy) * scaleY)));
                blend(dst, (py * this.width + px) * 4, src, (srcY * image.width + srcX) * 4);
            }
        }
    }
}

/** Source-over compositing of one non-premultiplied pixel. */
function blend(dst: Uint8ClampedArray, di: number, src: Uint8ClampedArray, si: number): void {
    const sa = src[si + 3] ?? 0;
    if (sa === 0) return;
    const da = dst[di + 3] ?? 0;
    if (sa === 255 || da === 0) {
        dst[di] = src[si] ?? 0;
        dst[di + 1] = src[si + 1] ?? 0;
        dst[di + 2] = src[si + 2] ?? 0;
        dst[di + 3] = sa;
        return;
    }

    const srcAlpha = sa / 255;
    const dstAlpha = (da / 255) * (1 - srcAlpha);
    const outAlpha = srcAlpha + dstAlpha;
    for (let ch = 0; ch < 3; ch++) {
        dst[di + ch] = ((src[si + ch] ?? 0) * srcAlpha + (dst[di + ch] ?? 0) * dstAlpha) / outAlpha;
    }
    dst[di + 3] = outAlpha * 255;
}

/** The source pixels and weights for output pixel `i` of one axis. */
function tapsFor(i: number, ratio: number, length: number): { index: number; weight: number }[] {
    const taps: { index: number; weight: number }[] = [];
    if (ratio > 1) {
        // Shrinking: the area average of the source pixels the output pixel covers.
        const start = i * ratio;
        const end = start + ratio;
        for (let j = Math.floor(start); j < end; j++) {
            const weight = Math.min(end, j + 1) - Math.max(start, j);
            if (weight > 0) taps.push({ index: Math.min(length - 1, j), weight });
        }
    } else {
        // Enlarging: linear interpolation between the two nearest pixel centers.
        const center = (i + 0.5) * ratio - 0.5;
        const left = Math.floor(center);
        const t = center - left;
        taps.push({ index: Math.min(length - 1, Math.max(0, left)), weight: 1 - t });
        if (t > 0) taps.push({ index: Math.min(length - 1, left + 1), weight: t });
    }
    const total = taps.reduce((sum, tap) => sum + tap.weight, 0);
    for (const tap of taps) tap.weight /= total;
    return taps;
}

/**
 * Resamples one axis: an area average when shrinking, so small scales do not
 * alias, and bilinear when enlarging. `data` holds premultiplied RGBA floats.
 */
function resampleAxis(
    data: Float32Array,
    width: number,
    height: number,
    newLength: number,
    horizontal: boolean,
): Float32Array {
    const length = horizontal ? width : height;
    const lines = horizontal ? height : width;
    const outWidth = horizontal ? newLength : width;
    const out = new Float32Array(outWidth * (horizontal ? height : newLength) * 4);
    const ratio = length / newLength;

    for (let i = 0; i < newLength; i++) {
        const taps = tapsFor(i, ratio, length);
        for (let line = 0; line < lines; line++) {
            const outIndex = (horizontal ? line * outWidth + i : i * outWidth + line) * 4;
            for (const tap of taps) {
                const inIndex = (horizontal ? line * width + tap.index : tap.index * width + line) * 4;
                for (let ch = 0; ch < 4; ch++) {
                    out[outIndex + ch] = (out[outIndex + ch] ?? 0) + (data[inIndex + ch] ?? 0) * tap.weight;
                }
            }
        }
    }
    return out;
}

/**
 * `pixels` scaled by `scale` to `round(size * scale)` (at least 1 px), as the app
 * scales a sheet for export. Works on premultiplied alpha, so transparent pixels
 * do not darken the edges of sprites.
 */
export function scalePixels(pixels: PixelBuffer, scale: number): RgbaImage {
    const width = Math.round(pixels.width * scale) || 1;
    const height = Math.round(pixels.height * scale) || 1;
    if (width === pixels.width && height === pixels.height) {
        return { width, height, data: new Uint8ClampedArray(pixels.data) };
    }

    const premultiplied = new Float32Array(pixels.data.length);
    for (let i = 0; i < pixels.data.length; i += 4) {
        const alpha = (pixels.data[i + 3] ?? 0) / 255;
        premultiplied[i] = (pixels.data[i] ?? 0) * alpha;
        premultiplied[i + 1] = (pixels.data[i + 1] ?? 0) * alpha;
        premultiplied[i + 2] = (pixels.data[i + 2] ?? 0) * alpha;
        premultiplied[i + 3] = pixels.data[i + 3] ?? 0;
    }

    const rows = resampleAxis(premultiplied, pixels.width, pixels.height, width, true);
    const scaled = resampleAxis(rows, width, pixels.height, height, false);

    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < data.length; i += 4) {
        const alpha = scaled[i + 3] ?? 0;
        data[i + 3] = alpha;
        if (alpha <= 0) continue;
        const factor = 255 / alpha;
        data[i] = (scaled[i] ?? 0) * factor;
        data[i + 1] = (scaled[i + 1] ?? 0) * factor;
        data[i + 2] = (scaled[i + 2] ?? 0) * factor;
    }
    return { width, height, data };
}
