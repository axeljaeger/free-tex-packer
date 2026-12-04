/**
 * Selection in the images list, as pure functions over the image paths in
 * display order. Click selects one image, Ctrl toggles, Shift selects a range
 * from the current image; clicking a folder selects the images in it.
 */

export interface Selection {
    /** Selected paths, in display order. */
    readonly selected: readonly string[];
    /** The image a Shift range starts from. */
    readonly current: string | null;
}

export const EMPTY_SELECTION: Selection = { selected: [], current: null };

export interface SelectEvent {
    path: string;
    isFolder: boolean;
    ctrlKey: boolean;
    shiftKey: boolean;
}

function inFolder(path: string, folder: string): boolean {
    return path.startsWith(`${folder}/`);
}

function ordered(paths: readonly string[], selected: ReadonlySet<string>): string[] {
    return paths.filter((path) => selected.has(path));
}

/** Adds the range from `current` to `to`; just `to` when there is no current image. */
function selectRange(paths: readonly string[], selected: Set<string>, current: string | null, to: string): void {
    const fromIx = current === null ? -1 : paths.indexOf(current);
    if (fromIx < 0) {
        selected.add(to);
        return;
    }
    const toIx = paths.indexOf(to);
    const [start, end] = fromIx < toIx ? [fromIx, toIx] : [toIx, fromIx];
    if (fromIx === toIx) return;
    for (let ix = start; ix <= end; ix++) {
        const path = paths[ix];
        if (path !== undefined) selected.add(path);
    }
}

/** The selection after clicking an image or folder in the list or a sprite in the sheet. */
export function applySelect(paths: readonly string[], selection: Selection, event: SelectEvent): Selection {
    const selected = new Set(selection.selected);
    let current = selection.current;

    if (event.isFolder) {
        const folderPaths = paths.filter((path) => inFolder(path, event.path));
        const first = folderPaths[0];
        const last = folderPaths[folderPaths.length - 1];
        if (first === undefined || last === undefined) return selection;

        if (event.shiftKey) {
            selectRange(paths, selected, current, last);
            selectRange(paths, selected, current, first);
        } else {
            if (!event.ctrlKey) selected.clear();
            for (const path of folderPaths) selected.add(path);
        }
        current = first;
    } else {
        if (!paths.includes(event.path)) return selection;

        if (event.ctrlKey) {
            if (selected.has(event.path)) selected.delete(event.path);
            else selected.add(event.path);
        } else if (event.shiftKey) {
            selectRange(paths, selected, current, event.path);
        } else {
            selected.clear();
            selected.add(event.path);
        }
        current = event.path;
    }

    return { selected: ordered(paths, selected), current };
}

export function selectAll(paths: readonly string[], selection: Selection): Selection {
    return { selected: [...paths], current: selection.current };
}

/** Drops paths that are no longer in the list. */
export function pruneSelection(paths: readonly string[], selection: Selection): Selection {
    const selected = ordered(paths, new Set(selection.selected));
    const current = selection.current !== null && paths.includes(selection.current) ? selection.current : null;
    return { selected, current };
}
