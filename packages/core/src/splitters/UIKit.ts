import * as plist from 'plist';

import { fixFileName, isRecord, type SplitFrame, type Splitter } from './Splitter';

const KEYS = ['x', 'y', 'w', 'h', 'oX', 'oY', 'oW', 'oH'] as const;
type UIKitFrame = Record<(typeof KEYS)[number], number>;

function parseFrames(data: string): Record<string, unknown> | null {
    try {
        const atlas: unknown = plist.parse(data);
        if (isRecord(atlas) && isRecord(atlas['frames'])) return atlas['frames'];
    } catch {
        // Not a property list.
    }
    return null;
}

function isUIKitFrame(value: unknown): value is UIKitFrame {
    return isRecord(value) && KEYS.every((key) => typeof value[key] === 'number');
}

/** The property-list format this app writes for UIKit. */
const UIKit: Splitter = {
    type: 'UIKit',
    inverseRotation: false,

    check(data) {
        const frames = parseFrames(data);
        if (!frames) return false;
        const first = Object.values(frames)[0];
        return isUIKitFrame(first);
    },

    split(data) {
        const res: SplitFrame[] = [];
        for (const [name, item] of Object.entries(parseFrames(data) ?? {})) {
            if (!isUIKitFrame(item)) continue;
            res.push({
                name: fixFileName(name),
                frame: { x: item.x, y: item.y, w: item.w, h: item.h },
                spriteSourceSize: { x: item.oX, y: item.oY, w: item.w, h: item.h },
                sourceSize: { w: item.oW, h: item.oH },
                trimmed: item.w < item.oW || item.h < item.oH,
                rotated: false,
            });
        }
        return res;
    },
};

export default UIKit;
