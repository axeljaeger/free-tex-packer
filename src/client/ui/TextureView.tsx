import { type MouseEvent, useEffect, useRef } from 'react';

import type { PackedRect, Sheet } from '../packer';
import type { SelectEvent } from '../store/selection';
import { context2d } from '../utils/canvas';
import type { TextureBack } from './viewControls';

/** Width and height of a sprite as placed in the sheet. */
function placedSize(item: PackedRect): { w: number; h: number } {
    return item.rotated ? { w: item.frame.h, h: item.frame.w } : { w: item.frame.w, h: item.frame.h };
}

function drawOutline(ctx: CanvasRenderingContext2D, item: PackedRect): void {
    const { x, y } = item.frame;
    const { w, h } = placedSize(item);

    ctx.strokeStyle = '#00F';
    ctx.fillStyle = 'rgba(0,0,255,0.25)';
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.fillRect(x, y, w, h);
    ctx.rect(x, y, w, h);
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.stroke();
}

interface TextureViewProps {
    sheet: Sheet;
    /** The sheet after encoding and decoding, when the compression preview is on. */
    preview: HTMLCanvasElement | null;
    scale: number;
    textureBack: TextureBack;
    selectedImages: readonly string[];
    displayOutline: boolean;
    onSelect: (event: SelectEvent) => void;
}

export default function TextureView({
    sheet,
    preview,
    scale,
    textureBack,
    selectedImages,
    displayOutline,
    onSelect,
}: TextureViewProps) {
    const viewRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const view = viewRef.current;
        if (!view) return;

        view.width = sheet.width;
        view.height = sheet.height;
        view.style.width = `${Math.floor(view.width * scale)}px`;
        view.style.height = `${Math.floor(view.height * scale)}px`;

        const ctx = context2d(view);
        ctx.clearRect(0, 0, view.width, view.height);
        if (selectedImages.length) ctx.globalAlpha = 0.35;

        const source = preview ?? sheet.canvas;
        ctx.drawImage(source, 0, 0, view.width, view.height, 0, 0, view.width, view.height);

        if (displayOutline) {
            for (const item of sheet.rects) {
                if (!item.cloned) drawOutline(ctx, item);
            }
        }

        ctx.globalAlpha = 1;

        for (const item of sheet.rects) {
            const selected =
                selectedImages.includes(item.file) ||
                (item.originalFile !== undefined && selectedImages.includes(item.originalFile));
            if (!selected) continue;

            const { x, y } = item.frame;
            const { w, h } = placedSize(item);

            ctx.clearRect(x, y, w, h);
            ctx.drawImage(source, x, y, w, h, x, y, w, h);

            if (displayOutline) drawOutline(ctx, item);

            ctx.beginPath();
            ctx.setLineDash([4, 2]);
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 1;
            ctx.rect(x, y, w, h);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }, [sheet, preview, scale, selectedImages, displayOutline]);

    const onViewClick = (e: MouseEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        e.stopPropagation();

        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / scale;
        const y = (e.clientY - rect.top) / scale;

        const hit = sheet.rects.find((item) => {
            const { w, h } = placedSize(item);
            return x >= item.frame.x && x < item.frame.x + w && y >= item.frame.y && y < item.frame.y + h;
        });
        if (!hit) return;

        onSelect({ isFolder: false, path: hit.file, ctrlKey: e.ctrlKey || e.shiftKey, shiftKey: false });

        // Identical sprites share this place in the sheet; select them too.
        for (const item of sheet.rects) {
            if (item.cloned && item.file === hit.file && item.originalFile !== undefined) {
                onSelect({ isFolder: false, path: item.originalFile, ctrlKey: true, shiftKey: false });
            }
        }
    };

    return (
        <div className={`texture-view ${textureBack}`}>
            <canvas ref={viewRef} onClick={onViewClick}>
                {' '}
            </canvas>
        </div>
    );
}
