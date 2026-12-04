import {
    getDefaultSplitter,
    getSplitterByData,
    getSplitterByType,
    type SplitFrame,
    type Splitter,
    splitters,
} from '@free-tex-packer/core';
import Downloader from 'platform/Downloader';
import { type ChangeEvent, useEffect, useId, useMemo, useRef, useState } from 'react';

import { closeDialog, hideShader, showMessage, showShader } from '../store/appStore';
import type { LoadedImage, OutputFile } from '../types';
import { context2d, createCanvas } from '../utils/canvas';
import I18 from '../utils/I18';
import { IMAGE_TYPES, loadLocalImages } from '../utils/imageLoaders';
import {
    BackgroundPicker,
    ScaleSlider,
    TEXTURE_BACKS,
    type TextureBack,
    useCtrlWheelZoom,
    zoomStep,
} from './viewControls';

/** Cuts one sprite out of the sheet into `buffer`, restoring its rotation and, unless `holdTrim`, its margins. */
function drawSprite(
    buffer: HTMLCanvasElement,
    texture: CanvasImageSource,
    item: SplitFrame,
    holdTrim: boolean,
    inverseRotation: boolean,
): void {
    const trimmed = item.trimmed ? holdTrim : false;
    buffer.width = trimmed ? item.spriteSourceSize.w : item.sourceSize.w;
    buffer.height = trimmed ? item.spriteSourceSize.h : item.sourceSize.h;

    const ctx = context2d(buffer);
    ctx.clearRect(0, 0, buffer.width, buffer.height);
    const { frame, spriteSourceSize: source } = item;

    if (item.rotated) {
        ctx.save();
        ctx.translate(source.x + source.w / 2, source.y + source.h / 2);
        ctx.rotate(inverseRotation ? Math.PI / 2 : -Math.PI / 2);
        const dx = trimmed ? source.y - source.h / 2 : -source.h / 2;
        const dy = trimmed ? -(source.x + source.w / 2) : -source.w / 2;
        ctx.drawImage(texture, frame.x, frame.y, frame.h, frame.w, dx, dy, source.h, source.w);
        ctx.restore();
    } else {
        const dx = trimmed ? 0 : source.x;
        const dy = trimmed ? 0 : source.y;
        ctx.drawImage(texture, frame.x, frame.y, frame.w, frame.h, dx, dy, source.w, source.h);
    }
}

function splitToFiles(texture: LoadedImage, frames: readonly SplitFrame[], holdTrim: boolean, splitter: Splitter) {
    const buffer = createCanvas(0, 0);
    return frames.map((item): OutputFile => {
        drawSprite(buffer, texture, item, holdTrim, splitter.inverseRotation);
        const ext = item.name.split('.').pop()?.toLowerCase() || 'png';
        const name = item.name.includes('.') ? item.name : `${item.name}.${ext}`;
        const content =
            buffer
                .toDataURL(ext === 'png' ? 'image/png' : 'image/jpeg')
                .split(',')
                .pop() ?? '';
        return { name, content, base64: true };
    });
}

function drawFrames(ctx: CanvasRenderingContext2D, frames: readonly SplitFrame[]): void {
    ctx.strokeStyle = '#00F';
    ctx.fillStyle = 'rgba(0,0,255,0.25)';
    ctx.lineWidth = 1;
    for (const item of frames) {
        const { x, y } = item.frame;
        const w = item.rotated ? item.frame.h : item.frame.w;
        const h = item.rotated ? item.frame.w : item.frame.h;
        ctx.beginPath();
        ctx.fillRect(x, y, w, h);
        ctx.rect(x, y, w, h);
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y + h);
        ctx.stroke();
    }
}

function positive(value: string, fallback: number): number {
    return Number(value) || fallback;
}

export default function SheetSplitter() {
    const [splitter, setSplitter] = useState<Splitter>(getDefaultSplitter);
    const [texture, setTexture] = useState<{ name: string; image: LoadedImage } | null>(null);
    const [data, setData] = useState<{ name: string; content: string } | null>(null);
    const [grid, setGrid] = useState({ width: '64', height: '64', padding: '0' });
    const [holdTrim, setHoldTrim] = useState(false);
    const [textureBack, setTextureBack] = useState<TextureBack>(TEXTURE_BACKS[0]);
    const [scale, setScale] = useState(1);
    const viewRef = useRef<HTMLCanvasElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const id = useId();

    useCtrlWheelZoom(wrapperRef, (zoomIn) => setScale((value) => zoomStep(value, zoomIn)));

    const frames = useMemo(() => {
        if (!texture) return [];
        return splitter.split(data?.content ?? '', {
            textureWidth: texture.image.width,
            textureHeight: texture.image.height,
            width: positive(grid.width, 32),
            height: positive(grid.height, 32),
            padding: positive(grid.padding, 0),
        });
    }, [texture, data, splitter, grid]);

    useEffect(() => {
        const canvas = viewRef.current;
        if (!canvas || !texture) return;
        canvas.width = texture.image.width;
        canvas.height = texture.image.height;
        const ctx = context2d(canvas);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(texture.image, 0, 0);
        drawFrames(ctx, frames);
    }, [texture, frames]);

    const selectTexture = async (e: ChangeEvent<HTMLInputElement>) => {
        const files = [...(e.target.files ?? [])];
        if (!files.length) return;
        showShader();
        try {
            const [entry] = Object.entries(await loadLocalImages(files));
            if (entry) setTexture({ name: entry[0], image: entry[1] });
        } finally {
            hideShader();
        }
    };

    const selectDataFile = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const content = await file.text();
        setData({ name: file.name, content });
        const detected = getSplitterByData(content);
        if (detected) setSplitter(detected);
    };

    const split = async () => {
        if (!texture || frames.length === 0) {
            showMessage(I18.f('SPLITTER_ERROR_NO_FRAMES'));
            return;
        }
        showShader();
        try {
            await Downloader.run(splitToFiles(texture.image, frames, holdTrim, splitter), `${texture.name}.zip`);
        } finally {
            hideShader();
        }
    };

    const close = () => closeDialog('sheetSplitter');
    const isGrid = splitter.type === 'Grid';

    const gridInput = (key: keyof typeof grid, label: string) =>
        isGrid ? (
            <tr>
                <td>
                    <label htmlFor={`${id}-${key}`}>{I18.f(label)}</label>
                </td>
                <td>
                    <input
                        id={`${id}-${key}`}
                        type="number"
                        value={grid[key]}
                        onChange={(e) => setGrid({ ...grid, [key]: e.target.value })}
                    />
                </td>
            </tr>
        ) : null;

    return (
        <div className="sheet-splitter-shader">
            <div className="sheet-splitter-content" role="dialog" aria-modal="true" aria-label={I18.f('SPLITTER')}>
                <div className="sheet-splitter-top">
                    <table>
                        <tbody>
                            <tr>
                                <td>
                                    <div className="btn back-800 border-color-gray color-white file-upload">
                                        {I18.f('SELECT_TEXTURE')}
                                        <input
                                            type="file"
                                            aria-label={I18.f('SELECT_TEXTURE')}
                                            accept={IMAGE_TYPES.join(',')}
                                            onChange={(e) => void selectTexture(e)}
                                        />
                                    </div>
                                </td>
                                <td>
                                    <div className="back-400 border-color-gray color-black sheet-splitter-info-text">
                                        {texture?.name ?? ' '}
                                    </div>
                                </td>
                                <td>
                                    <div className="btn back-800 border-color-gray color-white file-upload">
                                        {I18.f('SELECT_DATA_FILE')}
                                        <input
                                            type="file"
                                            aria-label={I18.f('SELECT_DATA_FILE')}
                                            onChange={(e) => void selectDataFile(e)}
                                        />
                                    </div>
                                </td>
                                <td>
                                    <div className="back-400 border-color-gray color-black sheet-splitter-info-text">
                                        {data?.name ?? ' '}
                                    </div>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div ref={wrapperRef} className="sheet-splitter-view">
                    <canvas
                        ref={viewRef}
                        className={textureBack}
                        style={
                            texture
                                ? {
                                      width: `${Math.floor(texture.image.width * scale)}px`,
                                      height: `${Math.floor(texture.image.height * scale)}px`,
                                  }
                                : { display: 'none' }
                        }
                    />
                </div>

                <div className="sheet-splitter-controls">
                    <table>
                        <tbody>
                            <tr>
                                <td>
                                    <label htmlFor={`${id}-format`}>{I18.f('FORMAT')}</label>
                                </td>
                                <td>
                                    <select
                                        id={`${id}-format`}
                                        className="border-color-gray"
                                        value={splitter.type}
                                        onChange={(e) => setSplitter(getSplitterByType(e.target.value) ?? splitter)}
                                    >
                                        {splitters.map((node) => (
                                            <option key={`data-format-${node.type}`} value={node.type}>
                                                {node.type}
                                            </option>
                                        ))}
                                    </select>
                                </td>
                            </tr>
                            <tr>
                                <td>
                                    <label htmlFor={`${id}-holdtrim`}>{I18.f('HOLD_TRIM')}</label>
                                </td>
                                <td>
                                    <input
                                        id={`${id}-holdtrim`}
                                        type="checkbox"
                                        className="border-color-gray"
                                        checked={holdTrim}
                                        onChange={(e) => setHoldTrim(e.target.checked)}
                                    />
                                </td>
                            </tr>
                            {gridInput('width', 'WIDTH')}
                            {gridInput('height', 'HEIGHT')}
                            {gridInput('padding', 'PADDING')}
                        </tbody>
                    </table>
                </div>

                <div className="sheet-splitter-bottom">
                    <table>
                        <tbody>
                            <tr>
                                <BackgroundPicker value={textureBack} onChange={setTextureBack} />
                                <td>{I18.f('SCALE')}</td>
                                <td>
                                    <ScaleSlider value={scale} onChange={setScale} />
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    <div>
                        <button
                            type="button"
                            className="btn back-800 border-color-gray color-white"
                            onClick={() => void split()}
                        >
                            {I18.f('SPLIT')}
                        </button>
                        <button type="button" className="btn back-800 border-color-gray color-white" onClick={close}>
                            {I18.f('CLOSE')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
