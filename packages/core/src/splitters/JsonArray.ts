import { frameFromJson, isRecord, type SplitFrame, type Splitter } from './Splitter';

function parseFrames(data: string): unknown[] | null {
    try {
        const json: unknown = JSON.parse(data);
        if (isRecord(json) && Array.isArray(json['frames'])) return json['frames'];
    } catch {
        // Not JSON.
    }
    return null;
}

/** TexturePacker "JSON (array)": `frames` is a list whose entries carry `filename`. */
const JsonArray: Splitter = {
    type: 'JSON (array)',
    inverseRotation: false,

    check: (data) => parseFrames(data) !== null,

    split(data) {
        const res: SplitFrame[] = [];
        for (const item of parseFrames(data) ?? []) {
            if (isRecord(item)) res.push(frameFromJson(String(item['filename'] ?? ''), item));
        }
        return res;
    },
};

export default JsonArray;
