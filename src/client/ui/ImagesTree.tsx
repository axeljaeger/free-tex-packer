import { type KeyboardEvent, type MouseEvent, useState } from 'react';

import type { TreeFolder, TreeImage } from '../store/imageTree';
import type { SelectEvent } from '../store/selection';
import type { ImageMap } from '../types';

interface TreeProps {
    images: ImageMap;
    selected: ReadonlySet<string>;
    current: string | null;
    onSelect: (event: SelectEvent) => void;
}

function selectEvent(path: string, isFolder: boolean, e: MouseEvent | KeyboardEvent): SelectEvent {
    return { path, isFolder, ctrlKey: e.ctrlKey || e.metaKey, shiftKey: e.shiftKey };
}

/** Enter and Space act like a click on a tree row. */
function onActivateKey(handler: (e: KeyboardEvent) => void) {
    return (e: KeyboardEvent) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        handler(e);
    };
}

function TreeItem({ item, images, selected, current, onSelect }: TreeProps & { item: TreeImage }) {
    const image = images[item.path];
    const isSelected = selected.has(item.path);
    const select = (e: MouseEvent | KeyboardEvent) => onSelect(selectEvent(item.path, false, e));

    return (
        <div
            className={`image-list-item${isSelected ? ' back-400' : ''}${current === item.path ? ' image-list-item-current' : ''}`}
            role="treeitem"
            aria-selected={isSelected}
            tabIndex={0}
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                select(e);
            }}
            onKeyDown={onActivateKey(select)}
        >
            <div className="image-list-image-container">
                <img src={image?.src} className="image-list-image" alt="" />
            </div>
            <div className="image-list-name-container">{item.name}</div>
        </div>
    );
}

function TreeView({ folder, ...props }: TreeProps & { folder: TreeFolder }) {
    const [collapsed, setCollapsed] = useState(false);
    const select = (e: MouseEvent | KeyboardEvent) => props.onSelect(selectEvent(folder.path, true, e));

    return (
        <div className="tree-view">
            <div
                className={`tree-view-item${folder.selected ? ' back-400' : ''}`}
                role="treeitem"
                aria-expanded={!collapsed}
                aria-selected={folder.selected}
                tabIndex={0}
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    select(e);
                }}
                onKeyDown={onActivateKey(select)}
            >
                <button
                    type="button"
                    className={`tree-view-arrow${collapsed ? ' tree-view-arrow-collapsed' : ''}`}
                    aria-label={folder.name}
                    aria-expanded={!collapsed}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setCollapsed(!collapsed);
                    }}
                />
                <div className="tree-view-folder"></div>
                {folder.name}
            </div>
            <div className={`tree-view-children${collapsed ? ' tree-view-children-collapsed' : ''}`}>
                <TreePart folder={folder} {...props} />
            </div>
        </div>
    );
}

function TreePart({ folder, ...props }: TreeProps & { folder: TreeFolder }) {
    if (!folder.items.length) return <span>&nbsp;</span>;

    return (
        <div>
            {folder.items.map((item) =>
                item.isFolder ? (
                    <TreeView key={`tree-folder-${item.path}`} folder={item} {...props} />
                ) : (
                    <TreeItem key={`tree-item-${item.path}`} item={item} {...props} />
                ),
            )}
        </div>
    );
}

export default function ImagesTree({ root, ...props }: TreeProps & { root: TreeFolder }) {
    return (
        <div role="tree" aria-multiselectable="true">
            <TreePart folder={root} {...props} />
        </div>
    );
}
