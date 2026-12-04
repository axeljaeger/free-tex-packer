/** The images list as a folder tree, built from paths such as `hero/walk_1.png`. */

export interface TreeFolder {
    isFolder: true;
    name: string;
    /** Path of the folder, without a trailing slash; empty for the root. */
    path: string;
    /** True when an image directly in this folder is selected. */
    selected: boolean;
    items: TreeNode[];
}

export interface TreeImage {
    isFolder: false;
    name: string;
    /** Path of the image, the key in the image map. */
    path: string;
}

export type TreeNode = TreeFolder | TreeImage;

function createFolder(name: string, path: string): TreeFolder {
    return { isFolder: true, name, path, selected: false, items: [] };
}

function subFolder(root: TreeFolder, parts: readonly string[]): TreeFolder {
    let folder = root;
    for (const name of parts) {
        let next = folder.items.find((item): item is TreeFolder => item.isFolder && item.name === name);
        if (!next) {
            next = createFolder(name, folder.path ? `${folder.path}/${name}` : name);
            folder.items.push(next);
        }
        folder = next;
    }
    return folder;
}

export function buildImageTree(paths: readonly string[], selected: ReadonlySet<string>): TreeFolder {
    const root = createFolder('', '');
    for (const path of paths) {
        const parts = path.split('/');
        const name = parts.pop() ?? path;
        const folder = subFolder(root, parts);
        folder.items.push({ isFolder: false, name, path });
        if (selected.has(path)) folder.selected = true;
    }
    return root;
}
