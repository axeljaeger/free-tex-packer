import type { FrameRect, Size, SpriteFrame } from '../types';

/** One sprite found in an existing sprite sheet. */
export interface SplitFrame extends SpriteFrame {
    /** File name the sprite is saved under, always with an image extension. */
    name: string;
}

/** Settings of the grid splitter; data-driven splitters ignore them. */
export interface SplitOptions {
    textureWidth: number;
    textureHeight: number;
    width: number;
    height: number;
    padding: number;
}

/** Reads the frame list of an existing sprite sheet, so it can be cut into single images. */
export interface Splitter {
    readonly type: string;
    /** Spine stores rotated sprites turned the other way. */
    readonly inverseRotation: boolean;
    /** Whether `data` looks like this splitter's format. */
    check(data: string): boolean;
    /** The frames in `data`; an empty list when it cannot be read. */
    split(data: string, options: SplitOptions): SplitFrame[];
}

const VALID_EXTENSIONS = ['png', 'jpg', 'jpeg'];

/** Adds `.png` unless the name already ends in an image extension. */
export function fixFileName(name: string): string {
    const ext = (name.split('.').pop() ?? '').toLowerCase();
    return VALID_EXTENSIONS.includes(ext) ? name : `${name}.png`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback = 0): number {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

/**
 * Builds a frame from a TexturePacker-style JSON entry (`frame`, `spriteSourceSize`,
 * `sourceSize`, `rotated`, `trimmed`). Missing sizes default to the frame size.
 */
export function frameFromJson(name: string, item: Record<string, unknown>): SplitFrame {
    const f = isRecord(item['frame']) ? item['frame'] : {};
    const frame: FrameRect = { x: num(f['x']), y: num(f['y']), w: num(f['w']), h: num(f['h']) };

    const s = isRecord(item['spriteSourceSize']) ? item['spriteSourceSize'] : {};
    const spriteSourceSize: FrameRect = {
        x: num(s['x']),
        y: num(s['y']),
        w: num(s['w'], frame.w),
        h: num(s['h'], frame.h),
    };

    const o = isRecord(item['sourceSize']) ? item['sourceSize'] : {};
    const sourceSize: Size = { w: num(o['w'], frame.w), h: num(o['h'], frame.h) };

    return {
        name: fixFileName(name),
        frame,
        spriteSourceSize,
        sourceSize,
        rotated: item['rotated'] === true,
        trimmed: item['trimmed'] === true,
    };
}
