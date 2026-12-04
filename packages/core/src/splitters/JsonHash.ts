import { frameFromJson, isRecord, type SplitFrame, type Splitter } from './Splitter';

function parseFrames(data: string): Record<string, unknown> | null {
    try {
        const json: unknown = JSON.parse(data);
        if (isRecord(json) && isRecord(json['frames'])) return json['frames'];
    } catch {
        // Not JSON.
    }
    return null;
}

/** TexturePacker "JSON (hash)": `frames` is an object keyed by file name. */
const JsonHash: Splitter = {
    type: 'JSON (hash)',
    inverseRotation: false,

    check: (data) => parseFrames(data) !== null,

    split(data) {
        const frames = parseFrames(data) ?? {};
        const res: SplitFrame[] = [];
        for (const [name, item] of Object.entries(frames)) {
            if (isRecord(item)) res.push(frameFromJson(name, item));
        }
        return res;
    },
};

export default JsonHash;
