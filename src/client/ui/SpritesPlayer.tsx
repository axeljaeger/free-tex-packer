import { smartSortImages } from '@free-tex-packer/core';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

import type { PackedRect, Sheet } from '../packer';
import { context2d, createCanvas } from '../utils/canvas';
import I18 from '../utils/I18';
import type { TextureBack } from './viewControls';

interface Frame {
    config: PackedRect;
    sheet: HTMLCanvasElement;
}

/** Draws one sprite, rotated back if needed, centered in the player. */
function drawFrame(ctx: CanvasRenderingContext2D, buffer: HTMLCanvasElement, frame: Frame): void {
    const { config, sheet } = frame;
    const { frame: rect, spriteSourceSize: source, sourceSize } = config;

    buffer.width = sourceSize.w;
    buffer.height = sourceSize.h;
    const bufferCtx = context2d(buffer);
    bufferCtx.clearRect(0, 0, sourceSize.w, sourceSize.h);

    if (config.rotated) {
        bufferCtx.save();
        bufferCtx.translate(source.x + source.w / 2, source.y + source.h / 2);
        bufferCtx.rotate(-Math.PI / 2);
        bufferCtx.drawImage(sheet, rect.x, rect.y, rect.h, rect.w, -source.h / 2, -source.w / 2, source.h, source.w);
        bufferCtx.restore();
    } else {
        bufferCtx.drawImage(sheet, rect.x, rect.y, rect.w, rect.h, source.x, source.y, source.w, source.h);
    }

    const x = ctx.canvas.width / 2;
    const y = ctx.canvas.height / 2;
    ctx.drawImage(
        buffer,
        0,
        0,
        sourceSize.w,
        sourceSize.h,
        x - sourceSize.w / 2,
        y - sourceSize.h / 2,
        sourceSize.w,
        sourceSize.h,
    );
}

interface SpritesPlayerProps {
    sheets: readonly Sheet[];
    /** Plays only while visible. */
    playing: boolean;
    textureBack: TextureBack;
    selectedImages: readonly string[];
}

/** Plays the selected sprites as an animation, in name order. */
export default function SpritesPlayer({ sheets, playing, textureBack, selectedImages }: SpritesPlayerProps) {
    const viewRef = useRef<HTMLCanvasElement>(null);
    const [fps, setFps] = useState(10);
    const speedId = useId();

    // The player is as large as the largest sprite, at least 256x200.
    const size = useMemo(() => {
        let width = 256;
        let height = 200;
        for (const sheet of sheets) {
            for (const config of sheet.rects) {
                width = Math.max(width, config.sourceSize.w);
                height = Math.max(height, config.sourceSize.h);
            }
        }
        return { width, height };
    }, [sheets]);

    const frames = useMemo(() => {
        const selected = new Set(selectedImages);
        const list: Frame[] = [];
        for (const sheet of sheets) {
            for (const config of sheet.rects) {
                const file = config.cloned ? config.originalFile : config.file;
                if (file !== undefined && selected.has(file)) list.push({ config, sheet: sheet.canvas });
            }
        }
        return list.sort((a, b) => smartSortImages(a.config.name, b.config.name));
    }, [sheets, selectedImages]);

    useEffect(() => {
        const view = viewRef.current;
        if (!view || !playing) return;

        const ctx = context2d(view);
        const buffer = createCanvas(0, 0);
        let frame = 0;

        const render = () => {
            ctx.clearRect(0, 0, view.width, view.height);
            const current = frames[frame];
            if (current) drawFrame(ctx, buffer, current);
        };

        render();
        const timer = setInterval(() => {
            frame = frames.length ? (frame + 1) % frames.length : 0;
            render();
        }, 1000 / fps);
        return () => clearInterval(timer);
    }, [playing, frames, fps]);

    return (
        <div className="player-container">
            <div className="player-window border-color-gray">
                <div className={`player-view-container ${textureBack}`}>
                    <canvas ref={viewRef} width={size.width} height={size.height}>
                        {' '}
                    </canvas>
                </div>
                <div>
                    <table>
                        <tbody>
                            <tr>
                                <td>
                                    <label htmlFor={speedId}>{I18.f('ANIMATION_SPEED')}</label>
                                </td>
                                <td>
                                    <input
                                        id={speedId}
                                        type="range"
                                        max="60"
                                        min="1"
                                        value={fps}
                                        onChange={(e) => setFps(Number(e.target.value))}
                                    />
                                </td>
                                <td>
                                    <div className="player-fps">{fps} fps</div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
