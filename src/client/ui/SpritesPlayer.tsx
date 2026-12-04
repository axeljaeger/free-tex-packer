import { smartSortImages } from '@free-tex-packer/core';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

import type { PackedRect, Sheet } from '../packer';
import { context2d, createCanvas, drawSprite } from '../utils/canvas';
import I18 from '../utils/I18';
import type { TextureBack } from './viewControls';

interface Frame {
    config: PackedRect;
    sheet: HTMLCanvasElement;
}

/** Draws one sprite, rotated back if needed, centered in the player. */
function drawFrame(ctx: CanvasRenderingContext2D, buffer: HTMLCanvasElement, frame: Frame): void {
    drawSprite(buffer, frame.sheet, frame.config);
    ctx.drawImage(buffer, (ctx.canvas.width - buffer.width) / 2, (ctx.canvas.height - buffer.height) / 2);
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
