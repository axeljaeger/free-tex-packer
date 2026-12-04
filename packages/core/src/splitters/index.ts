import Grid from './Grid';
import JsonArray from './JsonArray';
import JsonHash from './JsonHash';
import Spine from './Spine';
import type { Splitter } from './Splitter';
import UIKit from './UIKit';
import XML from './XML';

const splitters: readonly Splitter[] = [Grid, JsonHash, JsonArray, XML, UIKit, Spine];

export function getSplitterByType(type: string | undefined): Splitter | null {
    return splitters.find((item) => item.type === type) ?? null;
}

/** The first data-driven splitter that recognises `data`, or `null`. */
export function getSplitterByData(data: string): Splitter | null {
    return splitters.find((item) => item !== Grid && item.check(data)) ?? null;
}

export function getDefaultSplitter(): Splitter {
    return Grid;
}

export type { SplitFrame, SplitOptions, Splitter } from './Splitter';
export { fixFileName } from './Splitter';
export { Grid, JsonArray, JsonHash, Spine, UIKit, XML };
export default splitters;
